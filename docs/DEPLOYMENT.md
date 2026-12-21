# Deployment

## Option A — Docker (app + PostgreSQL + Redis)
```bash
cp .env.example .env   # set SESSION_SECRET, POSTGRES_PASSWORD, provider keys
docker compose up --build -d
# app on http://localhost:3000, Postgres 5432, Redis 6379
```
Put HTTPS in front (Caddy/Nginx/Cloudflare) in production and set
`GOOGLE_REDIRECT_URI` to the public callback URL.

## Option B — Vercel + managed services
1. Import repo in Vercel (Next.js auto-detected). SSE `/api/stream` works.
2. Provision managed PostgreSQL (Neon/Supabase/RDS) + Redis (Upstash).
3. Set env vars from `.env.example` in Vercel project settings.
4. Run `npx prisma migrate deploy` against `DATABASE_URL` and swap
   `lib/store.ts` to Prisma (see README) — the JSON file store is for local /
   single-instance use and does not persist across serverless instances.
5. Standalone WebSocket server (`server/ws.mjs`) needs a long-running Node
   host (Railway/Render/Fly/VPS); SSE covers live updates without it.

## Option C — Node host / VPS
```bash
npm ci && npm run build
SESSION_SECRET=... npm start        # port 3000
npm run ws                          # optional WebSocket broadcaster, port 3001
```
Run under systemd/pm2 behind an HTTPS reverse proxy.

## Database migrations
```bash
DATABASE_URL=postgresql://... npx prisma migrate dev --name init   # dev
DATABASE_URL=postgresql://... npx prisma migrate deploy            # prod
```

## Backup & logging
- Postgres: scheduled `pg_dump` to object storage; test restores.
- JSON store mode: back up the `.data/` volume.
- Logs: app writes to stdout — collect via host/Docker/Vercel logs; audit
  trail is in-app (Audit Logs module) and in the `AuditLog` table.
- Secrets: only via env/secret manager, never in Git. Rotate
  `SESSION_SECRET` to invalidate all sessions.
