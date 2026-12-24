# **Product Requirements Document (PRD): AIVI Revenue OS v4.0**

Document Status: Finalized Baseline v4.0.2 (Greenfield Build — Merged & Hardened)  
Target Domain: https\://crm.aiviintelligence.com (Staging to Production cutover)  
Products Covered: AIVI Campus OS (campus) & HackMyWebsite.io (hmw)  
Delivery Team (8 Interns): Ujala, Ayushi, Priyanshi, Adnan, Praveen, Vineet, Kiran, Tamaghna  
Governance: Collaborative finalization by the 8-intern team with prior acknowledgment and final PR approval from Founder / Leadership.

# **1\. Objective & Scope**

Build AIVI Revenue OS v4.0 in a brand-new repository from scratch as a fast, enterprise-ready, dual-product B2B Sales CRM capable of scaling to 25,000+ leads (with \< 300ms search/filter latency at 4,000+ leads per workspace):

* Greenfield Architecture: Clean PostgreSQL 16 schema, strict TypeScript/Zod contracts, soft-delete immutability, and zero legacy technical debt.  
* Optional Future CSV/Legacy Import: Support batch CSV/JSON ingestion (import\_batch\_id, legacy\_stage) if Leadership provides historical v3.0.2 exports.  
* Standardized 11-Stage Pipeline: Canonical state machine from Stage 0: Not Interested through Stage 10: Final Stage with DB-enforced stage/stage\_key consistency.  
* Explicit Salesperson Attendance: Daily Sign-In (10:30 AM IST cutoff), 5-minute heartbeat, Sign-Out, real-IP capture behind Nginx (trust proxy \= 1), and Admin Attendance Dashboard.  
* Dialer-Ready Webhook Layer: HMAC-SHA256 verified inbound call-event ingestion, encrypted secrets, composite idempotency keys, and SSE real-time updates.  
* 100% Workspace Separation: Zero cross-product copy leaks between campus and hmw.

# **2\. Fixed Technical Stack & Infrastructure Constraints**

* Frontend: React 19, TypeScript (strict), Vite, Tailwind CSS, shadcn/ui (Radix primitives), TanStack Query, Lucide Icons.  
* Auth: Firebase Authentication (Email/Password \+ Google Sign-In) — strictly for authentication; zero Firestore reads/writes.  
* Backend: Node.js \+ Express (127.0.0.1:8010, app.set('trust proxy', 1\) behind single Nginx reverse proxy), pg, jose (RS256 JWKS JWT verification), HMAC-SHA256 webhook verifier, Server-Sent Events (SSE).  
* Database: PostgreSQL 16 (aivi\_revenue\_crm) with pg\_trgm extension.  
* Hosting & Proxy: Hostinger VPS (187.127.134.92), Nginx reverse proxy (Cache-Control: no-cache, no-store, must-revalidate on index.html, X-Accel-Buffering: no on /api/crm/events).  
* Secrets at Rest: Sensitive config entries (is\_secret \= TRUE in crm\_config) encrypted with AES-256-GCM using environment key CONFIG\_ENCRYPTION\_KEY; never returned in plaintext over any API.  
* Outbound Guardrail: Zero autonomous outbound email or WhatsApp dispatch.  
* Testing: Vitest (unit/API/concurrency) \+ Playwright (E2E smoke, stage gating, attendance, and SSE tests).

# **3\. Standardized 11-Stage Pipeline**

Both workspaces (campus and hmw) share the same 11-stage canonical state machine with workspace-specific labels and exit criteria:

| Stage Code | Stage Key | Campus OS Label | HackMyWebsite.io Label | Description / Exit Criteria |
| :---- | :---- | :---- | :---- | :---- |
| 0 | not\_interested | 0\. Not Interested | 0\. Not Interested | Parked / opted out / disqualified (disqualified\_reason required; optional reopen\_after\_date). Excluded from active funnel & win-rate denominators. |
| 1 | start | 1\. Start | 1\. Start | Uncontacted Open Pool lead. |
| 2 | follow\_up | 2\. Follow-up | 2\. Follow-up | Initial outreach attempted / connected; callback alarm set. |
| 3 | email\_sent | 3\. Email Sent | 3\. Email Sent | Pitch deck / passive scan score / teaser email or DM dispatched. |
| 4 | scheduling\_demo | 4\. Scheduling Demo | 4\. Scheduling Demo | Prospect agreed to demo/walkthrough; coordinating calendar slot. |
| 5 | scheduled\_demo | 5\. Scheduled Demo | 5\. Scheduled Demo | Calendar invite & Meet link confirmed (demo\_scheduled\_at \+ optional demo\_link). |
| 6 | mou\_sent | 6\. MOU Sent | 6\. Proposal / MOU Sent | Commercial proposal / pilot MOU sent (mou\_sent\_at \+ optional mou\_doc\_url). |
| 7 | follow\_up\_mou\_sent | 7\. Follow-up MOU Sent | 7\. Follow-up Proposal | Active negotiation / legal or pricing follow-up post-send. |
| 8 | mou\_signed | 8\. MOU Signed | 8\. Agreement Signed | Signed agreement verified (mou\_signed\_at set). |
| 9 | free\_pilot\_session | 9\. Free Pilot Session | 9\. Free Pilot / Trial | Live 30-day structured pilot (Campus) or DNS-verified trial (HMW) (pilot\_started\_at set). |
| 10 | final\_stage | 10\. Final Stage (Won) | 10\. Final Stage (Won) | Fully closed, converted, paid subscriber / active institutional partner (closed\_won\_at set). |

## **Optional Future Legacy Stage Mapping (v3.0.2 CSV Import Only)**

If Leadership supplies a v3.0.2 export for optional import, legacy\_stage preserves the original label and maps as follows:

* Not Interested \-\> 0\. Not Interested  
* Start \-\> 1\. Start  
* Follow-up Call / 2\. Passive Scan Run \-\> 2\. Follow-up  
* Email Sent / 3\. Score DM / Email \-\> 3\. Email Sent  
* Scheduled Demo \-\> 5\. Scheduled Demo  
* Warm Lead \-\> Routed to 'needs\_review' staging flag (or 4\. Scheduling Demo if Leadership approves \[DN-02\])  
* MOU Signing / 6\. Pro Proposal \-\> 6\. MOU Sent  
* Closed / Pilot Live / 7\. Closed Won \-\> 10\. Final Stage

# **4\. Product Workspaces & Pricing Slabs**

## **Workspace 1: campus — AIVI Campus OS**

* Starter: INR 99,999 (Up to 1,000 students)  
* Growth: INR 1,79,999 (1,001-2,000 students)  
* Pro Flagship: INR 2,49,999 (2,001-3,000 students) (Default)  
* University Enterprise: INR 4,50,000 (3,000+ students)

## **Workspace 2: hmw — HackMyWebsite.io**

* Builder Pro Annual: INR 18,000 (Default)  
* Agency White-Label Pro: INR 59,988 (10 Targets \+ Custom PDF)  
* Enterprise DevSecOps: INR 1,50,000

# **5\. Core Feature Modules**

## **5.1 Daily Attendance Module (Sign-In & Sign-Out)**

* Mandatory Sign-In Prompt: Upon login, reps without a record for today\_ist must click Sign In for Today (records sign\_in\_at, real client IP via Express trust proxy \= 1, user agent, IST date).  
* Cutoff Rule: sign\_in\_at \<= 10:30:00 IST \-\> present; sign\_in\_at \> 10:30:00 IST \-\> late.  
* 5-Minute Heartbeat: Updates last\_seen\_at while the CRM tab is active.  
* Explicit Sign-Out: Records sign\_out\_at, computes total\_shift\_minutes, sets status \= 'signed\_out', and displays a shift summary (Calls Logged Today, Connected Calls, Session Duration).  
* Absent Reconciliation: Active reps (is\_active \= TRUE) with no crm\_attendance row for date\_ist are dynamically computed as absent in /api/crm/attendance (no fake sign\_in\_at rows inserted).  
* Admin Attendance Dashboard: Live KPI counts (Present, Late, Absent, Signed Out), rep table with call counts, date-range filters, and CSV export.

## **5.2 Dialer Integration & Webhook Layer**

* Admin Webhook Config: Receiver URL display, HMAC-SHA256 secret rotation (encrypted via AES-256-GCM in crm\_config; masked on GET), and delivery log viewer (crm\_webhook\_logs).  
* Inbound Dialer Webhook (POST /api/crm/webhooks/dialer): Verifies HMAC-SHA256 \+ timestamp replay window (+/- 300s), enforces idempotency using composite key \${provider}:\${external\_call\_id}:\${event\_type} (so call.ringing, call.answered, and call.completed for the same call never collide), matches phone\_normalized on active (archived\_at IS NULL) crm\_accounts, inserts into crm\_call\_logs (duration\_sec, recording\_url), and pushes an SSE event.  
* Phone Collision Fallback: If phone\_normalized matches 0 or \>1 active accounts, still persist crm\_webhook\_logs and flag needs\_triage \= true in metadata instead of dropping the webhook.  
* Click-to-Call Stub: Dial button routes to the dialer adapter when configured, or falls back cleanly to tel:.

## **5.3 Sales Pipeline, Lead Workspace & Modals**

* Virtualized Kanban & Table: Smooth rendering and \< 300ms search/filter on 4,000+ leads using PostgreSQL pg\_trgm indexes plus a dedicated /api/crm/accounts/stage-counts endpoint for accurate column badges under pagination.  
* Concurrency & Locking: Atomic Stage 1 claim via SELECT ... FOR UPDATE (409 Conflict if already claimed), optimistic locking (version) on lead updates, and soft delete (archived\_at) to protect immutable call/audit logs.  
* Bulk Operations: Admin bulk assign (/api/crm/accounts/bulk-assign) and stalled-lead reclaim (\> 7 days inactive, /api/crm/accounts/reclaim).  
* 100% Workspace-Isolated Copy: Separate apps/web/src/config/workspaces.ts (or src/config/workspaces.ts if non-monorepo) definitions for campus and hmw (no Campus OS placeholders or hardcoded states in HMW).

## **5.4 Analytics, Revenue Dashboard, Call Tracker & CSV Export**

* Clean Funnel Math: Stage 0: Not Interested and archived accounts (archived\_at IS NOT NULL) are strictly excluded from Open Pipeline Revenue, Conversion Velocity, and Win Rate.  
  * Pool-to-Win Conversion: COUNT(stage \= 10\) / NULLIF(COUNT(stage BETWEEN 1 AND 10), 0\) x 100  
  * Qualified Win Rate: COUNT(stage \= 10\) / NULLIF(COUNT(stage BETWEEN 4 AND 10), 0\) x 100  
* Zero-Safe Ratios & RBAC Scoping: API returns 0 (or null rendered as —) when denominators are 0; every KPI query strictly filters archived\_at IS NULL, workspace \= \$1, and associate ownership.  
* Zero-Flash UX: Skeleton placeholders during workspace switches instead of flashing 0\.  
* Daily Rep Call Tracker: Tracks progress against 45 calls/day with IST date filters.  
* Workspace-Scoped CSV Export (GET /api/crm/accounts/export?workspace=campus\|hmw\&mode=A\|B):  
  * Mode A (campus): Institutional fields, contact details, state/region, pricing slab, deal value, stage, rep, callbacks.  
  * Mode B (hmw): Domain, tech stack, security\_score, missing\_headers\_count, pricing slab, deal value, stage, rep, callbacks.

# **6\. Full PostgreSQL 16 DDL (aivi\_revenue\_crm)**

```
-- PostgreSQL 16 Target Database: aivi_revenue_crm (v4.0.1 Schema)
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- Trigger function for automatic updated_at maintenance
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 1. crm_users table
CREATE TABLE IF NOT EXISTS crm_users (
    uid VARCHAR(128) PRIMARY KEY,
    email VARCHAR(255) NOT NULL UNIQUE,
    full_name VARCHAR(255) NOT NULL,
    role VARCHAR(32) NOT NULL CHECK (role IN ('super_admin', 'admin', 'associate')),
    assigned_products TEXT[] NOT NULL DEFAULT ARRAY['campus', 'hmw']::TEXT[],
    territories TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    daily_call_target INTEGER NOT NULL DEFAULT 45,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_crm_users_updated_at
BEFORE UPDATE ON crm_users
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 2. crm_accounts table
CREATE TABLE IF NOT EXISTS crm_accounts (
    account_id BIGSERIAL PRIMARY KEY,
    workspace VARCHAR(32) NOT NULL CHECK (workspace IN ('campus', 'hmw')),
    stage SMALLINT NOT NULL CHECK (stage >= 0 AND stage <= 10),
    stage_key VARCHAR(64) NOT NULL,
    legacy_stage VARCHAR(128),
    import_batch_id UUID,
    assigned_rep_uid VARCHAR(128) REFERENCES crm_users(uid) ON DELETE SET NULL,
    claimed_at TIMESTAMPTZ,
    last_activity_at TIMESTAMPTZ,
    next_callback_at TIMESTAMPTZ,
    
    -- Identity & Contact Fields
    name VARCHAR(255) NOT NULL,
    primary_contact_name VARCHAR(255),
    primary_contact_role VARCHAR(128),
    primary_email VARCHAR(255),
    primary_phone VARCHAR(64),
    phone_normalized VARCHAR(32),
    linkedin_url TEXT,
    website_url TEXT,
    website_domain VARCHAR(255),
    state_region VARCHAR(128),
    city VARCHAR(128),
    
    -- Commercial Sizing
    pricing_slab VARCHAR(64) NOT NULL,
    deal_value_inr NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    channel_partner VARCHAR(255),
    
    -- Workspace-Specific Technical Meta
    tech_stack TEXT[] DEFAULT ARRAY[]::TEXT[],
    security_score INTEGER CHECK (security_score >= 0 AND security_score <= 100),
    missing_headers_count INTEGER DEFAULT 0,
    contacts_json JSONB NOT NULL DEFAULT '[]'::JSONB,
    
    -- Stage 0 Disqualification
    disqualified_reason TEXT,
    reopen_after_date DATE,
    
    -- Progression Timestamps & Artifacts
    demo_scheduled_at TIMESTAMPTZ,
    demo_link TEXT,
    mou_sent_at TIMESTAMPTZ,
    mou_doc_url TEXT,
    mou_signed_at TIMESTAMPTZ,
    pilot_started_at TIMESTAMPTZ,
    closed_won_at TIMESTAMPTZ,
    
    -- Concurrency & Audit Soft Delete
    version INTEGER NOT NULL DEFAULT 1,
    archived_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    -- Consistency Constraints
    CONSTRAINT chk_stage_key_match CHECK (
        (stage = 0 AND stage_key = 'not_interested') OR
        (stage = 1 AND stage_key = 'start') OR
        (stage = 2 AND stage_key = 'follow_up') OR
        (stage = 3 AND stage_key = 'email_sent') OR
        (stage = 4 AND stage_key = 'scheduling_demo') OR
        (stage = 5 AND stage_key = 'scheduled_demo') OR
        (stage = 6 AND stage_key = 'mou_sent') OR
        (stage = 7 AND stage_key = 'follow_up_mou_sent') OR
        (stage = 8 AND stage_key = 'mou_signed') OR
        (stage = 9 AND stage_key = 'free_pilot_session') OR
        (stage = 10 AND stage_key = 'final_stage')
    ),
    CONSTRAINT chk_stage0_reason CHECK (
        stage != 0 OR (stage = 0 AND disqualified_reason IS NOT NULL AND length(trim(disqualified_reason)) > 0)
    )
);

CREATE TRIGGER trg_crm_accounts_updated_at
BEFORE UPDATE ON crm_accounts
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- crm_accounts Indexes
CREATE INDEX IF NOT EXISTS idx_crm_accounts_active_workspace_stage 
ON crm_accounts(workspace, stage) WHERE archived_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_crm_accounts_rep_activity 
ON crm_accounts(assigned_rep_uid, last_activity_at) WHERE archived_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_crm_accounts_callbacks 
ON crm_accounts(next_callback_at) WHERE archived_at IS NULL AND next_callback_at IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_crm_accounts_rotting 
ON crm_accounts(workspace, stage, last_activity_at) WHERE archived_at IS NULL;

-- crm_accounts pg_trgm GIN Indexes for Sub-300ms Filtering
CREATE INDEX IF NOT EXISTS idx_crm_accounts_name_trgm 
ON crm_accounts USING gin (name gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_crm_accounts_primary_email_trgm 
ON crm_accounts USING gin (primary_email gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_crm_accounts_phone_normalized_trgm 
ON crm_accounts USING gin (phone_normalized gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_crm_accounts_domain_trgm 
ON crm_accounts USING gin (website_domain gin_trgm_ops);

-- 3. crm_call_logs table (Immutable)
CREATE TABLE IF NOT EXISTS crm_call_logs (
    call_id BIGSERIAL PRIMARY KEY,
    account_id BIGINT NOT NULL REFERENCES crm_accounts(account_id) ON DELETE RESTRICT,
    rep_uid VARCHAR(128) NOT NULL REFERENCES crm_users(uid) ON DELETE RESTRICT,
    workspace VARCHAR(32) NOT NULL CHECK (workspace IN ('campus', 'hmw')),
    contact_name VARCHAR(255),
    phone_dialed VARCHAR(64),
    provider VARCHAR(64) NOT NULL DEFAULT 'manual_or_adapter',
    external_call_id VARCHAR(128),
    idempotency_key VARCHAR(255) NOT NULL UNIQUE,
    direction VARCHAR(16) NOT NULL CHECK (direction IN ('inbound', 'outbound')),
    channel VARCHAR(32) NOT NULL DEFAULT 'phone' CHECK (channel IN ('phone', 'whatsapp', 'meet')),
    outcome VARCHAR(64) NOT NULL,
    duration_sec INTEGER NOT NULL DEFAULT 0,
    recording_url TEXT,
    notes TEXT,
    source VARCHAR(64) NOT NULL DEFAULT 'manual',
    logged_at_ist TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_call_logs_account ON crm_call_logs(account_id);
CREATE INDEX IF NOT EXISTS idx_call_logs_rep_date ON crm_call_logs(rep_uid, logged_at_ist);
CREATE INDEX IF NOT EXISTS idx_call_logs_workspace ON crm_call_logs(workspace);

-- 4. crm_activity_logs table (Immutable)
CREATE TABLE IF NOT EXISTS crm_activity_logs (
    activity_id BIGSERIAL PRIMARY KEY,
    account_id BIGINT NOT NULL REFERENCES crm_accounts(account_id) ON DELETE RESTRICT,
    actor_uid VARCHAR(128) NOT NULL REFERENCES crm_users(uid) ON DELETE RESTRICT,
    workspace VARCHAR(32) NOT NULL CHECK (workspace IN ('campus', 'hmw')),
    action_type VARCHAR(64) NOT NULL,
    from_stage SMALLINT,
    to_stage SMALLINT,
    prev_state JSONB,
    new_state JSONB,
    metadata JSONB DEFAULT '{}'::JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_activity_logs_account ON crm_activity_logs(account_id);
CREATE INDEX IF NOT EXISTS idx_activity_logs_created ON crm_activity_logs(created_at);
CREATE INDEX IF NOT EXISTS idx_activity_logs_workspace ON crm_activity_logs(workspace);

-- 5. crm_config table (AES-256-GCM Encrypted values when is_secret = TRUE)
CREATE TABLE IF NOT EXISTS crm_config (
    config_key VARCHAR(128) PRIMARY KEY,
    config_value JSONB NOT NULL,
    is_secret BOOLEAN NOT NULL DEFAULT FALSE,
    description TEXT,
    updated_by_uid VARCHAR(128) REFERENCES crm_users(uid) ON DELETE SET NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_crm_config_updated_at
BEFORE UPDATE ON crm_config
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 6. crm_attendance table
CREATE TABLE IF NOT EXISTS crm_attendance (
    attendance_id BIGSERIAL PRIMARY KEY,
    uid VARCHAR(128) NOT NULL REFERENCES crm_users(uid) ON DELETE RESTRICT,
    email VARCHAR(255) NOT NULL,
    full_name VARCHAR(255) NOT NULL,
    date_ist DATE NOT NULL,
    sign_in_at TIMESTAMPTZ,
    sign_out_at TIMESTAMPTZ,
    last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    total_shift_minutes INTEGER DEFAULT 0,
    status VARCHAR(32) NOT NULL CHECK (status IN ('present', 'late', 'signed_out', 'absent')),
    ip_address INET,
    user_agent TEXT,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_crm_attendance_user_date UNIQUE (uid, date_ist)
);

CREATE TRIGGER trg_crm_attendance_updated_at
BEFORE UPDATE ON crm_attendance
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE INDEX IF NOT EXISTS idx_attendance_date ON crm_attendance(date_ist);
CREATE INDEX IF NOT EXISTS idx_attendance_uid_date ON crm_attendance(uid, date_ist);

-- 7. crm_webhook_logs table
CREATE TABLE IF NOT EXISTS crm_webhook_logs (
    log_id BIGSERIAL PRIMARY KEY,
    provider VARCHAR(64) NOT NULL,
    event_type VARCHAR(64) NOT NULL,
    idempotency_key VARCHAR(255) NOT NULL UNIQUE,
    external_call_id VARCHAR(128),
    payload JSONB NOT NULL,
    signature_header TEXT,
    signature_valid BOOLEAN NOT NULL,
    replay_check_passed BOOLEAN NOT NULL,
    status VARCHAR(32) NOT NULL CHECK (status IN ('processed', 'failed', 'needs_triage', 'ignored', 'ignored_duplicate')),
    error_message TEXT,
    needs_triage BOOLEAN NOT NULL DEFAULT FALSE,
    received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    processed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_webhook_logs_received ON crm_webhook_logs(received_at);
CREATE INDEX IF NOT EXISTS idx_webhook_logs_triage ON crm_webhook_logs(needs_triage) WHERE needs_triage = TRUE;
```

**Note on Optimistic Locking:** Application queries MUST increment **version** atomically on every account update: *UPDATE crm\_accounts SET ..., version \= version \+ 1 WHERE account\_id \= \$1 AND version \= \$2 AND archived\_at IS NULL;* If *rowCount \=== 0*, return **409 Conflict** (*VERSION\_CONFLICT*).

# **7\. Team Ownership (8 Interns — Finalized Baseline)**

* Vineet: Design System, App Shell & Virtualized 11-Stage Pipeline UI (apps/web/src/components/layout/*, pipeline/*)  
* Kiran: Auth (jose RS256), Security (JWT 401/403, RBAC, HMAC webhook verification, AES-256-GCM secret masking), 0ms Role View Simulator, and Team Roster Hygiene  
* Adnan: Backend API Core, PostgreSQL 16 Schema, FOR UPDATE / version Concurrency, Optional CSV Import & /health/integrity  
* Praveen: Daily Attendance Module (Sign-In/Sign-Out \+ 5-min Heartbeat \+ absent reconciliation) & Admin Attendance Dashboard  
* Ujala: Dialer Integration Interface, /api/crm/webhooks/dialer, HMAC Verification, Encrypted Config & Webhook Logs  
* Ayushi: End-to-End QA & Playwright Automation (workspace switch/zero-flash hygiene, Stage 1 SELECT FOR UPDATE race tests, Stage 0 gating & version 409 optimistic lock tests, IST attendance flow, analytics & Stage-0 exclusion checks, and Mode A/B CSV export validation) alongside Revenue Dashboard, Zero-Safe Funnel, 45 calls/day Call Tracker & Mode A/B CSV Export alignment  
* Priyanshi: Workspace-Isolated Modals (Add College / Add Lead, Contacts, Log Call/DM, Quick Pitch), Copy Cleanup & Playbook  
* Tamaghna: Engineering & Platform Support

# **8\. Finalized Open Decision Defaults (DN-01–DN-09)**

* DN-01 (Repo Topology): Monorepo (apps/web, apps/api, packages/shared)  
* DN-02 (Legacy Stage 5 Mapping): 'needs\_review' staging flag on optional CSV import  
* DN-03 (Legacy Data Cutover): Clean greenfield launch \+ optional CSV batch import  
* DN-04 (Role Split): Locked as reflected in Section 7 (Kiran leads Auth/Security/Role Simulator; Ayushi leads End-to-End QA, Playwright automation & Analytics/Dashboard alignment)  
* DN-05 (Dialer Provider): Adapter stub \+ HMAC webhook receiver \+ tel: fallback (vendor procurement in Phase 2\)  
* DN-06 (Stage 0 Cool-Off): 60 days default reopen\_after\_date; Associate requests, Admin approves re-open  
* DN-07 (Duplicate Policy): Normalize phone\_normalized & website\_domain; warn/block duplicates (409 in strict mode)  
* DN-08 (Retention): 12 months for crm\_activity\_logs & crm\_webhook\_logs before archival  
* DN-09 (Hosting): Hostinger VPS (187.127.134.92), Nginx/TLS \+ .env checklist locked before Phase 3 cutover

