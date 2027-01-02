import type { StageCode, StageKey, Workspace } from "@aivi/shared";

/**
 * One row of `GET /accounts`, as JSON. PostgreSQL BIGINT and NUMERIC columns arrive
 * as strings, so convert `deal_value_inr` before doing maths with it.
 */
export interface AccountContact {
  name: string;
  role?: string;
  phone?: string;
  email?: string;
  linkedin_url?: string;
  is_primary?: boolean;
}

export interface Account {
  account_id: string;
  workspace: Workspace;
  name: string;
  stage: StageCode;
  stage_key: StageKey;
  assigned_rep_uid: string | null;
  claimed_at: string | null;
  last_activity_at: string;
  next_callback_at: string | null;
  primary_contact_name: string | null;
  primary_contact_role: string | null;
  primary_email: string | null;
  primary_phone: string | null;
  contacts_json?: AccountContact[] | null;
  phone_normalized: string | null;
  linkedin_url: string | null;
  website_url: string | null;
  website_domain: string | null;
  state_region: string | null;
  city: string | null;
  pricing_slab: string | null;
  deal_value_inr: string;
  channel_partner: string;
  tech_stack: string[];
  security_score: number | null;
  missing_headers_count: number | null;
  disqualified_reason: string | null;
  reopen_after_date: string | null;
  demo_scheduled_at: string | null;
  demo_link: string | null;
  mou_sent_at: string | null;
  mou_doc_url: string | null;
  mou_signed_at: string | null;
  pilot_started_at: string | null;
  closed_won_at: string | null;
  version: number;
  created_at: string;
  updated_at: string;
}

export interface Rep {
  uid: string;
  fullName: string;
}
