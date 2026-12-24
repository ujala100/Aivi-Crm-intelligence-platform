-- =============================================================================
-- AIVI Revenue OS v4.0 — Additive Migration 002 (Legacy v3.0.2 Import Support)
-- Owner: Adnan (Backend Core & Database Lead; Backup: Tamaghna)
-- Purpose: Enables idempotent imports from v3.0.2 pipeline exports and adds a
--          first-class needs_review flag for DN-02 ("5. Warm Lead") & anomalies.
-- =============================================================================

ALTER TABLE crm_accounts
  ADD COLUMN IF NOT EXISTS legacy_account_id TEXT,
  ADD COLUMN IF NOT EXISTS legacy_total_contacts SMALLINT CHECK (legacy_total_contacts IS NULL OR legacy_total_contacts >= 0),
  ADD COLUMN IF NOT EXISTS needs_review BOOLEAN NOT NULL DEFAULT FALSE;

-- Guarantees re-running a v3.0.2 export import is 100% idempotent per workspace
CREATE UNIQUE INDEX IF NOT EXISTS uq_crm_accounts_ws_legacy_id
  ON crm_accounts (workspace, legacy_account_id)
  WHERE legacy_account_id IS NOT NULL;

-- Fast triage queue for admins reviewing DN-02 Warm Leads / unclaimed active deals
CREATE INDEX IF NOT EXISTS idx_crm_accounts_needs_review
  ON crm_accounts (workspace, needs_review)
  WHERE archived_at IS NULL AND needs_review = TRUE;
