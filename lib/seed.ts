import { hashPassword } from './auth';

/**
 * Seed data is SAMPLE / ESTIMATED topology so the graph is explorable before
 * any provider is connected. Every record carries verificationStatus:
 * 'sample' | 'estimated' | 'observed'. Sample data is NEVER presented as live.
 * Real events arrive via Gmail sync, WhatsApp webhooks, or POST /api/events/ingest.
 */
export interface DB {
  users: any[]; sessions: any[]; devices: any[]; applications: any[]; integrations: any[];
  events: any[]; network: any[]; dns: any[]; loginEvents: any[]; nodes: any[]; edges: any[];
  alerts: any[]; investigations: any[]; notifications: any[]; auditLogs: any[];
  settings: Record<string, any>; gmailTokens: Record<string, any>;
}
const now = Date.now();
const h = 3600_000;
const iso = (t: number) => new Date(t).toISOString();

export function seedDB(): DB {
  const users: any[] = []; // real accounts only — first Google/register user becomes admin
  const devices: any[] = []; // register real devices in-app
  const applications = [
    { id: 'app_gmail', name: 'Gmail', category: 'email', vendor: 'Google', status: 'not_connected', lastActivityAt: null, verificationStatus: 'sample' },
    { id: 'app_whatsapp', name: 'WhatsApp Business', category: 'messaging', vendor: 'Meta', status: 'not_connected', lastActivityAt: null, verificationStatus: 'sample' },
    { id: 'app_browser', name: 'Browser', category: 'web', vendor: '—', status: 'sample_topology', lastActivityAt: iso(now - 1 * h), verificationStatus: 'sample' },
    { id: 'app_github', name: 'GitHub', category: 'cloud', vendor: 'GitHub', status: 'sample_topology', lastActivityAt: iso(now - 5 * h), verificationStatus: 'sample' },
  ];
  const integrations = [
    { id: 'int_gmail', name: 'Gmail', provider: 'google', status: 'disconnected', authStatus: 'not_authenticated', permissions: ['openid', 'email', 'https://www.googleapis.com/auth/gmail.metadata'], lastSyncAt: null, error: null },
    { id: 'int_whatsapp', name: 'WhatsApp Business Cloud API', provider: 'meta', status: 'disconnected', authStatus: 'not_authenticated', permissions: ['whatsapp_business_messaging'], lastSyncAt: null, error: null },
    { id: 'int_device', name: 'Device Agent (ingest API)', provider: 'digital-flow', status: 'available', authStatus: 'device_token', permissions: ['events:ingest'], lastSyncAt: null, error: null },
  ];
  const nodes = [
    { id: 'iphone', label: 'iPhone 17', category: 'device', kind: 'iPhone', x: 0, y: 160, status: 'registered', ip: null, domain: null, protocol: null, lastActivityAt: iso(now - h), source: 'sample seed', verificationStatus: 'sample' },
    { id: 'laptop', label: 'Windows Laptop', category: 'device', kind: 'Windows Laptop', x: 0, y: 360, status: 'registered', ip: null, domain: null, protocol: null, lastActivityAt: iso(now - 3 * h), source: 'sample seed', verificationStatus: 'sample' },
    { id: 'browser', label: 'Browser', category: 'application', kind: 'Browser', x: 260, y: 360, status: 'sample', ip: null, domain: null, protocol: 'HTTPS', lastActivityAt: iso(now - h), source: 'sample seed', verificationStatus: 'sample' },
    { id: 'gmail', label: 'Gmail', category: 'application', kind: 'Gmail', x: 260, y: 60, status: 'not_connected', ip: null, domain: 'mail.google.com', protocol: 'HTTPS / IMAP metadata via API', lastActivityAt: null, source: 'sample seed — connect Gmail for observed data', verificationStatus: 'estimated' },
    { id: 'whatsapp', label: 'WhatsApp Business', category: 'application', kind: 'WhatsApp', x: 260, y: 210, status: 'not_connected', ip: null, domain: 'graph.facebook.com', protocol: 'HTTPS webhook', lastActivityAt: null, source: 'sample seed — official Business API only', verificationStatus: 'estimated' },
    { id: 'google', label: 'Google Services', category: 'cloud', kind: 'Google Services', x: 520, y: 60, status: 'estimated', ip: null, domain: '*.google.com', protocol: 'TLS', lastActivityAt: null, source: 'estimated provider infrastructure', verificationStatus: 'estimated' },
    { id: 'meta', label: 'Meta Infrastructure', category: 'cloud', kind: 'Cloud Services', x: 520, y: 210, status: 'estimated', ip: null, domain: '*.facebook.com', protocol: 'TLS', lastActivityAt: null, source: 'estimated provider infrastructure', verificationStatus: 'estimated' },
    { id: 'websites', label: 'Websites', category: 'web', kind: 'Websites', x: 520, y: 360, status: 'sample', ip: null, domain: null, protocol: 'HTTPS', lastActivityAt: iso(now - h), source: 'sample seed', verificationStatus: 'sample' },
    { id: 'cloud', label: 'Cloud Services', category: 'cloud', kind: 'Cloud Services', x: 780, y: 160, status: 'estimated', ip: null, domain: null, protocol: 'TLS', lastActivityAt: null, source: 'estimated', verificationStatus: 'estimated' },
    { id: 'endpoints', label: 'Network Endpoints', category: 'network', kind: 'Network Endpoints', x: 780, y: 360, status: 'sample', ip: null, domain: null, protocol: 'TCP/UDP', lastActivityAt: iso(now - 2 * h), source: 'sample seed — register a device agent for observed metadata', verificationStatus: 'sample' },
    { id: 'recipient', label: 'Recipient', category: 'external', kind: 'Recipient', x: 780, y: 40, status: 'estimated', ip: null, domain: null, protocol: null, lastActivityAt: null, source: 'estimated', verificationStatus: 'estimated' },
  ];
  const edge = (id: string, source: string, target: string, label: string, vs = 'estimated') => ({
    id, source, target, label, protocol: 'TLS', lastActivityAt: iso(now - 2 * h),
    metadataSource: vs === 'estimated' ? 'Estimated provider relationship (not observed traffic)' : 'Sample seed',
    verificationStatus: vs,
  });
  const edges = [
    edge('e1', 'iphone', 'gmail', 'mail metadata'), edge('e2', 'gmail', 'google', 'provider API'),
    edge('e3', 'google', 'recipient', 'delivery (estimated)'),
    edge('e4', 'iphone', 'whatsapp', 'business messaging'), edge('e5', 'whatsapp', 'meta', 'webhooks'),
    edge('e6', 'meta', 'recipient', 'delivery (estimated)'),
    edge('e7', 'laptop', 'browser', 'browsing', 'sample'), edge('e8', 'browser', 'websites', 'HTTPS', 'sample'),
    edge('e9', 'websites', 'endpoints', 'remote server', 'sample'),
    edge('e10', 'laptop', 'gmail', 'mail metadata'), edge('e11', 'google', 'cloud', 'cloud', 'estimated'),
    edge('e12', 'iphone', 'endpoints', 'network', 'sample'),
  ];
  const events: any[] = []; const network: any[] = []; const dns: any[] = []; // real events only
  const loginEvents: any[] = [];
  const alerts = [
    { id: 'al_1', title: 'Gmail integration not connected', severity: 'medium', status: 'open', description: 'No observed email metadata will appear until Google OAuth credentials are configured and Gmail is connected.', source: 'integration health', verificationStatus: 'observed', createdAt: iso(now - 4 * h) },
    { id: 'al_2', title: 'Sample topology in use', severity: 'low', status: 'open', description: 'Graph nodes/edges labelled sample/estimated are illustrative, not observed traffic.', source: 'system', verificationStatus: 'observed', createdAt: iso(now - 4 * h) },
  ];
  const investigations: any[] = [];
  const notifications = [
    { id: 'nt_1', title: 'Welcome to DIGITAL FLOW', body: 'Sign in with your real Google ID to connect Gmail and sync real email metadata.', read: false, createdAt: iso(now - h) },
  ];
  const auditLogs = [
    { id: 'aud_1', actor: 'system', action: 'seed.created', detail: 'Real-account workspace initialized (no demo users, no sample events)', ip: null, createdAt: iso(now - 30 * 24 * h) },
  ];
  return {
    users, sessions: [], devices, applications, integrations, events, network, dns, loginEvents,
    nodes, edges, alerts, investigations, notifications, auditLogs,
    settings: { _default: { theme: 'dark', alertPrefs: { newDevice: true, unusualLogin: true, unknownApp: true, integrationFailure: true }, retentionDays: 90, privacy: { shareMetadata: false } } },
    gmailTokens: {},
  };
}
