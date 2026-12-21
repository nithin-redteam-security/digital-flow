# DIGITAL FLOW API

Base: `/api`. Responses: `{ ok:true, data }` or `{ ok:false, error }`.
Auth: HttpOnly signed session cookie `df_session` (7 days). Roles: admin > analyst > viewer.
Rate limits: 30/min auth routes, 240/min others (per IP, in-process).

| Method | Path | Auth | Description |
|---|---|---|---|
| GET | /health | public | Service status, store info |
| POST | /auth/register | public | Create account (viewer), sets session |
| POST | /auth/login | public | Login, records login event + audit |
| POST | /auth/logout | session | Clear session |
| GET | /auth/me | session | Current user |
| POST | /auth/forgot · /auth/reset | public | Password reset token flow |
| POST | /auth/verify-email | public | Verify email token |
| POST | /auth/password | session | Change password |
| GET | /auth/google | public | Google OAuth login redirect |
| GET | /overview | session | Stats, charts series, recent events/alerts/logins (computed from store) |
| GET | /graph | session | Data-flow nodes + edges with verification status |
| GET | /applications | session | Applications |
| GET/POST | /devices | session / analyst+ | List / register device (returns one-time token) |
| GET | /network | session | Network connections + DNS events |
| GET | /timeline?q&type&application&device&sort&page&pageSize&format=csv | session | Activity timeline |
| GET | /login-activity | session | Login events |
| GET/POST/PATCH | /investigations | session / analyst+ | List / create / add note, close |
| GET/PATCH | /alerts | session | List / acknowledge |
| GET | /integrations | session | Real integration status (credentials-missing aware) |
| GET | /integrations/gmail/connect | session | Returns Google OAuth URL (501 if credentials missing) |
| GET | /integrations/gmail/callback | OAuth | Token exchange, stores tokens server-side |
| POST | /integrations/gmail/sync | session | Fetch gmail.metadata, record observed email events |
| POST | /integrations/gmail/disconnect | session | Remove tokens, mark disconnected |
| GET/POST | /integrations/whatsapp/webhook | Meta | Verify handshake / status+message events |
| POST | /events/ingest | session(analyst+) or x-device-token | Ingest observed event(s) → store → SSE broadcast |
| GET | /stream | session | SSE live activity stream (`event: activity`) |
| GET | /search?q= | session | Global search |
| GET/PATCH | /notifications | session | List / mark all read |
| GET | /reports?type=events\|alerts\|devices\|network\|logins\|investigations\|applications&format=csv | session | Report preview / CSV export |
| GET/PATCH | /settings | session | Profile + persisted preferences |
| GET/PATCH | /users | admin | List users / change role |
| GET | /audit-logs | analyst+ | Audit trail |

Event ingest payload: `{ type, application, device, title, description, status, domain, ip, protocol, timestamp }`
or `{ events: [...] }` (max 100). Types: email, message, dns, web, login, network, device, integration, system.
