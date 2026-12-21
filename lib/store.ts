import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { seedDB, type DB } from './seed';

/**
 * Zero-config persistence: file-backed JSON store under .data/ (gitignored).
 * Production path: prisma/schema.prisma (PostgreSQL) mirrors every model here —
 * see README "Switching to PostgreSQL". Swap this module's implementation for
 * Prisma Client queries; API/services above it stay unchanged.
 */
const dir = process.env.DATA_DIR || (process.env.VERCEL ? '/tmp/digital-flow-data' : join(process.cwd(), '.data'));
const file = join(dir, 'db.json');
const g = globalThis as any;

export function db(): DB {
  if (g.__df_db) return g.__df_db;
  try {
    if (existsSync(file)) { g.__df_db = JSON.parse(readFileSync(file, 'utf8'));
      const before = (g.__df_db.users || []).length;
      g.__df_db.users = (g.__df_db.users || []).filter((u: any) => !String(u.email).endsWith('@digitalflow.local'));
      for (const k of Object.keys(g.__df_db.gmailTokens || {})) if (!g.__df_db.users.some((u: any) => u.id === k)) delete g.__df_db.gmailTokens[k];
      const d0=g.__df_db;
      d0.events=(d0.events||[]).filter((e:any)=>e.verificationStatus!=='sample');
      d0.network=(d0.network||[]).filter((e:any)=>e.verificationStatus!=='sample');
      d0.dns=(d0.dns||[]).filter((e:any)=>e.verificationStatus!=='sample');
      d0.loginEvents=(d0.loginEvents||[]).filter((e:any)=>e.verificationStatus!=='sample');
      d0.devices=(d0.devices||[]).filter((e:any)=>e.verificationStatus!=='sample');
      d0.investigations=(d0.investigations||[]).filter((e:any)=>!String(e.title).startsWith('Sample'));
      d0.alerts=(d0.alerts||[]).filter((e:any)=>e.id!=='al_2');
      save();
      return g.__df_db; }
  } catch { /* fall through to reseed */ }
  g.__df_db = seedDB();
  save();
  return g.__df_db;
}
export function save() {
  try { mkdirSync(dir, { recursive: true }); writeFileSync(file, JSON.stringify(g.__df_db, null, 2)); }
  catch (e) { console.error('[digital-flow] store save failed', e); }
}
export function audit(actor: string, action: string, detail: string, ip: string | null = null) {
  const d = db();
  d.auditLogs.unshift({ id: `aud_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`, actor, action, detail, ip, createdAt: new Date().toISOString() });
  d.auditLogs = d.auditLogs.slice(0, 1000);
}

/** In-process pub/sub for SSE. Production multi-instance: back with Redis pub/sub. */
type Sub = (data: string) => void;
const subs: Set<Sub> = g.__df_subs || (g.__df_subs = new Set());
export function subscribe(fn: Sub) { subs.add(fn); return () => { subs.delete(fn); }; }
export function publish(event: any) {
  const payload = `event: activity\ndata: ${JSON.stringify(event)}\n\n`;
  for (const fn of subs) { try { fn(payload); } catch { /* dropped client */ } }
}
export const subscriberCount = () => subs.size;
