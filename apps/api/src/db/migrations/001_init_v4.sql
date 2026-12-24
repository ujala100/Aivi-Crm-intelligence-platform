-- =============================================================================
-- AIVI Revenue OS v4.0 — Greenfield PostgreSQL 16 Schema (001_init_v4.sql)
-- Owner: Adnan (Backend Core & Database Lead)
-- Matches: docs/02_AIVI_CRM_Redesign_PRD.md (v4.0.1)
-- =============================================================================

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
  dialer_agent_id TEXT UNIQUE, -- Links external dialer agent events to a real CRM user (nullable)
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
-- contacts_json item shape (validated via Zod in @aivi/shared):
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
-- Rule: Insert dialer call logs ONLY on terminal events (completed, missed, busy, failed).
--       Do NOT insert on ringing/answered so one call is never counted three times.
CREATE TABLE IF NOT EXISTS crm_call_logs (
  id BIGSERIAL PRIMARY KEY,
  account_id BIGINT NOT NULL REFERENCES crm_accounts(account_id) ON DELETE RESTRICT,
  workspace TEXT NOT NULL CHECK (workspace IN ('campus', 'hmw')),
  rep_uid TEXT NOT NULL REFERENCES crm_users(uid) ON DELETE RESTRICT,
  contact_name TEXT,
  phone_dialed TEXT,
  provider TEXT NOT NULL DEFAULT 'manual',
  external_call_id TEXT,
  direction TEXT NOT NULL DEFAULT 'outbound' CHECK (direction IN ('outbound', 'inbound')),
  channel TEXT NOT NULL DEFAULT 'call' CHECK (channel IN ('call', 'phone', 'dm', 'email', 'whatsapp', 'meeting')),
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
CREATE INDEX IF NOT EXISTS idx_crm_call_logs_workspace
  ON crm_call_logs (workspace, created_at DESC);

-- 4. System & Pipeline Audit Logs (ON DELETE RESTRICT preserves full history)
-- account_id and actor_uid are intentionally NULLABLE to support system/config/import events.
CREATE TABLE IF NOT EXISTS crm_activity_logs (
  id BIGSERIAL PRIMARY KEY,
  account_id BIGINT REFERENCES crm_accounts(account_id) ON DELETE RESTRICT,
  workspace TEXT CHECK (workspace IN ('campus', 'hmw')),
  actor_uid TEXT REFERENCES crm_users(uid) ON DELETE RESTRICT,
  action_type TEXT NOT NULL,
  from_stage SMALLINT,
  to_stage SMALLINT,
  prev_state JSONB,
  new_state JSONB,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_crm_activity_logs_account
  ON crm_activity_logs (account_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_crm_activity_logs_created
  ON crm_activity_logs (created_at DESC);

-- 5. System & Dialer Configuration
-- is_secret = TRUE rows store AES-256-GCM envelope { v, iv, tag, ct }
-- encrypted via CONFIG_ENCRYPTION_KEY with config_key bound as AAD.
CREATE TABLE IF NOT EXISTS crm_config (
  config_key TEXT PRIMARY KEY,
  config_value JSONB NOT NULL,
  is_secret BOOLEAN NOT NULL DEFAULT FALSE,
  description TEXT,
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
-- Unverified/replayed requests MUST store idempotency_key = NULL (enforced by CHECK)
-- so a spoofed request can NEVER block or poison a genuine webhook delivery.
CREATE TABLE IF NOT EXISTS crm_webhook_logs (
  id BIGSERIAL PRIMARY KEY,
  provider TEXT NOT NULL,
  event_type TEXT NOT NULL,
  external_call_id TEXT,
  idempotency_key TEXT UNIQUE,
  payload JSONB NOT NULL,
  signature_header TEXT,
  signature_valid BOOLEAN NOT NULL DEFAULT FALSE,
  replay_check_passed BOOLEAN NOT NULL DEFAULT FALSE,
  status TEXT NOT NULL DEFAULT 'received'
    CHECK (status IN ('received', 'processed', 'needs_triage', 'ignored', 'ignored_duplicate', 'failed')),
  needs_triage BOOLEAN NOT NULL DEFAULT FALSE,
  error_message TEXT,
  received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  processed_at TIMESTAMPTZ,
  CONSTRAINT chk_webhook_key_only_when_verified
    CHECK ((signature_valid AND replay_check_passed) OR idempotency_key IS NULL)
);

CREATE INDEX IF NOT EXISTS idx_crm_webhook_logs_received
  ON crm_webhook_logs (received_at DESC);
CREATE INDEX IF NOT EXISTS idx_crm_webhook_logs_ext_call
  ON crm_webhook_logs (external_call_id) WHERE external_call_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_crm_webhook_logs_triage
  ON crm_webhook_logs (needs_triage, received_at DESC) WHERE needs_triage = TRUE;

-- =============================================================================
-- Least-Privilege Production Grants (run once with DBA role after creating crm_app)
-- =============================================================================
-- REVOKE UPDATE, DELETE, TRUNCATE ON crm_call_logs, crm_activity_logs FROM crm_app;
-- REVOKE DELETE, TRUNCATE ON crm_accounts FROM crm_app;
