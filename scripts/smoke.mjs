// API smoke test against a running server:  BASE=http://localhost:3000 npm run smoke
const BASE = process.env.BASE || 'http://localhost:3000';
let cookie = '';
async function call(path, opts = {}) {
  const r = await fetch(BASE + path, { ...opts, headers: { 'Content-Type': 'application/json', Cookie: cookie, ...(opts.headers || {}) } });
  const set = r.headers.get('set-cookie'); if (set) cookie = set.split(';')[0];
  const text = await r.text();
  let j; try { j = JSON.parse(text); } catch { j = { raw: text.slice(0, 120) }; }
  console.log(`${opts.method || 'GET'} ${path} -> ${r.status}`, j.ok !== undefined ? `ok=${j.ok}` : '');
  return { status: r.status, j };
}
const assert = (c, m) => { if (!c) { console.error('FAIL:', m); process.exitCode = 1; } else console.log('  ✓', m); };

let r = await call('/api/health'); assert(r.j.data.status === 'up', 'health up');
r = await call('/api/overview'); assert(r.status === 401, 'overview protected when logged out');
const smokeEmail = `smoke-${Date.now()}@example.com`;
r = await call('/api/auth/register', { method: 'POST', body: JSON.stringify({ name: 'Smoke Test', email: smokeEmail, password: 'SmokeTest@123' }) });
assert(r.j.ok && cookie, 'real account register + session cookie');
r = await call('/api/overview'); assert(r.j.ok && typeof r.j.data.stats.totalEvents === 'number', 'overview stats from backend');
r = await call('/api/graph'); assert(r.j.data.nodes.length >= 10 && r.j.data.edges.length >= 10, 'graph nodes/edges');
r = await call('/api/events/ingest', { method: 'POST', body: JSON.stringify({ type: 'network', application: 'SmokeTest', device: 'Windows Laptop', title: 'Smoke ingest event', domain: 'example.com', protocol: 'TLS' }) });
assert(r.status === 201 && r.j.data.events[0].verificationStatus === 'observed', 'ingest creates observed event');
r = await call('/api/timeline?q=Smoke%20ingest'); assert(r.j.data.total >= 1, 'ingested event in timeline');
r = await call('/api/integrations'); assert(r.j.ok, 'integrations status');
r = await call('/api/reports?type=events&format=csv'); assert(r.status === 200, 'CSV report export');
console.log(process.exitCode ? 'SMOKE FAILED' : 'SMOKE PASSED');
