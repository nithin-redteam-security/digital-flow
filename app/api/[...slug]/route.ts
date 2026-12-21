import { NextRequest, NextResponse } from 'next/server';
import { hashPassword, verifyPassword, createSessionToken, verifySessionToken, parseCookies, SESSION_COOKIE, sessionCookie, clearCookie, newId, newToken, sha256, type Role } from '@/lib/auth';
import { db, save, audit, subscribe, subscriberCount } from '@/lib/store';
import { overview, recordEvent, publicIntegration, publicUser } from '@/lib/services';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/* Standardized responses: { ok:true, data } | { ok:false, error } */
const ok = (data: any, status = 200, headers: Record<string, string> = {}) => NextResponse.json({ ok: true, data }, { status, headers });
const err = (error: string, status = 400) => NextResponse.json({ ok: false, error }, { status });
const csvRes = (name: string, rows: Record<string, any>[]) => {
  const cols = rows.length ? Object.keys(rows[0]) : ['empty'];
  const esc = (v: any) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const body = [cols.join(','), ...rows.map(r => cols.map(c => esc(typeof r[c] === 'object' ? JSON.stringify(r[c]) : r[c])).join(','))].join('\n');
  return new NextResponse(body, { headers: { 'Content-Type': 'text/csv', 'Content-Disposition': `attachment; filename="${name}"` } });
};

/* Rate limiting (in-process; use Redis in multi-instance production) */
const g = globalThis as any;
const buckets: Map<string, { n: number; reset: number }> = g.__df_rl || (g.__df_rl = new Map());
function rateLimited(req: NextRequest, path: string) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0] || 'local';
  const limit = path.startsWith('auth/') ? 30 : 240;
  const key = `${ip}:${path.split('/')[0]}`;
  const now = Date.now();
  const b = buckets.get(key);
  if (!b || b.reset < now) { buckets.set(key, { n: 1, reset: now + 60_000 }); return false; }
  return ++b.n > limit;
}
function auth(req: NextRequest) {
  return verifySessionToken(parseCookies(req.headers.get('cookie'))[SESSION_COOKIE]);
}
const body = async (req: NextRequest) => { try { return await req.json(); } catch { return {}; } };
const ipOf = (req: NextRequest) => req.headers.get('x-forwarded-for')?.split(',')[0] || null;
function loginUser(req: NextRequest, user: any, provider = 'password') {
  const d = db();
  user.lastLoginAt = new Date().toISOString();
  d.loginEvents.unshift({ id: newId('login'), userEmail: user.email, provider, ip: ipOf(req), userAgent: req.headers.get('user-agent'), status: 'success', verificationStatus: 'observed', createdAt: user.lastLoginAt });
  d.sessions.unshift({ id: newId('ses'), userId: user.id, createdAt: user.lastLoginAt, userAgent: req.headers.get('user-agent'), ip: ipOf(req) });
  audit(user.email, 'auth.login', `Login via ${provider}`, ipOf(req));
  save();
  const token = createSessionToken({ sub: user.id, email: user.email, role: user.role, name: user.name });
  return ok({ user: publicUser(user) }, 200, { 'Set-Cookie': sessionCookie(token) });
}
const googleConfigured = () => !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
function googleAuthUrl(state: string, scopes: string[]) {
  const p = new URLSearchParams({ client_id: process.env.GOOGLE_CLIENT_ID!, redirect_uri: process.env.GOOGLE_REDIRECT_URI || 'http://localhost:3000/api/integrations/gmail/callback', response_type: 'code', scope: scopes.join(' '), access_type: 'offline', prompt: 'consent', state });
  return `https://accounts.google.com/o/oauth2/v2/auth?${p}`;
}
async function googleTokenExchange(code: string) {
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ code, client_id: process.env.GOOGLE_CLIENT_ID!, client_secret: process.env.GOOGLE_CLIENT_SECRET!, redirect_uri: process.env.GOOGLE_REDIRECT_URI || 'http://localhost:3000/api/integrations/gmail/callback', grant_type: 'authorization_code' }) });
  if (!r.ok) throw new Error(`Google token exchange failed (${r.status})`);
  return r.json();
}

async function handle(req: NextRequest, slug: string[]) {
  const path = slug.join('/');
  const method = req.method;
  const url = new URL(req.url);
  const q = url.searchParams;
  if (rateLimited(req, path)) return err('Rate limit exceeded, retry shortly', 429);
  const d = db();

  /* ---- public ---- */
  if (path === 'health') return ok({ service: 'digital-flow', status: 'up', time: new Date().toISOString(), streamSubscribers: subscriberCount(), store: 'file-json (.data/db.json)', postgres: process.env.DATABASE_URL ? 'configured (schema in prisma/)' : 'not configured' });

  if (path === 'integrations/whatsapp/webhook' && method === 'GET') {
    if (!process.env.WHATSAPP_VERIFY_TOKEN) return err('WHATSAPP_VERIFY_TOKEN not configured on server', 501);
    if (q.get('hub.mode') === 'subscribe' && q.get('hub.verify_token') === process.env.WHATSAPP_VERIFY_TOKEN)
      return new NextResponse(q.get('hub.challenge') || '', { status: 200 });
    return err('Webhook verification failed', 403);
  }
  if (path === 'integrations/whatsapp/webhook' && method === 'POST') {
    if (!process.env.WHATSAPP_VERIFY_TOKEN) return err('WhatsApp webhook not configured: set WHATSAPP_VERIFY_TOKEN / WHATSAPP_ACCESS_TOKEN', 501);
    const payload = await body(req);
    let recorded = 0;
    for (const entry of payload?.entry || []) for (const change of entry?.changes || []) {
      const v = change?.value || {};
      for (const s of v.statuses || []) { recordEvent({ type: 'message', application: 'WhatsApp Business', device: 'WhatsApp Business API', title: `Message ${s.status}`, description: `WhatsApp message ${s.id} status=${s.status} recipient=${s.recipient_id || 'unknown'}`, timestamp: s.timestamp ? Number(s.timestamp) * 1000 : undefined }, 'whatsapp-webhook'); recorded++; }
      for (const m of v.messages || []) { recordEvent({ type: 'message', application: 'WhatsApp Business', device: 'WhatsApp Business API', title: 'Inbound WhatsApp message', description: `From ${m.from} type=${m.type} (content not stored)`, timestamp: m.timestamp ? Number(m.timestamp) * 1000 : undefined }, 'whatsapp-webhook'); recorded++; }
    }
    const integ = d.integrations.find((i: any) => i.provider === 'meta');
    if (integ && recorded) { integ.status = 'connected'; integ.authStatus = 'webhook_verified'; integ.lastSyncAt = new Date().toISOString(); save(); }
    return ok({ received: true, recorded });
  }

  /* ---- auth ---- */
  if (path === 'auth/register' && method === 'POST') {
    const b = await body(req);
    if (!b.name || !/^\S+@\S+\.\S+$/.test(b.email || '') || String(b.password || '').length < 8) return err('Name, valid email and password (8+ chars) required');
    if (d.users.some((u: any) => u.email === b.email.toLowerCase())) return err('Account already exists for this email', 409);
    const verifyToken = newToken();
    const user = { id: newId('usr'), name: String(b.name).slice(0, 80), email: b.email.toLowerCase(), role: (d.users.length === 0 ? 'admin' : 'viewer') as Role, passwordHash: hashPassword(b.password), emailVerified: false, verifyTokenHash: sha256(verifyToken), createdAt: new Date().toISOString(), lastLoginAt: null };
    d.users.push(user); audit(user.email, 'auth.register', 'Account registered', ipOf(req)); save();
    const res = loginUser(req, user);
    if (process.env.NODE_ENV !== 'production') { const j = await res.clone().json(); j.data.devEmailVerifyToken = verifyToken; j.data.note = 'No mail provider configured: verification token returned in non-production only.'; return NextResponse.json(j, { headers: { 'Set-Cookie': res.headers.get('set-cookie') || '' } }); }
    return res;
  }
  if (path === 'auth/verify-email' && method === 'POST') {
    const b = await body(req);
    const user = d.users.find((u: any) => u.verifyTokenHash === sha256(String(b.token || '')));
    if (!user) return err('Invalid verification token', 400);
    user.emailVerified = true; user.verifyTokenHash = null; save();
    return ok({ verified: true });
  }
  if (path === 'auth/login' && method === 'POST') {
    const b = await body(req);
    const user = d.users.find((u: any) => u.email === String(b.email || '').toLowerCase());
    if (!user || !verifyPassword(String(b.password || ''), user.passwordHash)) {
      d.loginEvents.unshift({ id: newId('login'), userEmail: String(b.email || 'unknown'), provider: 'password', ip: ipOf(req), userAgent: req.headers.get('user-agent'), status: 'failed', verificationStatus: 'observed', createdAt: new Date().toISOString() }); save();
      return err('Invalid email or password', 401);
    }
    return loginUser(req, user);
  }
  if (path === 'auth/logout' && method === 'POST') return ok({ loggedOut: true }, 200, { 'Set-Cookie': clearCookie });
  if (path === 'auth/forgot' && method === 'POST') {
    const b = await body(req);
    const user = d.users.find((u: any) => u.email === String(b.email || '').toLowerCase());
    const token = newToken();
    if (user) { user.resetTokenHash = sha256(token); user.resetExpires = Date.now() + 3600_000; save(); }
    return ok({ message: 'If the account exists, a reset token was created. Configure a mail provider to email it.', ...(process.env.NODE_ENV !== 'production' && user ? { devResetToken: token } : {}) });
  }
  if (path === 'auth/reset' && method === 'POST') {
    const b = await body(req);
    const user = d.users.find((u: any) => u.resetTokenHash === sha256(String(b.token || '')) && u.resetExpires > Date.now());
    if (!user || String(b.password || '').length < 8) return err('Invalid/expired token or password too short');
    user.passwordHash = hashPassword(b.password); user.resetTokenHash = null; audit(user.email, 'auth.password_reset', 'Password reset completed', ipOf(req)); save();
    return ok({ reset: true });
  }
  if (path === 'auth/google' && method === 'GET') {
    if (!googleConfigured()) return err('Google OAuth not configured: set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET (see README)', 501);
    const state = createSessionToken({ sub: 'google-login', email: '', role: 'viewer', name: 'google-login' }, 600);
    return NextResponse.redirect(googleAuthUrl(state, ['openid', 'email', 'profile', 'https://www.googleapis.com/auth/gmail.metadata']));
  }
  if (path === 'auth/me' && method === 'GET') {
    const s = auth(req); if (!s) return err('Not authenticated', 401);
    const user = d.users.find((u: any) => u.id === s.sub);
    return user ? ok({ user: publicUser(user) }) : err('User not found', 404);
  }

  /* ---- device ingest (session OR device token) ---- */
  if (path === 'events/ingest' && method === 'POST') {
    const s = auth(req);
    const token = req.headers.get('x-device-token') || '';
    const device = token ? d.devices.find((x: any) => x.tokenHash && x.tokenHash === sha256(token)) : null;
    const envTokenOk = !!process.env.DEVICE_INGEST_TOKEN && token === process.env.DEVICE_INGEST_TOKEN;
    if (!s && !device && !envTokenOk) return err('Authentication required: session cookie or x-device-token header', 401);
    if (s && s.role === 'viewer' && !device && !envTokenOk) return err('Viewer role cannot ingest events', 403);
    const b = await body(req);
    const items = Array.isArray(b.events) ? b.events.slice(0, 100) : [b];
    const recorded = items.map((it: any) => recordEvent({ ...it, device: it.device || device?.name }, device ? `device-agent:${device.name}` : 'ingest-api'));
    if (device) { device.lastSeenAt = new Date().toISOString(); device.status = 'online'; save(); }
    return ok({ recorded: recorded.length, events: recorded }, 201);
  }

  /* ---- everything below requires auth ---- */
  const s = auth(req);
  if (!s) return err('Not authenticated', 401);
  const me = d.users.find((u: any) => u.id === s.sub);
  if (!me) return err('Session user no longer exists', 401);
  const requireRole = (...roles: Role[]) => roles.includes(me.role);

  if (path === 'stream' && method === 'GET') {
    let unsub = () => {}; let heartbeat: any;
    const stream = new ReadableStream({
      start(controller) {
        const enc = new TextEncoder();
        controller.enqueue(enc.encode(`event: ready\ndata: ${JSON.stringify({ connected: true, at: new Date().toISOString() })}\n\n`));
        unsub = subscribe((data) => { try { controller.enqueue(enc.encode(data)); } catch { unsub(); } });
        heartbeat = setInterval(() => { try { controller.enqueue(enc.encode(': heartbeat\n\n')); } catch { clearInterval(heartbeat); } }, 25000);
        req.signal.addEventListener('abort', () => { unsub(); clearInterval(heartbeat); try { controller.close(); } catch {} });
      },
      cancel() { unsub(); clearInterval(heartbeat); },
    });
    return new NextResponse(stream, { headers: { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive' } });
  }
  if (path === 'overview') return ok(overview());
  if (path === 'graph') return ok({ nodes: d.nodes, edges: d.edges, notice: 'Nodes/edges labelled sample/estimated are illustrative topology, not observed traffic. Observed events update last-activity via ingest/integrations.' });
  if (path === 'applications') return ok({ applications: d.applications });
  if (path === 'devices' && method === 'GET') return ok({ devices: d.devices.map(({ tokenHash, ...x }: any) => ({ ...x, hasToken: !!tokenHash })) });
  if (path === 'devices' && method === 'POST') {
    if (!requireRole('admin', 'analyst')) return err('Insufficient role', 403);
    const b = await body(req);
    if (!b.name) return err('Device name required');
    const token = newToken();
    const device = { id: newId('dev'), name: String(b.name).slice(0, 80), type: String(b.type || 'device').slice(0, 40), os: String(b.os || 'unknown').slice(0, 60), status: 'registered', lastSeenAt: null, ip: null, tokenHash: sha256(token), verificationStatus: 'observed', ownerId: me.id };
    d.devices.push(device);
    d.nodes.push({ id: device.id, label: device.name, category: 'device', kind: device.type, x: 0, y: 520 + d.devices.length * 40, status: 'registered', ip: null, domain: null, protocol: null, lastActivityAt: null, source: 'device registration', verificationStatus: 'observed' });
    d.alerts.unshift({ id: newId('al'), title: `New device registered: ${device.name}`, severity: 'low', status: 'open', description: 'A device agent token was issued. Store it securely; it is shown once.', source: 'device registration', verificationStatus: 'observed', createdAt: new Date().toISOString() });
    audit(me.email, 'device.register', device.name, ipOf(req)); save();
    return ok({ device: { ...device, tokenHash: undefined }, deviceToken: token, note: 'Shown once. Use as x-device-token header on POST /api/events/ingest.' }, 201);
  }
  if (path === 'network') return ok({ connections: d.network.slice(0, 200), dns: d.dns.slice(0, 200) });
  if (path === 'timeline' && method === 'GET') {
    let rows = [...d.events];
    const query = (q.get('q') || '').toLowerCase(), type = q.get('type'), app = q.get('application'), device = q.get('device');
    if (query) rows = rows.filter((e: any) => JSON.stringify(e).toLowerCase().includes(query));
    if (type) rows = rows.filter((e: any) => e.type === type);
    if (app) rows = rows.filter((e: any) => e.application === app);
    if (device) rows = rows.filter((e: any) => e.device === device);
    rows.sort((a: any, b: any) => q.get('sort') === 'asc' ? a.createdAt.localeCompare(b.createdAt) : b.createdAt.localeCompare(a.createdAt));
    if (q.get('format') === 'csv') return csvRes('digital-flow-timeline.csv', rows);
    const page = Math.max(1, Number(q.get('page') || 1)), pageSize = Math.min(100, Math.max(5, Number(q.get('pageSize') || 15)));
    return ok({ events: rows.slice((page - 1) * pageSize, page * pageSize), total: rows.length, page, pageSize, pages: Math.max(1, Math.ceil(rows.length / pageSize)) });
  }
  if (path === 'login-activity') return ok({ logins: d.loginEvents.slice(0, 200) });
  if (path === 'alerts' && method === 'GET') return ok({ alerts: d.alerts });
  if (path === 'alerts' && method === 'PATCH') {
    const b = await body(req);
    const a = d.alerts.find((x: any) => x.id === b.id);
    if (!a) return err('Alert not found', 404);
    a.status = b.status === 'acknowledged' ? 'acknowledged' : 'open';
    audit(me.email, 'alert.' + a.status, a.title, ipOf(req)); save();
    return ok({ alert: a });
  }
  if (path === 'investigations' && method === 'GET') return ok({ investigations: d.investigations });
  if (path === 'investigations' && method === 'POST') {
    if (!requireRole('admin', 'analyst')) return err('Insufficient role', 403);
    const b = await body(req);
    if (!b.title) return err('Title required');
    const inv = { id: newId('inv'), title: String(b.title).slice(0, 160), status: 'open', device: b.device || null, application: b.application || null, notes: b.note ? [{ text: String(b.note).slice(0, 2000), at: new Date().toISOString(), by: me.email }] : [], createdBy: me.email, createdAt: new Date().toISOString() };
    d.investigations.unshift(inv); audit(me.email, 'investigation.create', inv.title, ipOf(req)); save();
    return ok({ investigation: inv }, 201);
  }
  if (path === 'investigations' && method === 'PATCH') {
    const b = await body(req);
    const inv = d.investigations.find((x: any) => x.id === b.id);
    if (!inv) return err('Investigation not found', 404);
    if (b.note) inv.notes.push({ text: String(b.note).slice(0, 2000), at: new Date().toISOString(), by: me.email });
    if (b.status) inv.status = b.status === 'closed' ? 'closed' : 'open';
    save(); return ok({ investigation: inv });
  }
  if (path === 'integrations') return ok({ integrations: d.integrations.map(publicIntegration) });
  if (path === 'notifications' && method === 'GET') return ok({ notifications: d.notifications });
  if (path === 'notifications' && method === 'PATCH') { d.notifications.forEach((n: any) => n.read = true); save(); return ok({ read: true }); }
  if (path === 'search') {
    const query = (q.get('q') || '').toLowerCase();
    if (!query) return ok({ results: [] });
    const pick = (arr: any[], kind: string, label: (x: any) => string) => arr.filter((x: any) => JSON.stringify(x).toLowerCase().includes(query)).slice(0, 8).map((x: any) => ({ kind, id: x.id, label: label(x) }));
    return ok({ results: [...pick(d.events, 'event', (x: any) => x.title), ...pick(d.devices, 'device', (x: any) => x.name), ...pick(d.applications, 'application', (x: any) => x.name), ...pick(d.nodes, 'node', (x: any) => x.label), ...pick(d.investigations, 'investigation', (x: any) => x.title)] });
  }
  if (path === 'settings' && method === 'GET') return ok({ settings: d.settings[me.id] || { theme: 'dark', alertPrefs: {}, retentionDays: 90, privacy: {} }, profile: publicUser(me) });
  if (path === 'settings' && method === 'PATCH') {
    const b = await body(req);
    d.settings[me.id] = { ...(d.settings[me.id] || {}), ...b.settings };
    if (b.name) me.name = String(b.name).slice(0, 80);
    audit(me.email, 'settings.update', 'Settings/profile updated', ipOf(req)); save();
    return ok({ settings: d.settings[me.id], profile: publicUser(me) });
  }
  if (path === 'auth/password' && method === 'POST') {
    const b = await body(req);
    if (!verifyPassword(String(b.current || ''), me.passwordHash) || String(b.next || '').length < 8) return err('Current password wrong or new password under 8 chars');
    me.passwordHash = hashPassword(b.next); audit(me.email, 'auth.password_change', 'Password changed', ipOf(req)); save();
    return ok({ changed: true });
  }
  if (path === 'users' && method === 'GET') {
    if (!requireRole('admin')) return err('Admin role required', 403);
    return ok({ users: d.users.map(publicUser) });
  }
  if (path === 'users' && method === 'PATCH') {
    if (!requireRole('admin')) return err('Admin role required', 403);
    const b = await body(req);
    const user = d.users.find((u: any) => u.id === b.id);
    if (!user || !['admin', 'analyst', 'viewer'].includes(b.role)) return err('User/role invalid');
    if (user.id === me.id && b.role !== 'admin') return err('You cannot demote yourself');
    user.role = b.role; audit(me.email, 'user.role', `${user.email} -> ${b.role}`, ipOf(req)); save();
    return ok({ user: publicUser(user) });
  }
  if (path === 'audit-logs') {
    if (!requireRole('admin', 'analyst')) return err('Analyst or admin role required', 403);
    return ok({ auditLogs: d.auditLogs.slice(0, 300) });
  }
  if (path === 'reports' && method === 'GET') {
    const type = q.get('type') || 'events';
    const map: Record<string, any[]> = { events: d.events, alerts: d.alerts, devices: d.devices.map(({ tokenHash, ...x }: any) => x), network: d.network, logins: d.loginEvents, investigations: d.investigations, applications: d.applications };
    if (!map[type]) return err('Unknown report type');
    if (q.get('format') === 'csv') { audit(me.email, 'report.export', type, ipOf(req)); save(); return csvRes(`digital-flow-${type}.csv`, map[type]); }
    return ok({ type, count: map[type].length, generatedAt: new Date().toISOString(), rows: map[type].slice(0, 50) });
  }
  /* ---- Gmail integration ---- */
  if (path === 'integrations/gmail/connect' && method === 'GET') {
    if (!googleConfigured()) return err('Gmail credentials missing: set GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET in .env.local (see README Gmail setup), then reconnect.', 501);
    const state = createSessionToken({ sub: me.id, email: me.email, role: me.role, name: 'gmail-connect' }, 600);
    return ok({ authUrl: googleAuthUrl(state, ['openid', 'email', 'https://www.googleapis.com/auth/gmail.metadata']) });
  }
  if (path === 'integrations/gmail/disconnect' && method === 'POST') {
    delete d.gmailTokens[me.id];
    const integ = d.integrations.find((i: any) => i.provider === 'google');
    integ.status = 'disconnected'; integ.authStatus = 'not_authenticated'; integ.lastSyncAt = null;
    audit(me.email, 'gmail.disconnect', 'Gmail disconnected', ipOf(req)); save();
    return ok({ disconnected: true });
  }
  if (path === 'integrations/gmail/sync' && method === 'POST') {
    const tok = d.gmailTokens[me.id];
    if (!tok) return err('Gmail is not connected for this account. Connect it first (requires Google OAuth credentials).', 400);
    try {
      let access = tok.access_token;
      if (tok.expires_at && tok.expires_at < Date.now() && tok.refresh_token) {
        const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: process.env.GOOGLE_CLIENT_ID!, client_secret: process.env.GOOGLE_CLIENT_SECRET!, refresh_token: tok.refresh_token, grant_type: 'refresh_token' }) });
        if (!r.ok) throw new Error('Token refresh failed; reconnect Gmail');
        const j = await r.json(); access = j.access_token; tok.access_token = access; tok.expires_at = Date.now() + (j.expires_in || 3600) * 1000;
      }
      const list = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=20', { headers: { Authorization: `Bearer ${access}` } });
      if (!list.ok) throw new Error(`Gmail API error ${list.status}`);
      const { messages = [] } = await list.json();
      tok.seen = tok.seen || [];
      let recorded = 0;
      for (const m of messages) {
        if (tok.seen.includes(m.id)) continue;
        const meta = await fetch(`https://gmail.googleapis.com/gmail/v1/users/me/messages/${m.id}?format=metadata&metadataHeaders=From&metadataHeaders=To&metadataHeaders=Subject&metadataHeaders=Date`, { headers: { Authorization: `Bearer ${access}` } });
        if (!meta.ok) continue;
        const mj = await meta.json();
        const headers: Record<string, string> = {};
        for (const hd of mj.payload?.headers || []) headers[hd.name.toLowerCase()] = hd.value;
        recordEvent({ type: 'email', application: 'Gmail', device: 'Gmail API', title: headers.subject || 'Email metadata', description: `From: ${headers.from || '?'} To: ${headers.to || '?'} Date: ${headers.date || '?'} Labels: ${(mj.labelIds || []).join(',')}`, domain: 'mail.google.com', protocol: 'HTTPS', timestamp: mj.internalDate ? Number(mj.internalDate) : undefined }, 'gmail-api');
        tok.seen.push(m.id); recorded++;
      }
      const integ = d.integrations.find((i: any) => i.provider === 'google');
      integ.lastSyncAt = new Date().toISOString(); integ.error = null; integ.status = 'connected'; markGmailObserved(d, tok.email); save();
      return ok({ synced: recorded, note: 'Metadata only (gmail.metadata scope); message bodies are not fetched or stored.' });
    } catch (e: any) {
      const integ = d.integrations.find((i: any) => i.provider === 'google');
      integ.error = e.message; save();
      return err(e.message, 502);
    }
  }
  return err(`Unknown API route: ${method} /api/${path}`, 404);
}


function markGmailObserved(d: any, email?: string) {
  const now = new Date().toISOString();
  for (const n of d.nodes || []) {
    if (n.id === 'gmail') { n.status = 'connected'; n.verificationStatus = 'observed'; n.source = `Gmail API${email ? ' (' + email + ')' : ''}`; n.lastActivityAt = now; }
    if (n.id === 'google') { n.status = 'connected'; n.verificationStatus = 'observed'; n.source = 'Google OAuth / Gmail API'; n.lastActivityAt = now; }
  }
  for (const e of d.edges || []) {
    if (['e1','e2','e10'].includes(e.id)) { e.verificationStatus = 'observed'; e.source = 'Gmail API'; }
  }
  const app = (d.applications || []).find((a: any) => a.id === 'app_gmail');
  if (app) { app.status = 'connected'; app.verificationStatus = 'observed'; app.lastActivityAt = now; }
}

/* Gmail / Google OAuth callback must work before a session exists for login,
   and with a session for Gmail connect — handled ahead of the auth gate. */
async function oauthCallback(req: NextRequest) {
  const url = new URL(req.url);
  const code = url.searchParams.get('code');
  const state = verifySessionToken(url.searchParams.get('state'));
  if (!code || !state) return err('Invalid OAuth callback (missing code/state)', 400);
  if (!googleConfigured()) return err('Google OAuth not configured on server', 501);
  try {
    const tokens = await googleTokenExchange(code);
    const infoRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', { headers: { Authorization: `Bearer ${tokens.access_token}` } });
    const info = infoRes.ok ? await infoRes.json() : {};
    const d = db();
    if (state.name === 'gmail-connect') {
      d.gmailTokens[state.sub] = { access_token: tokens.access_token, refresh_token: tokens.refresh_token || d.gmailTokens[state.sub]?.refresh_token, expires_at: Date.now() + (tokens.expires_in || 3600) * 1000, email: info.email, seen: d.gmailTokens[state.sub]?.seen || [] };
      const integ = d.integrations.find((i: any) => i.provider === 'google');
      integ.status = 'connected'; integ.authStatus = `connected as ${info.email || 'google account'}`; integ.error = null;
      markGmailObserved(d, info.email);
      audit(state.email, 'gmail.connect', `Gmail connected (${info.email || ''})`, ipOf(req)); save();
      return NextResponse.redirect(new URL('/?gmail=connected', req.url));
    }
    // google-login
    if (!info.email) return err('Google did not return an email', 502);
    let user = d.users.find((u: any) => u.email === info.email.toLowerCase());
    if (!user) {
      user = { id: newId('usr'), name: info.name || info.email, email: info.email.toLowerCase(), role: d.users.length === 0 ? 'admin' : 'viewer', passwordHash: hashPassword(newToken()), emailVerified: !!info.email_verified, createdAt: new Date().toISOString(), lastLoginAt: null };
      d.users.push(user);
    } else if (!d.users.some((u: any) => u.role === 'admin')) user.role = 'admin';
    // Same consent also connects Gmail (metadata) for this real account.
    d.gmailTokens[user.id] = { access_token: tokens.access_token, refresh_token: tokens.refresh_token || d.gmailTokens[user.id]?.refresh_token, email: info.email, connectedAt: new Date().toISOString(), seen: d.gmailTokens[user.id]?.seen || [] };
    const integ = d.integrations.find((i: any) => i.provider === 'google');
    if (integ) { integ.status = 'connected'; integ.authStatus = `connected as ${info.email}`; integ.error = null; }
    markGmailObserved(d, info.email);
    audit(user.email, 'auth.google_login', `Google login + Gmail connected (${info.email})`, ipOf(req)); save();
    const res = loginUser(req, user, 'google');
    return NextResponse.redirect(new URL('/?gmail=connected', req.url), { headers: { 'Set-Cookie': res.headers.get('set-cookie') || '' } });
  } catch (e: any) { return err(e.message, 502); }
}

export async function GET(req: NextRequest, ctx: { params: Promise<{ slug: string[] }> }) {
  const { slug } = await ctx.params;
  if (slug.join('/') === 'integrations/gmail/callback' || slug.join('/') === 'auth/google/callback') return oauthCallback(req);
  return handle(req, slug);
}
export async function POST(req: NextRequest, ctx: { params: Promise<{ slug: string[] }> }) { return handle(req, (await ctx.params).slug); }
export async function PATCH(req: NextRequest, ctx: { params: Promise<{ slug: string[] }> }) { return handle(req, (await ctx.params).slug); }
export async function DELETE(req: NextRequest, ctx: { params: Promise<{ slug: string[] }> }) { return handle(req, (await ctx.params).slug); }
