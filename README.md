# DIGITAL FLOW

**🚀 Live app: https://digital-flow-8as3.onrender.com**

**Digital Activity & Data Flow Intelligence Platform**
*Understand everything that happens across your digital world.*

A full-stack, premium dark cybersecurity SaaS: interactive live data-flow graph,
activity timeline, network intelligence, investigations, alerts, integrations,
reports, RBAC user management and audit logs — all wired to real backend APIs.

> **Honesty rule built into the product:** every record carries
> `verificationStatus: sample | estimated | observed`. The **live deployment
> has no demo accounts and no sample events** — sign in with a real Google
> account; Gmail metadata connects and syncs in the same consent, and the
> first real account becomes admin. Observed data only arrives via Gmail sync,
> WhatsApp Business webhooks, or authenticated device event ingest. No TLS
> interception, no personal-WhatsApp access claims, no secret monitoring —
> authorized devices/accounts only.

## Quick start (zero-config local)

```bash
cd digital-flow
npm install
npm run dev          # http://localhost:3000
```

Local-dev seed accounts only (not present on the live deployment; change password after first local login):
`admin@digitalflow.local / DigitalFlow@123` (admin) ·
`analyst@digitalflow.local / DigitalFlow@123` (analyst)

Verify end-to-end (server running in another terminal):

```bash
npm test             # unit tests (auth crypto, session, event normalization)
npm run smoke        # API smoke: health → login → overview → graph → ingest → timeline → CSV
npm run build && npm start   # production
```

Try the genuine-event workflow by hand:

```bash
# 1) login (saves cookie), 2) ingest an observed event, 3) watch it appear
#    live in the dashboard (SSE) and in Activity Timeline.
curl -c cookies.txt -X POST localhost:3000/api/auth/login -H 'Content-Type: application/json' \
  -d '{"email":"admin@digitalflow.local","password":"DigitalFlow@123"}'
curl -b cookies.txt -X POST localhost:3000/api/events/ingest -H 'Content-Type: application/json' \
  -d '{"type":"dns","application":"Browser","device":"Windows Laptop","title":"DNS lookup github.com","domain":"github.com","protocol":"UDP/53"}'
```

## Stack

Next.js 15 (App Router) · React 19 · TypeScript · Tailwind CSS 3 ·
@xyflow/react 12 (React Flow) · Framer Motion · Lucide · Recharts ·
Node API routes (modular services in `lib/`) · SSE real-time stream +
standalone WebSocket server (`server/ws.mjs`) · Prisma schema for PostgreSQL ·
Redis-ready (compose service; used for pub/sub + rate-limit in multi-instance prod) · Docker.

## Folder structure

```
app/page.tsx                  Full client app: auth screen, shell, 14 modules, graph
app/layout.tsx, globals.css   Root layout, premium dark glass theme
app/api/[...slug]/route.ts    REST API dispatch (auth, modules, ingest, SSE,
                              Gmail OAuth/sync, WhatsApp webhook, reports…)
lib/auth.ts                   scrypt password hashing, HMAC session cookie, RBAC types
lib/store.ts                  File-backed JSON store (.data/db.json) + SSE pub/sub
lib/seed.ts                   Clearly-labelled SAMPLE topology/events + demo users
lib/services.ts               Event normalization/recording, overview aggregation
prisma/schema.prisma          PostgreSQL models (production persistence)
server/ws.mjs                 Standalone WebSocket broadcaster (npm run ws)
scripts/smoke.mjs             API smoke test
tests/core.test.ts            node:test unit tests (npm test, via tsx)
docs/API.md, docs/DEPLOYMENT.md
Dockerfile, docker-compose.yml, .env.example
```

## Modules (all navigable, real backend state, loading/empty/error states)

Overview · Live Data Flow (signature React Flow graph: animated edges,
click node/edge → investigation panel with metadata/source/verification,
search, category filter, path highlight, zoom/pan/drag, full-screen) ·
Applications · Connected Devices (register + one-time agent token) ·
Network Intelligence (connections + DNS metadata) · Activity Timeline
(search/filter/sort/pagination/CSV/detail) · Login Activity · Investigations
(create/notes/close/export) · Security Alerts (acknowledge) · Integrations ·
Reports (CSV + print/PDF) · Settings (persisted prefs, password) ·
User Management (admin role changes) · Audit Logs.

## Database architecture

Local: `.data/db.json` (gitignored), seeded on first run — zero config.
Production: PostgreSQL via `prisma/schema.prisma` with models **User, Session,
Device, Application, Integration, ActivityEvent, NetworkConnection, DnsEvent,
LoginEvent, DataFlowNode, DataFlowEdge, SecurityAlert, Investigation,
Notification, AuditLog, UserSettings** (indexed, relational). To switch:
set `DATABASE_URL`, run `npx prisma migrate dev --name init`, and implement
`lib/store.ts` with Prisma Client — API/services/UI shapes are identical.

## Environment variables

See `.env.example`: `SESSION_SECRET` (required in prod), `DATABASE_URL`,
`REDIS_URL`, `GOOGLE_CLIENT_ID/SECRET/REDIRECT_URI`,
`WHATSAPP_VERIFY_TOKEN/ACCESS_TOKEN/PHONE_NUMBER_ID/APP_SECRET`,
`DEVICE_INGEST_TOKEN`, `WS_PORT`. Never commit real secrets.

## Gmail integration setup (official API, least-privilege)

1. Google Cloud Console → create project → enable **Gmail API**.
2. OAuth consent screen (External; add yourself as test user while unverified).
3. Credentials → OAuth client ID (Web) → authorized redirect URI:
   `http://localhost:3000/api/integrations/gmail/callback` (and your prod URL).
4. Put `GOOGLE_CLIENT_ID/SECRET` in `.env.local`, restart, open
   **Integrations → Connect Gmail**, approve, then **Sync now**.
Scopes: `openid email gmail.metadata` — metadata only (from/to/subject/date/
labels); bodies are never fetched or stored. Tokens live server-side only;
refresh + disconnect are implemented. The same Google OAuth powers
"Continue with Google" login.

## WhatsApp integration setup (official Business Cloud API only)

Meta for Developers → WhatsApp Business app → get `WHATSAPP_ACCESS_TOKEN`,
`WHATSAPP_PHONE_NUMBER_ID`, choose `WHATSAPP_VERIFY_TOKEN`; set webhook URL to
`https://<your-host>/api/integrations/whatsapp/webhook` and subscribe to
`messages`. Sent/delivered/read statuses and inbound-message metadata are
normalized into observed events. **Personal WhatsApp activity is not accessible
through any official API and this platform does not claim it.**

## Device monitoring architecture

Register a device in **Connected Devices** → one-time token → your authorized
Windows/macOS agent or browser extension POSTs connection metadata to
`/api/events/ingest` with header `x-device-token`. Agents themselves are not
bundled/installed by this repo (documented architecture + working ingest API);
only monitor devices you own/are authorized for.

## Deployment

See `docs/DEPLOYMENT.md`: Vercel (frontend+API, SSE works; use managed
Postgres + Redis), any Node host, or `docker compose up --build`
(app + Postgres 16 + Redis 7). HTTPS via host/reverse proxy; back up Postgres
(`pg_dump`) / `.data` volume; logs via platform stdout.

## Known limitations

- Provider credentials are not included: Gmail/WhatsApp show
  "credentials missing / disconnected" until you add your own (by design —
  never fake-connected).
- Postgres/Redis are provisioned in compose and modelled in Prisma, but the
  zero-config runtime store is the JSON file until you run migrations and swap
  `lib/store.ts` (documented above).
- Email verification / password-reset tokens are issued but need a mail
  provider (SMTP/Resend/etc.) to send; in non-production they are returned in
  the API response for local testing only.
- Rate limiting + SSE pub/sub are in-process; back them with Redis for
  multi-instance production.
- Device agents are registration + ingest architecture, not installed agents.
