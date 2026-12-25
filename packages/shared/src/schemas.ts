import { z } from "zod";
import { WORKSPACES } from "./workspaces.js";

export const workspaceSchema = z.enum(WORKSPACES);

export const stageCodeSchema = z
  .number()
  .int()
  .min(0)
  .max(10);

export const contactItemSchema = z.object({
  name: z.string().trim().min(1).max(160),
  role: z.string().trim().max(120).optional(),
  email: z.string().trim().email().max(254).optional(),
  phone: z.string().trim().min(7).max(24).optional(),
  linkedin_url: z.string().trim().url().max(500).optional(),
  is_primary: z.boolean().optional()
});

export const createAccountSchema = z.object({
  workspace: workspaceSchema,
  name: z.string().trim().min(2).max(255),
  primary_contact_name: z.string().trim().max(160).optional(),
  primary_contact_role: z.string().trim().max(120).optional(),
  primary_email: z.string().trim().email().max(254).optional(),
  primary_phone: z.string().trim().min(7).max(24).optional(),
  linkedin_url: z.string().trim().url().max(500).optional(),
  website_url: z.string().trim().url().max(500).optional(),
  state_region: z.string().trim().max(100).optional(),
  city: z.string().trim().max(100).optional(),
  pricing_slab: z.string().trim().max(80).optional(),
  deal_value_inr: z.number().finite().min(0).max(999_999_999).default(0),
  channel_partner: z.string().trim().max(120).default("Direct"),
  tech_stack: z.array(z.string().trim().min(1).max(60)).max(20).default([]),
  security_score: z.number().int().min(0).max(100).optional(),
  missing_headers_count: z.number().int().min(0).max(100).optional(),
  contacts_json: z.array(contactItemSchema).max(25).default([])
});

export const updateAccountSchema = z.object({
  version: z.number().int().min(1),
  name: z.string().trim().min(2).max(255).optional(),
  primary_contact_name: z.string().trim().max(160).nullable().optional(),
  primary_contact_role: z.string().trim().max(120).nullable().optional(),
  primary_email: z.string().trim().email().max(254).nullable().optional(),
  primary_phone: z.string().trim().min(7).max(24).nullable().optional(),
  linkedin_url: z.string().trim().url().max(500).nullable().optional(),
  website_url: z.string().trim().url().max(500).nullable().optional(),
  state_region: z.string().trim().max(100).nullable().optional(),
  city: z.string().trim().max(100).nullable().optional(),
  pricing_slab: z.string().trim().max(80).nullable().optional(),
  deal_value_inr: z.number().finite().min(0).max(999_999_999).optional(),
  channel_partner: z.string().trim().max(120).optional(),
  tech_stack: z.array(z.string().trim().min(1).max(60)).max(20).optional(),
  security_score: z.number().int().min(0).max(100).nullable().optional(),
  missing_headers_count: z.number().int().min(0).max(100).nullable().optional(),
  next_callback_at: z.string().datetime({ offset: true }).nullable().optional(),
  demo_scheduled_at: z.string().datetime({ offset: true }).nullable().optional(),
  demo_link: z.string().trim().url().max(500).nullable().optional(),
  mou_doc_url: z.string().trim().url().max(500).nullable().optional(),
  contacts_json: z.array(contactItemSchema).max(25).optional()
});

export const transitionStageSchema = z
  .object({
    version: z.number().int().min(1),
    to_stage: stageCodeSchema,
    disqualified_reason: z.string().trim().min(1).max(300).optional(),
    reopen_after_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    demo_scheduled_at: z.string().datetime({ offset: true }).optional(),
    demo_link: z.string().trim().url().max(500).optional(),
    mou_doc_url: z.string().trim().url().max(500).optional(),
    note: z.string().trim().max(1000).optional()
  })
  .superRefine((val, ctx) => {
    if (val.to_stage === 0 && !val.disqualified_reason) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["disqualified_reason"],
        message: "disqualified_reason is required when moving to Stage 0 (Not Interested)."
      });
    }
  });

export const createCallLogSchema = z.object({
  contact_name: z.string().trim().max(160).optional(),
  phone_dialed: z.string().trim().max(24).optional(),
  direction: z.enum(["outbound", "inbound"]).default("outbound"),
  channel: z.enum(["call", "phone", "dm", "email", "whatsapp", "meeting"]).default("call"),
  outcome: z.string().trim().min(1).max(120),
  duration_sec: z.number().int().min(0).max(86_400).default(0),
  recording_url: z.string().trim().url().max(500).optional(),
  notes: z.string().trim().max(4000).optional(),
  next_callback_at: z.string().datetime({ offset: true }).optional()
});

export const dialerWebhookPayloadSchema = z.object({
  provider: z.string().trim().min(1).max(60),
  event_type: z.string().trim().min(1).max(80),
  external_call_id: z.string().trim().min(1).max(160),
  rep_uid: z.string().trim().min(1).max(160).optional(),
  from_phone: z.string().trim().max(24).optional(),
  to_phone: z.string().trim().min(7).max(24),
  direction: z.enum(["outbound", "inbound"]).default("outbound"),
  status: z.string().trim().min(1).max(60),
  duration_sec: z.number().int().min(0).max(86_400).default(0),
  recording_url: z.string().trim().url().max(500).optional(),
  timestamp: z.string().datetime({ offset: true })
});

export const accountsQuerySchema = z.object({
  workspace: workspaceSchema,
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(200).default(50),
  stage: z.string().optional(),
  q: z.string().trim().max(120).optional(),
  assigned_rep_uid: z.string().trim().max(160).optional(),
  rotting: z.enum(["true", "false"]).optional(),
  callback_due: z.enum(["overdue", "today", "upcoming"]).optional(),
  sort: z
    .enum(["last_activity_desc", "created_desc", "deal_value_desc", "next_callback_asc"])
    .default("last_activity_desc")
});

export const accountIdParamSchema = z.coerce.number().int().positive();

export const bulkAssignSchema = z.object({
  account_ids: z.array(z.number().int().positive()).min(1).max(500),
  assigned_rep_uid: z.string().trim().min(1).max(160)
});

export const reclaimStalledSchema = z.object({
  workspace: workspaceSchema,
  /** Safe default per DN-10: reclaim only early outreach stages 2-4, never signed MOUs/pilots. */
  stages: z.array(z.number().int().min(2).max(9)).min(1).default([2, 3, 4]),
  stale_days: z.number().int().min(1).max(365).default(7),
  skip_future_callbacks: z.boolean().default(true)
});

export const importAccountRowSchema = createAccountSchema.omit({ workspace: true }).extend({
  legacy_stage: z.string().trim().max(120).optional(),
  stage: stageCodeSchema.optional()
});

export const importAccountsSchema = z.object({
  workspace: workspaceSchema,
  rows: z.array(importAccountRowSchema).min(1).max(2000)
});
