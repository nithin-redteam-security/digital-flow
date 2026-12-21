import { newId } from './auth';
import { db, save, publish, audit } from './store';

/** Event normalization shared by ingest API, Gmail sync and WhatsApp webhooks. */
export function normalizeEvent(input: any, source: string) {
  const types = ['email', 'message', 'dns', 'web', 'login', 'network', 'device', 'integration', 'system'];
  const type = types.includes(input?.type) ? input.type : 'system';
  return {
    id: newId('evt'), type,
    application: String(input?.application || 'Unknown').slice(0, 80),
    device: String(input?.device || 'Unknown device').slice(0, 80),
    title: String(input?.title || `${type} event`).slice(0, 160),
    description: String(input?.description || '').slice(0, 1000),
    status: ['ok', 'warning', 'error'].includes(input?.status) ? input.status : 'ok',
    source, verificationStatus: 'observed' as const,
    domain: input?.domain ? String(input.domain).slice(0, 255) : null,
    ip: input?.ip ? String(input.ip).slice(0, 64) : null,
    protocol: input?.protocol ? String(input.protocol).slice(0, 32) : null,
    createdAt: input?.timestamp && !isNaN(Date.parse(input.timestamp)) ? new Date(input.timestamp).toISOString() : new Date().toISOString(),
  };
}
export function recordEvent(input: any, source: string) {
  const d = db();
  const event = normalizeEvent(input, source);
  d.events.unshift(event);
  d.events = d.events.slice(0, 5000);
  if (['network', 'dns', 'web'].includes(event.type)) {
    d.network.unshift({ id: newId('net'), sourceIp: null, destIp: event.ip, domain: event.domain, protocol: event.protocol || 'TLS', port: event.protocol === 'UDP/53' ? 53 : 443, device: event.device, application: event.application, status: event.status, verificationStatus: 'observed', source, createdAt: event.createdAt });
  }
  if (event.type === 'dns' && event.domain) d.dns.unshift({ id: newId('dns'), query: event.domain, recordType: 'A', device: event.device, verificationStatus: 'observed', createdAt: event.createdAt });
  const app = d.applications.find((a: any) => a.name.toLowerCase() === event.application.toLowerCase());
  if (app) app.lastActivityAt = event.createdAt;
  save();
  publish(event); // -> SSE -> dashboard + graph update live
  return event;
}
export function overview() {
  const d = db();
  const observed = d.events.filter((e: any) => e.verificationStatus === 'observed');
  const byDay: Record<string, number> = {};
  for (const e of d.events) { const k = e.createdAt.slice(0, 10); byDay[k] = (byDay[k] || 0) + 1; }
  const series = Object.entries(byDay).sort().slice(-14).map(([date, events]) => ({ date: date.slice(5), events }));
  const byApp: Record<string, number> = {};
  for (const e of d.events) byApp[e.application] = (byApp[e.application] || 0) + 1;
  return {
    stats: {
      connectedApplications: d.integrations.filter((i: any) => i.status === 'connected').length,
      totalApplications: d.applications.length,
      registeredDevices: d.devices.length,
      activeConnections: d.edges.length,
      totalEvents: d.events.length,
      observedEvents: observed.length,
      sampleEvents: d.events.length - observed.length,
      openAlerts: d.alerts.filter((a: any) => a.status === 'open').length,
      investigations: d.investigations.filter((i: any) => i.status === 'open').length,
    },
    series,
    byApplication: Object.entries(byApp).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value),
    recentEvents: d.events.slice(0, 8),
    alerts: d.alerts.filter((a: any) => a.status === 'open').slice(0, 5),
    integrationHealth: d.integrations.map(publicIntegration),
    latestLogins: d.loginEvents.slice(0, 5),
    dataNotice: observed.length === 0
      ? 'No observed events yet — charts include clearly-labelled SAMPLE events. Connect Gmail/WhatsApp Business or ingest device events.'
      : `${observed.length} observed event(s); remaining events are labelled sample.`,
  };
}
export function publicIntegration(i: any) {
  const gmailConfigured = !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
  const waConfigured = !!(process.env.WHATSAPP_VERIFY_TOKEN && process.env.WHATSAPP_ACCESS_TOKEN);
  const configured = i.provider === 'google' ? gmailConfigured : i.provider === 'meta' ? waConfigured : true;
  return { ...i, configured, credentialsMissing: !configured };
}
export function publicUser(u: any) {
  const { passwordHash, verifyTokenHash, resetTokenHash, resetExpires, ...rest } = u; return rest;
}
export { audit };
