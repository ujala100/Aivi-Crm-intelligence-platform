# Functional Requirements Document (FRD): AIVI Revenue OS v4.0

**Document Status:** Baseline Reference v4.0.1 (Greenfield Build — Review-Hardened)  
**Related Docs:** `01_AIVI_CRM_Executive_Overview_and_Market_Audit.md`, `02_AIVI_CRM_Redesign_PRD.md`, `03_AIVI_CRM_BRD.md`  
**Backend Base Path:** `/api/crm/*` (Node.js + Express on `127.0.0.1:8010`, `trust proxy = 1`)  

---

## 1. Standard API Envelope, Errors & Pagination

### 1.1 Response Envelope
All `/api/crm/*` JSON endpoints return a consistent envelope:

```json
// Success
{
  "ok": true,
  "data": {},
  "meta": {
    "requestId": "req_01J...",
    "pagination": { "page": 1, "limit": 50, "total": 3997, "totalPages": 80 }
  }
}

// Error
{
  "ok": false,
  "error": {
    "code": "STAGE_CLAIM_CONFLICT",
    "message": "Lead has already been claimed by another associate.",
    "details": {},
    "requestId": "req_01J..."
  }
}
```

### 1.2 Standard HTTP Status Codes
- `200 OK` / `201 Created`: Successful read, update, or creation (and idempotent duplicate webhook).
- `400 Bad Request`: Malformed JSON or invalid query parameters.
- `401 Unauthorized`: Missing/expired Firebase JWT, invalid/expired SSE ticket, or invalid/missing webhook HMAC signature/timestamp.
- `403 Forbidden`: Valid JWT, but user is missing/inactive in `crm_users` or lacks RBAC permission.
- `404 Not Found`: Resource ID does not exist or is archived.
- `409 Conflict`: Stage 1 claim race lost, optimistic lock `version` mismatch (`VERSION_CONFLICT`), or duplicate lead (if strict block `[DECISION NEEDED: DN-07]`).
- `422 Unprocessable Entity`: Zod schema validation failure or Blueprint stage-gating rule failed.
- `429 Too Many Requests`: Rate limit exceeded.

### 1.3 Pagination & Filtering (`GET /api/crm/accounts`)
- **Pagination:** `page` (default `1`), `limit` (default `50`, max `200`).
- **Active Scope:** Always filters `archived_at IS NULL` by default.
- **Required/Optional Filters:**
  - `workspace`: `campus | hmw` (required)
  - `stage`: `0..10` (comma-separated supported)
  - `q`: Search string matched via partial `pg_trgm` indexes across `name`, `primary_email`, `phone_normalized`, `website_domain` (`< 300ms`)
  - `assigned_rep_uid`: Filter by owner (`unassigned` for Open Pool)
  - `rotting`: `true` (`last_activity_at < NOW() - INTERVAL '7 days'` and `stage BETWEEN 1 AND 9`)
  - `callback_due`: `overdue | today | upcoming`
  - `sort`: `last_activity_desc | created_desc | deal_value_desc | next_callback_asc`

---

## 2. Full Endpoint Matrix

| Domain | Method | Endpoint | Auth / Role | Purpose |
| :--- | :--- | :--- | :--- | :--- |
| **System** | `GET` | `/api/crm/health` | Public | DB connectivity & uptime check |
| **System** | `GET` | `/api/crm/health/integrity` | Admin / Super Admin | Data integrity check (duplicate phones/domains, orphan/unmapped records, inactive owners) |
| **Auth** | `GET` | `/api/crm/me` | JWT (Any active) | Current user profile from `crm_users` + today's attendance |
| **Users** | `GET` | `/api/crm/users` | JWT (Any active) | Active team roster (for Admin simulator & attribution) |
| **Users** | `POST` / `PATCH` | `/api/crm/users` / `/:uid` | Admin / Super Admin | Create/update rep, role, products, `is_active` |
| **Accounts** | `GET` | `/api/crm/accounts` | JWT (Scoped) | Paginated, filtered active accounts (`pg_trgm` search) |
| **Accounts** | `GET` | `/api/crm/accounts/stage-counts` | JWT (Scoped) | Exact lead counts & pipeline value per stage (`0..10`) respecting current filters |
| **Accounts** | `POST` | `/api/crm/accounts` | JWT (Any active) | Create lead (normalizes `phone_normalized`, `website_domain`) |
| **Accounts** | `GET` | `/api/crm/accounts/:id` | JWT (Scoped) | Full account detail + recent calls & activity logs |
| **Accounts** | `PATCH` | `/api/crm/accounts/:id` | JWT (Scoped) | Update fields (requires `version` optimistic lock; increments `version`) |
| **Accounts** | `DELETE` | `/api/crm/accounts/:id` | Admin / Super Admin | **Soft-delete only** (`archived_at = NOW()`); preserves immutable call/audit logs |
| **Accounts** | `GET` | `/api/crm/accounts/:id/activity` | JWT (Scoped) | Chronological audit log (`crm_activity_logs`) for the account |
| **Pipeline** | `POST` | `/api/crm/accounts/:id/transition` | JWT (Scoped) | Atomic `SELECT FOR UPDATE` claim + Blueprint stage transition |
| **Pipeline** | `POST` | `/api/crm/accounts/bulk-assign` | Admin / Super Admin | Bulk-assign selected accounts to an active `rep_uid` (transactional + audit logged) |
| **Pipeline** | `POST` | `/api/crm/accounts/reclaim` | Admin / Super Admin | Bulk reclaim stalled leads (`> 7 days` inactive, stages `2–9`) to Stage 1 |
| **Import/Export** | `POST` | `/api/crm/accounts/import` | Admin / Super Admin | Optional CSV/JSON batch import (`import_batch_id`, `legacy_stage`, row-level errors) |
| **Import/Export** | `GET` | `/api/crm/accounts/export` | Admin / Super Admin | Export filtered active workspace accounts as CSV |
| **Calls** | `GET` | `/api/crm/accounts/:id/calls` | JWT (Scoped) | List immutable call/outreach logs for account |
| **Calls** | `POST` | `/api/crm/accounts/:id/calls` | JWT (Scoped) | Log manual call/DM/email/meeting (`Idempotency-Key` supported) |
| **Attendance** | `GET` | `/api/crm/attendance/today` | JWT (Any active) | Current user's attendance record for today (IST) |
| **Attendance** | `POST` | `/api/crm/attendance/sign-in` | JWT (Any active) | Record Sign-In (`present` ≤ 10:30 IST, else `late`; real IP via `trust proxy`; idempotent) |
| **Attendance** | `POST` | `/api/crm/attendance/heartbeat` | JWT (Any active) | 5-min heartbeat updating `last_seen_at` |
| **Attendance** | `POST` | `/api/crm/attendance/sign-out` | JWT (Any active) | Record `sign_out_at`, `total_shift_minutes`, shift summary |
| **Attendance** | `GET` | `/api/crm/attendance` | Admin / Super Admin | List all reps' attendance + daily call counts |
| **Attendance** | `GET` | `/api/crm/attendance/export` | Admin / Super Admin | Export attendance report as CSV |
| **Dialer** | `POST` | `/api/crm/dialer/initiate` | JWT (Scoped) | Click-to-call adapter stub (`tel:` fallback if unconfigured) |
| **Webhooks** | `POST` | `/api/crm/webhooks/dialer` | HMAC-SHA256 | Inbound dialer call event (`ringing`, `answered`, `completed`, `missed`, `busy`, `failed`) |
| **Webhooks** | `GET` | `/api/crm/webhooks/logs` | Admin / Super Admin | Inspect `crm_webhook_logs` delivery & signature status |
| **Config** | `GET` / `PUT` | `/api/crm/config/dialer` | Admin / Super Admin | View (secrets **masked**) / rotate encrypted dialer provider & HMAC secret |
| **Analytics** | `GET` | `/api/crm/analytics/summary` | JWT (Scoped) | KPIs, Stage-0-excluded funnel (Pool-to-Win + Qualified Win Rate), Daily Call Tracker |
| **Realtime** | `POST` | `/api/crm/events/ticket` | JWT (Any active) | Optional: issue single-use 30s SSE ticket (only if using native `EventSource`) |
| **Realtime** | `GET` | `/api/crm/events` | Fetch-Bearer JWT or 30s Ticket | Server-Sent Events (`SSE`) stream |

---

## 3. RBAC Matrix & 0ms Role View Simulator

| Capability | `super_admin` | `admin` | `associate` |
| :--- | :---: | :---: | :---: |
| View Stage 1 Open Pool (`assigned_rep_uid IS NULL`) | Yes | Yes | Yes |
| View & edit all assigned leads across all reps | Yes | Yes | Own leads only |
| Claim Stage 1 lead / log calls / advance owned deals | Yes | Yes | Yes |
| Soft-delete (`archive`) account | Yes | Yes | No (`403`) |
| Bulk assign / reclaim stalled leads (`> 7 days`) | Yes | Yes | No (`403`) |
| 0ms Role View Simulator (in-memory UI perspective filter) | Yes | Yes | No |
| View Admin Attendance Dashboard & CSV export | Yes | Yes | Own status only |
| Configure Dialer Webhook & rotate HMAC secret | Yes | Yes | No (`403`) |
| View `/api/crm/health/integrity` | Yes | Yes | No (`403`) |
| Manage `crm_users` & roles | Yes | Limited | No (`403`) |
| CSV Import / Export | Yes | Yes | No (`403`) |

---

## 4. Stage Transition Matrix (11-Stage Blueprint Gating)

- **Canonical Stages:** `0` (`not_interested`), `1` (`start`), `2` (`follow_up`), `3` (`email_sent`), `4` (`scheduling_demo`), `5` (`scheduled_demo`), `6` (`mou_sent`), `7` (`follow_up_mou_sent`), `8` (`mou_signed`), `9` (`free_pilot_session`), `10` (`final_stage`).
- **DB Consistency:** PostgreSQL `chk_stage_key_match` guarantees `stage` and `stage_key` never drift.
- **Mandatory Concurrency:** Every transition requires `version` (optimistic lock). Transitions out of `Stage 1` execute `SELECT ... FOR UPDATE` and atomically set `assigned_rep_uid = current_uid`, `claimed_at = NOW()`.

| From Stage | To Stage | Gating / Validation Rule | Side Effects |
| :--- | :--- | :--- | :--- |
| `1` | `2..10` | **Blueprint Gate:** Requires `phone_normalized` (≥ 10 digits) **OR** valid `linkedin_url`. | Atomic claim (`assigned_rep_uid`, `claimed_at`), `version + 1`, audit log. |
| `Any (1..9)` | `0` | **Bypass contact gate;** requires non-empty `disqualified_reason`; optional `reopen_after_date`. | Sets `disqualified_reason`, excludes from funnel/win-rate, audit log. |
| `0` | `1` | Re-open to Open Pool (Admin or post-`reopen_after_date` **`[DECISION NEEDED: DN-06]`**). | Clears `assigned_rep_uid` (or retains per policy), clears `disqualified_reason`. |
| `Any` | `5` | Accepts `demo_scheduled_at` and optional `demo_link`. | Updates `demo_scheduled_at` / `demo_link` (`COALESCE`), `version + 1`, SSE push. |
| `Any` | `6` | Accepts optional `mou_doc_url`. Sets `mou_sent_at = COALESCE(mou_sent_at, NOW())`. | Updates milestone timestamp/link, `version + 1`, SSE push. |
| `Any` | `8` | Sets `mou_signed_at = COALESCE(mou_signed_at, NOW())`. | Updates milestone timestamp, `version + 1`, SSE push. |
| `Any` | `9` | Sets `pilot_started_at = COALESCE(pilot_started_at, NOW())`. | Updates milestone timestamp, `version + 1`, SSE push. |
| `Any` | `10` | Sets `closed_won_at = COALESCE(closed_won_at, NOW())`. | Updates milestone timestamp, counts in Won Revenue, SSE push. |

---

## 5. Server-Sent Events (SSE) Auth & Event Schemas (`/api/crm/events`)

### 5.1 Browser Authentication (Important)
Native browser `EventSource` **cannot attach custom `Authorization: Bearer` headers**. Therefore:
- **Primary approach (recommended):** Frontend connects via `fetch()` streaming (e.g., `@microsoft/fetch-event-source`) passing `Authorization: Bearer <Firebase_ID_Token>`.
- **Alternative (if using native `EventSource`):** Client calls `POST /api/crm/events/ticket` (authenticated via Bearer JWT) to receive a **single-use, 30-second TTL opaque ticket**, and opens `/api/crm/events?ticket=<opaque_ticket>`.
- **Strict Rule:** Never place raw Firebase ID Tokens in URL query parameters (prevents token leakage into Nginx/access logs).
- **Keepalive & Reconnect:** Server emits `: ping\n\n` every **25 seconds** to prevent Nginx idle timeouts, sets `X-Accel-Buffering: no`, and clients reconnect with exponential backoff.

### 5.2 Event Payloads
Events are scoped by workspace and RBAC (associates only receive events for Stage 1 Open Pool or their own `assigned_rep_uid`):

```json
// 1. Account Claimed / Stage Changed
{
  "type": "account.stage_changed",
  "workspace": "campus",
  "accountId": 1042,
  "fromStage": 1,
  "toStage": 2,
  "assignedRepUid": "uid_abc",
  "version": 2,
  "timestamp": "2026-12-22T10:15:00+05:30"
}

// 2. Call Logged (Manual or Dialer Webhook)
{
  "type": "call.logged",
  "workspace": "hmw",
  "accountId": 318,
  "repUid": "uid_abc",
  "source": "dialer_webhook",
  "durationSec": 142,
  "timestamp": "2026-12-22T10:18:30+05:30"
}

// 3. Attendance Updated
{
  "type": "attendance.updated",
  "uid": "uid_abc",
  "dateIst": "2026-12-22",
  "status": "late",
  "timestamp": "2026-12-22T10:34:00+05:30"
}
```

---

## 6. Dual-Workspace Isolation (`apps/web/src/config/workspaces.ts`)

*(Path is `src/config/workspaces.ts` if the team chooses separate repos instead of a monorepo `[DECISION NEEDED: DN-01]`.)*

- **`campus` (AIVI Campus OS):** Labels (`Add College`, `Dean / TPO / Principal`), email placeholder (`tpo@college.edu.in`), required state/region selector (no hardcoded default state), Campus OS pricing slabs.
- **`hmw` (HackMyWebsite.io):** Labels (`Add Lead`, `Founder / CTO / Agency Owner`), email placeholder (`founder@startup.com`), tech stack tags (`Cursor`, `Lovable`, `Next.js`, `Supabase`, `WordPress`, `Shopify`, `React`, `Vercel`), Quick Pitch displaying actual `missing_headers_count` & `security_score` (never hardcoded `0`).
- **No Zero-Flash:** Switching workspaces displays TanStack Query skeleton loaders until data resolves.

---

## 7. Security & Non-Functional Requirements (NFRs)

1. **Auth & Zero Firestore:** Verify Firebase ID Tokens via `jose` (RS256 JWKS). Zero Firestore SDK imports anywhere in frontend or backend.
2. **Reverse Proxy IP Trust:** Configure `app.set('trust proxy', 1)` in Express (single trusted Nginx hop) so `req.ip` reflects the real client IP for `crm_attendance.ip_address` and rate limiting.
3. **Encrypted Secrets & Masking:** Store `is_secret = TRUE` values in `crm_config` using **AES-256-GCM** encrypted with `CONFIG_ENCRYPTION_KEY`. `GET /api/crm/config/dialer` must return `{ hasSecret: true }` instead of the secret value.
4. **Input Validation (Zod):** Every `POST`/`PATCH`/`PUT` body and query param is validated with shared Zod schemas (including `contacts_json` item shape) before hitting PostgreSQL.
5. **CORS & Headers:** Strict CORS allowlist (`https://crm.aiviintelligence.com` + configured staging/local dev origins); `Cache-Control: no-cache, no-store, must-revalidate` on `index.html`.
6. **Rate Limiting:**
   - Standard authenticated API: `120 req/min` per user/IP.
   - Auth / Attendance Sign-In / SSE Ticket: `20 req/min` per IP.
   - Inbound Webhook (`/api/crm/webhooks/dialer`): `300 req/min` per IP.
7. **HMAC, Replay Protection & Composite Idempotency (`/api/crm/webhooks/dialer`):**
   - Require `X-AIVI-Signature` (HMAC-SHA256 of raw body using decrypted secret from `crm_config`) and `X-AIVI-Timestamp` (reject if `|now - ts| > 300` seconds).
   - Constant-time signature comparison (`crypto.timingSafeEqual`).
   - Build idempotency key as `${provider}:${external_call_id}:${event_type}` so lifecycle events (`call.ringing`, `call.completed`) are all recorded while exact retries return `200 OK` with `ignored_duplicate`.
8. **Zero Autonomous Outbound:** No background cron, queue, or trigger may send emails or WhatsApp messages.
9. **Performance:** `< 300ms` search/filter response on `4,000+` accounts via partial `pg_trgm` GIN indexes, `/stage-counts`, and virtualized UI lists.

---

## 8. Expanded QA Acceptance Criteria (Kiran — Vitest + Playwright)

- [ ] **Auth & RBAC:** Unauthenticated requests return `401`; inactive `crm_users` return `403`; associates cannot access other reps' Stage `2–10` leads or Admin endpoints (`403`).
- [ ] **SSE Auth & Keepalive:** Browser receives live `account.stage_changed` / `call.logged` events via `fetch`-Bearer (or 30s single-use ticket); raw Firebase JWTs never appear in query strings; reused/expired tickets return `401`.
- [ ] **Attendance Cutoff, Real IP & Heartbeat:** Sign-In at `10:30:00 IST` → `present`; `10:30:01 IST` → `late`; `ip_address` records proxied client IP (not `127.0.0.1`); 5-min heartbeat updates `last_seen_at`; Sign-Out computes `total_shift_minutes`.
- [ ] **Atomic Claim Concurrency:** Simultaneous Stage 1 → Stage 2 claim from 2 browser tabs succeeds for 1 rep (`200`) and returns `409 Conflict` to the second tab.
- [ ] **Optimistic Locking & `stage_key` Integrity:** Updating an account with a stale `version` returns `409 Conflict`; DB rejects mismatched `(stage, stage_key)` inserts/updates.
- [ ] **Soft Delete & Immutable Call Logs:** Archiving (`DELETE`) sets `archived_at` and hides the account from active views/KPIs; hard-deleting an account with existing call logs is blocked by PostgreSQL `ON DELETE RESTRICT`.
- [ ] **Blueprint Stage Gating:** Moving Stage 1 → Stage 2 without a 10+ digit phone or LinkedIn URL returns `422`; moving Stage 1 → Stage 0 without `disqualified_reason` returns `422`; moving Stage 1 → Stage 0 *with* `disqualified_reason` succeeds (`200`).
- [ ] **Dialer Webhook Security & Lifecycle Idempotency:** Invalid/missing HMAC or expired timestamp (`> 300s`) returns `401` and logs `signature_valid = false`; `call.ringing` and `call.completed` for the same `external_call_id` BOTH process; re-sending `call.completed` returns `200` (`ignored_duplicate`); `GET /config/dialer` never exposes plaintext secret.
- [ ] **Workspace Isolation & Zero-Flash:** Zero Campus OS strings appear in `hmw` modals/forms; switching workspaces shows skeletons instead of `0` KPIs.
- [ ] **Funnel Math, Stage Counts & Search SLA:** `Stage 0` and archived accounts are excluded from Win Rate (both Pool-to-Win and Qualified) and Open Pipeline Revenue; `/stage-counts` matches seeded totals; search/filter on `4,000+` seeded leads completes in `< 300ms`.
