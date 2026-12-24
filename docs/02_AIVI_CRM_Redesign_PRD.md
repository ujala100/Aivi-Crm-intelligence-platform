# Product Requirements Document (PRD): AIVI Revenue OS v4.0

**Document Status:** Baseline Reference v4.0.1 (Greenfield Build — Review-Hardened)  
**Products Covered:** **AIVI Campus OS** (`campus`) & **HackMyWebsite.io** (`hmw`)  
**Team (7 Interns):** Ujala, Ayushi, Priyanshi, Adnan, Praveen, Vineet, Kiran  
**Governance:** Collaborative finalization by the 7-intern team with prior acknowledgment and final PR approval from Leadership.

---

## 1. Objective & Scope

Design and build **AIVI Revenue OS v4.0** in a **new repository from scratch** as a fast, enterprise-ready, dual-product B2B Sales CRM capable of scaling to **25,000+ leads** (with `< 300ms` search/filter latency at 4,000+ leads per workspace):
1. **Greenfield Architecture:** Clean PostgreSQL 16 schema, strict TypeScript/Zod contracts, soft-delete immutability, and zero legacy technical debt.
2. **Optional Future CSV/Legacy Import:** Support batch CSV/JSON ingestion (`import_batch_id`, `legacy_stage`) if Leadership provides historical `v3.0.2` exports.
3. **Standardized 11-Stage Pipeline:** Canonical state machine from `Stage 0: Not Interested` through `Stage 10: Final Stage` with DB-enforced `stage`/`stage_key` consistency.
4. **Explicit Salesperson Attendance:** Daily Sign-In (10:30 AM IST cutoff), 5-minute heartbeat, Sign-Out, real-IP capture behind Nginx (`trust proxy`), and Admin Attendance Dashboard.
5. **Dialer-Ready Webhook Layer:** HMAC-SHA256 verified inbound call-event ingestion, encrypted secrets, composite idempotency keys, and SSE real-time updates.
6. **100% Workspace Separation:** Zero cross-product copy leaks between `campus` and `hmw`.

---

## 2. Fixed Technical Stack & Constraints

- **Frontend:** React 19, TypeScript (strict), Vite, Tailwind CSS, shadcn/ui (Radix primitives), TanStack Query, Lucide Icons.
- **Auth:** Firebase Authentication (Email/Password + Google Sign-In) — **strictly for authentication; zero Firestore reads/writes**.
- **Backend:** Node.js + Express (`127.0.0.1:8010`, `app.set('trust proxy', 1)` behind single Nginx reverse proxy), `pg`, `jose` (RS256 JWKS JWT verification), HMAC-SHA256 webhook verifier, Server-Sent Events (`SSE`).
- **Database:** PostgreSQL 16 (`aivi_revenue_crm`) with `pg_trgm` extension.
- **Secrets at Rest:** Sensitive config entries (`is_secret = TRUE` in `crm_config`) encrypted with **AES-256-GCM** using environment key `CONFIG_ENCRYPTION_KEY`; never returned in plaintext over any API.
- **Outbound Guardrail:** Zero autonomous outbound email or WhatsApp dispatch.
- **Testing:** Vitest (unit/API) + Playwright (E2E smoke, concurrency, and stage-gating tests).

---

## 3. Standardized 11-Stage Pipeline

Both workspaces (`campus` and `hmw`) share the same **11-stage canonical state machine** with workspace-specific labels and exit criteria:

| Stage Code | Stage Key | Campus OS Label | HackMyWebsite.io Label | Description / Exit Criteria |
| :--- | :--- | :--- | :--- | :--- |
| **0** | `not_interested` | **0. Not Interested** | **0. Not Interested** | Parked / opted out / disqualified (`disqualified_reason` required; optional `reopen_after_date`). **Excluded from active funnel & win-rate denominators.** |
| **1** | `start` | **1. Start** | **1. Start** | Uncontacted Open Pool lead. |
| **2** | `follow_up` | **2. Follow-up** | **2. Follow-up** | Initial outreach attempted / connected; callback alarm set. |
| **3** | `email_sent` | **3. Email Sent** | **3. Email Sent** | Pitch deck / passive scan score / teaser email or DM dispatched. |
| **4** | `scheduling_demo` | **4. Scheduling Demo** | **4. Scheduling Demo** | Prospect agreed to demo/walkthrough; coordinating calendar slot. |
| **5** | `scheduled_demo` | **5. Scheduled Demo** | **5. Scheduled Demo** | Calendar invite & Meet link confirmed (`demo_scheduled_at` + optional `demo_link`). |
| **6** | `mou_sent` | **6. MOU Sent** | **6. Proposal / MOU Sent** | Commercial proposal / pilot MOU sent (`mou_sent_at` + optional `mou_doc_url`). |
| **7** | `follow_up_mou_sent` | **7. Follow-up MOU Sent** | **7. Follow-up Proposal** | Active negotiation / legal or pricing follow-up post-send. |
| **8** | `mou_signed` | **8. MOU Signed** | **8. Agreement Signed** | Signed agreement verified (`mou_signed_at` set). |
| **9** | `free_pilot_session` | **9. Free Pilot Session** | **9. Free Pilot / Trial** | Live 30-day structured pilot (Campus) or DNS-verified trial (HMW) (`pilot_started_at` set). |
| **10** | `final_stage` | **10. Final Stage (Won)** | **10. Final Stage (Won)** | Fully closed, converted, paid subscriber / active institutional partner (`closed_won_at` set). |

### Optional Future Legacy Stage Mapping (`v3.0.2` CSV Import Only)
If Leadership supplies a `v3.0.2` export for optional import, `legacy_stage` preserves the original label and maps as follows:
- `8. Not Interested` → `0. Not Interested`
- `1. Start` → `1. Start`
- `2. Follow-up Call` / `2. Passive Scan Run` → `2. Follow-up`
- `3. Email Sent` / `3. Score DM / Email` → `3. Email Sent`
- `4. Scheduled Demo` → `5. Scheduled Demo`
- `5. Warm Lead` → `4. Scheduling Demo` vs. manual review queue **`[DECISION NEEDED: DN-02]`**
- `6. MOU Signing` / `6. Pro Proposal` → `6. MOU Sent`
- `7. Closed / Pilot Live` / `7. Closed Won` → `10. Final Stage`

---

## 4. Product Workspaces & Pricing Slabs

### Workspace 1: `campus` — AIVI Campus OS
- **Starter:** `INR 99,999` (Up to 1,000 students)
- **Growth:** `INR 1,79,999` (1,001–2,000 students)
- **Pro Flagship:** `INR 2,49,999` (2,001–3,000 students) *(Default)*
- **University Enterprise:** `INR 4,50,000` (3,000+ students)

### Workspace 2: `hmw` — HackMyWebsite.io
- **Builder Pro Annual:** `INR 18,000` *(Default)*
- **Agency White-Label Pro:** `INR 59,988` (10 Targets + Custom PDF)
- **Enterprise DevSecOps:** `INR 1,50,000`

---

## 5. Core Feature Modules

### 5.1 Daily Attendance Module (Sign-In & Sign-Out)
- **Mandatory Sign-In Prompt:** Upon login, reps without a record for `today_ist` must click **Sign In for Today** (records `sign_in_at`, real client IP via Express `trust proxy = 1`, user agent, IST date).
- **Cutoff Rule:** `sign_in_at <= 10:30:00 IST` → `present`; `sign_in_at > 10:30:00 IST` → `late`.
- **5-Minute Heartbeat:** Updates `last_seen_at` while the CRM tab is active.
- **Explicit Sign-Out:** Records `sign_out_at`, computes `total_shift_minutes`, sets `status = 'signed_out'`, and displays a shift summary (`Calls Logged Today`, `Connected Calls`, `Session Duration`).
- **Admin Attendance Dashboard:** Live KPI counts (`Present`, `Late`, `Absent`, `Signed Out`), rep table with call counts, date-range filters, and CSV export.

### 5.2 Dialer Integration & Webhook Layer
- **Admin Webhook Config:** Receiver URL display, HMAC-SHA256 secret rotation (encrypted via AES-256-GCM in `crm_config`; masked on `GET`), and delivery log viewer (`crm_webhook_logs`).
- **Inbound Dialer Webhook (`POST /api/crm/webhooks/dialer`):** Verifies HMAC-SHA256 + timestamp replay window (`±300s`), enforces idempotency using composite key `${provider}:${external_call_id}:${event_type}` (so `call.ringing`, `call.answered`, and `call.completed` for the same call never collide), matches `phone_normalized` on active (`archived_at IS NULL`) `crm_accounts`, inserts into `crm_call_logs` (`duration_sec`, `recording_url`), and pushes an SSE event.
- **Click-to-Call Stub:** `Dial` button routes to the dialer adapter when configured, or falls back cleanly to `tel:<phone>`.

### 5.3 Sales Pipeline, Lead Workspace & Modals
- **Virtualized Kanban & Table:** Smooth rendering and `< 300ms` search/filter on 4,000+ leads using PostgreSQL `pg_trgm` indexes plus a dedicated `/api/crm/accounts/stage-counts` endpoint for accurate column badges under pagination.
- **Concurrency & Locking:** Atomic Stage 1 claim via `SELECT ... FOR UPDATE` (`409 Conflict` if already claimed), optimistic locking (`version`) on lead updates, and soft delete (`archived_at`) to protect immutable call/audit logs.
- **Bulk Operations:** Admin bulk assign (`/api/crm/accounts/bulk-assign`) and stalled-lead reclaim (`> 7 days` inactive, `/api/crm/accounts/reclaim`).
- **100% Workspace-Isolated Copy:** Separate `apps/web/src/config/workspaces.ts` (or `src/config/workspaces.ts` if non-monorepo) definitions for `campus` and `hmw` (no Campus OS placeholders or hardcoded states in HMW).

### 5.4 Analytics, Revenue Dashboard & Call Tracker
- **Clean Funnel Math:** `Stage 0: Not Interested` and archived accounts (`archived_at IS NOT NULL`) are strictly excluded from Open Pipeline Revenue, Conversion Velocity, and Win Rate. Track both **Pool-to-Win Conversion** (`stage 10 / stages 1..10`) and **Qualified Win Rate** (`stage 10 / stages 4..10`).
- **Zero-Flash UX:** Skeleton placeholders during workspace switches instead of flashing `0`.
- **Daily Rep Call Tracker:** Tracks progress against `45 calls/day` with IST date filters.

---

## 6. Full PostgreSQL 16 DDL (`aivi_revenue_crm`)

```sql
-- Extensions required for fast fuzzy/substring search (<300ms)
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- Shared Trigger Function: Keep updated_at current on every UPDATE
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 1. CRM Users (Synced with Firebase Auth UID; zero Firestore)
CREATE TABLE IF NOT EXISTS crm_users (
  uid TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('super_admin', 'admin', 'associate')),
  assigned_products TEXT[] NOT NULL DEFAULT ARRAY['campus', 'hmw'],
  territories TEXT[] NOT NULL DEFAULT '{}',
  daily_call_target INTEGER NOT NULL DEFAULT 45 CHECK (daily_call_target > 0),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_crm_users_active_role
  ON crm_users (is_active, role);

DROP TRIGGER IF EXISTS trg_crm_users_updated_at ON crm_users;
CREATE TRIGGER trg_crm_users_updated_at
  BEFORE UPDATE ON crm_users
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 2. CRM Accounts (Dual-Workspace Leads & Deals; Soft Delete Only)
-- contacts_json item schema (validated via Zod):
-- { name: string, role?: string, email?: string, phone?: string, linkedin_url?: string, is_primary?: boolean }
CREATE TABLE IF NOT EXISTS crm_accounts (
  account_id BIGSERIAL PRIMARY KEY,
  workspace TEXT NOT NULL CHECK (workspace IN ('campus', 'hmw')),
  name TEXT NOT NULL,
  stage SMALLINT NOT NULL DEFAULT 1 CHECK (stage BETWEEN 0 AND 10),
  stage_key TEXT NOT NULL DEFAULT 'start',
  legacy_stage TEXT,
  import_batch_id TEXT,
  assigned_rep_uid TEXT REFERENCES crm_users(uid) ON DELETE SET NULL,
  claimed_at TIMESTAMPTZ,
  last_activity_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  next_callback_at TIMESTAMPTZ,

  -- Contact & Identity
  primary_contact_name TEXT,
  primary_contact_role TEXT,
  primary_email TEXT,
  primary_phone TEXT,
  phone_normalized TEXT,
  linkedin_url TEXT,
  website_url TEXT,
  website_domain TEXT,
  state_region TEXT,
  city TEXT,

  -- Commercials & Product-Specific Metadata
  pricing_slab TEXT,
  deal_value_inr NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (deal_value_inr >= 0),
  channel_partner TEXT NOT NULL DEFAULT 'Direct',
  tech_stack TEXT[] NOT NULL DEFAULT '{}',
  security_score SMALLINT CHECK (security_score BETWEEN 0 AND 100),
  missing_headers_count SMALLINT CHECK (missing_headers_count >= 0),
  contacts_json JSONB NOT NULL DEFAULT '[]'::jsonb,

  -- Stage 0 Disqualification & Cool-off
  disqualified_reason TEXT,
  reopen_after_date DATE,

  -- Milestone Timestamps & Supporting Links
  demo_scheduled_at TIMESTAMPTZ,
  demo_link TEXT,
  mou_sent_at TIMESTAMPTZ,
  mou_doc_url TEXT,
  mou_signed_at TIMESTAMPTZ,
  pilot_started_at TIMESTAMPTZ,
  closed_won_at TIMESTAMPTZ,

  -- Optimistic Concurrency, Soft Delete & Audit
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  archived_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  -- Enforce strict 1:1 mapping between stage integer and canonical stage_key
  CONSTRAINT chk_stage_key_match CHECK (
    (stage = 0  AND stage_key = 'not_interested') OR
    (stage = 1  AND stage_key = 'start') OR
    (stage = 2  AND stage_key = 'follow_up') OR
    (stage = 3  AND stage_key = 'email_sent') OR
    (stage = 4  AND stage_key = 'scheduling_demo') OR
    (stage = 5  AND stage_key = 'scheduled_demo') OR
    (stage = 6  AND stage_key = 'mou_sent') OR
    (stage = 7  AND stage_key = 'follow_up_mou_sent') OR
    (stage = 8  AND stage_key = 'mou_signed') OR
    (stage = 9  AND stage_key = 'free_pilot_session') OR
    (stage = 10 AND stage_key = 'final_stage')
  ),

  CONSTRAINT chk_stage0_reason
    CHECK (stage <> 0 OR (disqualified_reason IS NOT NULL AND length(trim(disqualified_reason)) > 0))
);

-- Core Partial B-Tree Indexes (active non-archived records)
CREATE INDEX IF NOT EXISTS idx_crm_accounts_ws_stage
  ON crm_accounts (workspace, stage) WHERE archived_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_crm_accounts_rep_ws_stage
  ON crm_accounts (assigned_rep_uid, workspace, stage) WHERE archived_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_crm_accounts_rotting
  ON crm_accounts (workspace, stage, last_activity_at)
  WHERE archived_at IS NULL AND stage BETWEEN 1 AND 9;
CREATE INDEX IF NOT EXISTS idx_crm_accounts_phone_norm
  ON crm_accounts (phone_normalized)
  WHERE archived_at IS NULL AND phone_normalized IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_crm_accounts_domain
  ON crm_accounts (website_domain)
  WHERE archived_at IS NULL AND website_domain IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_crm_accounts_callback
  ON crm_accounts (next_callback_at)
  WHERE archived_at IS NULL AND next_callback_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_crm_accounts_import_batch
  ON crm_accounts (import_batch_id) WHERE import_batch_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_crm_accounts_last_activity
  ON crm_accounts (last_activity_at DESC) WHERE archived_at IS NULL;

-- pg_trgm GIN Indexes for <300ms substring/fuzzy search across 4,000-25,000+ leads
CREATE INDEX IF NOT EXISTS idx_crm_accounts_name_trgm
  ON crm_accounts USING GIN (name gin_trgm_ops) WHERE archived_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_crm_accounts_email_trgm
  ON crm_accounts USING GIN (primary_email gin_trgm_ops) WHERE archived_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_crm_accounts_phone_trgm
  ON crm_accounts USING GIN (phone_normalized gin_trgm_ops) WHERE archived_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_crm_accounts_domain_trgm
  ON crm_accounts USING GIN (website_domain gin_trgm_ops) WHERE archived_at IS NULL;

DROP TRIGGER IF EXISTS trg_crm_accounts_updated_at ON crm_accounts;
CREATE TRIGGER trg_crm_accounts_updated_at
  BEFORE UPDATE ON crm_accounts
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 3. Immutable Call & Outreach Logs (ON DELETE RESTRICT preserves rep credit permanently)
CREATE TABLE IF NOT EXISTS crm_call_logs (
  id BIGSERIAL PRIMARY KEY,
  account_id BIGINT NOT NULL REFERENCES crm_accounts(account_id) ON DELETE RESTRICT,
  workspace TEXT NOT NULL CHECK (workspace IN ('campus', 'hmw')),
  rep_uid TEXT NOT NULL REFERENCES crm_users(uid) ON DELETE RESTRICT,
  contact_name TEXT,
  phone_dialed TEXT,
  direction TEXT NOT NULL DEFAULT 'outbound' CHECK (direction IN ('outbound', 'inbound')),
  channel TEXT NOT NULL DEFAULT 'call' CHECK (channel IN ('call', 'dm', 'email', 'meeting')),
  outcome TEXT NOT NULL,
  duration_sec INTEGER NOT NULL DEFAULT 0 CHECK (duration_sec >= 0),
  recording_url TEXT,
  notes TEXT,
  next_callback_at TIMESTAMPTZ,
  source TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('manual', 'dialer_webhook')),
  idempotency_key TEXT UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_crm_call_logs_account
  ON crm_call_logs (account_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_crm_call_logs_rep_date
  ON crm_call_logs (rep_uid, created_at DESC);

-- 4. System & Pipeline Audit Logs (ON DELETE RESTRICT preserves full history)
CREATE TABLE IF NOT EXISTS crm_activity_logs (
  id BIGSERIAL PRIMARY KEY,
  account_id BIGINT REFERENCES crm_accounts(account_id) ON DELETE RESTRICT,
  workspace TEXT CHECK (workspace IN ('campus', 'hmw')),
  actor_uid TEXT REFERENCES crm_users(uid) ON DELETE RESTRICT,
  action_type TEXT NOT NULL,
  from_stage SMALLINT,
  to_stage SMALLINT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_crm_activity_logs_account
  ON crm_activity_logs (account_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_crm_activity_logs_created
  ON crm_activity_logs (created_at DESC);

-- 5. System & Dialer Configuration
-- NOTE: When is_secret = TRUE, config_value stores an AES-256-GCM encrypted envelope
-- { "v": 1, "iv": "...", "tag": "...", "ct": "..." } encrypted via CONFIG_ENCRYPTION_KEY.
-- Never return decrypted secret values from any API endpoint.
CREATE TABLE IF NOT EXISTS crm_config (
  config_key TEXT PRIMARY KEY,
  config_value JSONB NOT NULL,
  is_secret BOOLEAN NOT NULL DEFAULT FALSE,
  updated_by_uid TEXT REFERENCES crm_users(uid) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_crm_config_updated_at ON crm_config;
CREATE TRIGGER trg_crm_config_updated_at
  BEFORE UPDATE ON crm_config
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 6. Daily Salesperson Attendance (Sign-In, Heartbeat & Sign-Out)
CREATE TABLE IF NOT EXISTS crm_attendance (
  id BIGSERIAL PRIMARY KEY,
  uid TEXT NOT NULL REFERENCES crm_users(uid) ON DELETE RESTRICT,
  email TEXT NOT NULL,
  full_name TEXT NOT NULL,
  date_ist DATE NOT NULL,
  sign_in_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  sign_out_at TIMESTAMPTZ,
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  total_shift_minutes INTEGER NOT NULL DEFAULT 0 CHECK (total_shift_minutes >= 0),
  status TEXT NOT NULL DEFAULT 'present' CHECK (status IN ('present', 'late', 'signed_out', 'absent')),
  ip_address INET,
  user_agent TEXT,
  notes TEXT,
  UNIQUE (uid, date_ist)
);

CREATE INDEX IF NOT EXISTS idx_crm_attendance_date
  ON crm_attendance (date_ist DESC, status);

-- 7. Dialer & External Webhook Logs (HMAC + Composite Idempotency)
-- idempotency_key convention: '${provider}:${external_call_id}:${event_type}'
-- so call.ringing / call.answered / call.completed for the same call never collide.
CREATE TABLE IF NOT EXISTS crm_webhook_logs (
  id BIGSERIAL PRIMARY KEY,
  provider TEXT NOT NULL,
  event_type TEXT NOT NULL,
  external_call_id TEXT,
  idempotency_key TEXT UNIQUE,
  payload JSONB NOT NULL,
  signature_valid BOOLEAN NOT NULL DEFAULT FALSE,
  replay_check_passed BOOLEAN NOT NULL DEFAULT FALSE,
  status TEXT NOT NULL DEFAULT 'received' CHECK (status IN ('received', 'processed', 'ignored_duplicate', 'failed')),
  error_message TEXT,
  received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  processed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_crm_webhook_logs_received
  ON crm_webhook_logs (received_at DESC);
CREATE INDEX IF NOT EXISTS idx_crm_webhook_logs_ext_call
  ON crm_webhook_logs (external_call_id) WHERE external_call_id IS NOT NULL;
```

> **Note on Optimistic Locking:** Application queries MUST increment `version` atomically on every account update:  
> `UPDATE crm_accounts SET ..., version = version + 1 WHERE account_id = $1 AND version = $2 AND archived_at IS NULL;`  
> If `rowCount === 0`, return `409 Conflict` (`VERSION_CONFLICT`).
