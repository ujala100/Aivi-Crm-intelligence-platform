import crypto from "node:crypto";
import {
  PRICING_SLABS,
  mapLegacyStage,
  type StageCode,
  type StageKey,
  type Workspace
} from "@aivi/shared";
import { normalizePhone } from "../../utils/normalize.js";

/**
 * Exact header shape observed in the real v3.0.2 Excel exports
 * (aivi-campus-pipeline.xlsx and aivi-hmw-pipeline.xlsx).
 */
export interface V3ExportRow {
  Account_ID?: string | null;
  Name?: string | null;
  City?: string | null;
  State?: string | null;
  Partner?: string | null;
  Stage?: string | null;
  Claimed_By_Rep?: string | null;
  Slab?: string | null;
  Contract_Value_INR?: string | number | null;
  Primary_Contact_Name?: string | null;
  Primary_Contact_Role?: string | null;
  Primary_Contact_Phone?: string | null;
  Primary_Contact_Email?: string | null;
  Total_Contacts?: string | number | null;
  Latest_Call_Note?: string | null;
  Active_Alarm?: string | null;
  Last_Updated?: string | null;
}

export interface TransformedV3Account {
  workspace: Workspace;
  legacyAccountId: string | null;
  hadExplicitLegacyId: boolean;
  name: string;
  stage: StageCode;
  stageKey: StageKey;
  legacyStage: string | null;
  assignedRepUid: string | null;
  claimedRepLabel: string | null;
  lastActivityAt: string | null;
  nextCallbackAt: string | null;
  primaryContactName: string | null;
  primaryContactRole: string | null;
  primaryEmail: string | null;
  primaryPhone: string | null;
  phoneNormalized: string | null;
  stateRegion: string | null;
  city: string | null;
  pricingSlab: string;
  dealValueInr: number;
  channelPartner: string;
  disqualifiedReason: string | null;
  legacyTotalContacts: number | null;
  latestCallNote: string | null;
  needsReview: boolean;
  warnings: string[];
}

const SIMPLE_EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const INDIAN_DATETIME_RE =
  /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:,?\s+(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\s*(am|pm))?)?$/i;
const ISO_DATE_PREFIX_RE = /^(\d{4})-(\d{2})-(\d{2})(?:$|[T\s])/;

function cleanText(raw: string | number | null | undefined): string | null {
  if (raw === null || raw === undefined) return null;
  const s = String(raw).trim();
  return s.length > 0 ? s : null;
}

/**
 * Verifies a calendar date actually exists (rejects 31/02/2026, 29/02/2025, 31/04/2026, etc.).
 */
export function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) {
    return false;
  }
  if (year < 1900 || year > 2200 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

/**
 * Parses Indian/Western formatted INR numbers, e.g. "1,50,000", "₹ 2,49,999.50", "INR 18000".
 * Returns null if the cell is non-empty but invalid or negative.
 */
export function parseInrAmount(raw: string | number | null | undefined): number | null {
  if (raw === null || raw === undefined) return 0;
  if (typeof raw === "number") {
    return Number.isFinite(raw) && raw >= 0 ? raw : null;
  }
  const cleaned = raw.trim();
  if (cleaned === "") return 0;
  // Strip currency markers, whitespace, and thousands separators (Indian or Western)
  const stripped = cleaned
    .replace(/^(?:₹|inr|rs\.?)\s*/i, "")
    .replace(/[,\s]/g, "");
  if (!/^\d+(?:\.\d+)?$/.test(stripped)) return null;
  const numeric = Number(stripped);
  return Number.isFinite(numeric) && numeric >= 0 ? numeric : null;
}

/**
 * Parses Indian locale timestamps (DD/MM/YYYY with optional 12h/24h time) as +05:30 IST,
 * e.g. "24/12/2026, 11:00:00 am" -> "2026-12-24T11:00:00+05:30",
 *      "05/06/2026, 14:30"       -> "2026-06-05T14:30:00+05:30",
 *      "05/06/2026"              -> "2026-06-05T00:00:00+05:30".
 * Validates real calendar dates (rejects 31/02/2026, 2026-02-29, etc.).
 * Returns null if empty or invalid.
 */
export function parseIndianAlarmIst(raw: string | null | undefined): string | null {
  const s = cleanText(raw);
  if (!s) return null;

  const match = INDIAN_DATETIME_RE.exec(s);
  if (match) {
    const day = Number(match[1]);
    const month = Number(match[2]);
    const year = Number(match[3]);
    let hour = match[4] !== undefined ? Number(match[4]) : 0;
    const minute = match[5] !== undefined ? Number(match[5]) : 0;
    const second = match[6] !== undefined ? Number(match[6]) : 0;
    const period = match[7]?.toLowerCase();

    if (period) {
      if (hour < 1 || hour > 12) return null;
      if (period === "pm" && hour < 12) hour += 12;
      if (period === "am" && hour === 12) hour = 0;
    }

    if (
      !isValidCalendarDate(year, month, day) ||
      hour < 0 || hour > 23 ||
      minute < 0 || minute > 59 ||
      second < 0 || second > 59
    ) {
      return null;
    }

    const pad = (n: number) => String(n).padStart(2, "0");
    return `${year}-${pad(month)}-${pad(day)}T${pad(hour)}:${pad(minute)}:${pad(second)}+05:30`;
  }

  // ISO fallback with explicit calendar-date check so "2026-02-31" cannot roll over
  const isoMatch = ISO_DATE_PREFIX_RE.exec(s);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    if (!isValidCalendarDate(year, month, day)) return null;
    const parsed = new Date(s);
    return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
  }

  return null;
}

/**
 * Computes a deterministic synthetic legacy_account_id when Account_ID is absent,
 * guaranteeing re-runs remain idempotent via uq_crm_accounts_ws_legacy_id.
 */
export function buildSyntheticLegacyId(input: {
  workspace: Workspace;
  name: string;
  phoneNormalized: string | null;
  primaryEmail: string | null;
  city: string | null;
  stateRegion: string | null;
  primaryContactName: string | null;
  legacyStage: string | null;
  dealValueInr: number;
}): string {
  const fingerprint = [
    input.workspace,
    input.name.trim().toLowerCase(),
    input.phoneNormalized ?? "",
    input.primaryEmail ?? "",
    (input.city ?? "").trim().toLowerCase(),
    (input.stateRegion ?? "").trim().toLowerCase(),
    (input.primaryContactName ?? "").trim().toLowerCase(),
    (input.legacyStage ?? "").trim().toLowerCase(),
    String(input.dealValueInr)
  ].join("|");
  const digest = crypto.createHash("sha256").update(fingerprint, "utf8").digest("hex").slice(0, 20);
  return `syn_${digest}`;
}

/**
 * Maps human-readable v3.0.2 pricing slab labels to canonical v4.0 keys.
 */
export function mapPricingSlabKey(workspace: Workspace, rawSlab: string | null | undefined): string {
  const cleaned = (cleanText(rawSlab) ?? "").toLowerCase();
  const slabs = PRICING_SLABS[workspace];
  const exact = slabs.find(
    (s) => s.key === cleaned || s.label.toLowerCase() === cleaned
  );
  if (exact) return exact.key;
  return slabs.find((s) => s.isDefault)?.key ?? slabs[0]?.key ?? "custom";
}

/**
 * Pure, side-effect-free transformer handling every real data defect observed in
 * the v3.0.2 Campus OS & HMW exports:
 * 1. Multi-phone normalization (takes FIRST valid 10-digit number)
 * 2. Strips hardcoded "Uttar Pradesh" on HMW rows
 * 3. Guarantees non-empty disqualified_reason for Stage 0 (chk_stage0_reason)
 * 4. Quarantines malformed emails into warnings instead of aborting the import
 * 5. Parses DD/MM/YYYY hh:mm:ss am/pm Indian Active_Alarm timestamps as +05:30 IST
 * 6. Flags "5. Warm Lead" (DN-02) and unclaimed active leads (stages 2-9) as needsReview
 */
export function transformV3Row(
  workspace: Workspace,
  row: V3ExportRow,
  repUidByName: Readonly<Record<string, string>> = {}
): TransformedV3Account {
  const warnings: string[] = [];
  const name = cleanText(row.Name) ?? "Unnamed Account";
  const explicitLegacyAccountId = cleanText(row.Account_ID);
  const legacyStage = cleanText(row.Stage);
  const mappedStage = mapLegacyStage(legacyStage);
  let needsReview = mappedStage.needsReview;

  // Strip hardcoded "Uttar Pradesh" observed on all 347/347 HMW export rows
  const rawState = cleanText(row.State);
  let stateRegion: string | null = rawState;
  if (workspace === "hmw" && rawState?.toLowerCase() === "uttar pradesh") {
    stateRegion = null;
    warnings.push("hmw_hardcoded_state_stripped");
  }

  // Rep mapping (Open Pool / blank -> NULL)
  const rawRep = cleanText(row.Claimed_By_Rep);
  let assignedRepUid: string | null = null;
  if (rawRep && rawRep.toLowerCase() !== "open pool") {
    const key = rawRep.toLowerCase();
    const matched = repUidByName[key] ?? repUidByName[rawRep];
    if (matched) {
      assignedRepUid = matched;
    } else {
      warnings.push("unmapped_rep_name");
      needsReview = true;
    }
  } else if (mappedStage.stage >= 2 && mappedStage.stage <= 9) {
    // Active deal sitting in Open Pool (3 observed in Campus OS export)
    warnings.push("unclaimed_active_stage");
    needsReview = true;
  }

  // Phone (multi-phone safe)
  const primaryPhone = cleanText(row.Primary_Contact_Phone);
  const phoneNormalized = normalizePhone(primaryPhone);
  if (primaryPhone && !phoneNormalized) {
    warnings.push("unparseable_phone");
  }

  // Email (quarantine malformed addresses instead of aborting batch)
  const rawEmail = cleanText(row.Primary_Contact_Email);
  let primaryEmail: string | null = null;
  if (rawEmail) {
    if (SIMPLE_EMAIL_RE.test(rawEmail)) {
      primaryEmail = rawEmail.toLowerCase();
    } else {
      warnings.push("invalid_email_quarantined");
      needsReview = true;
    }
  }

  // Active_Alarm (Indian IST format)
  const rawAlarm = cleanText(row.Active_Alarm);
  const nextCallbackAt = parseIndianAlarmIst(rawAlarm);
  if (rawAlarm && !nextCallbackAt) {
    warnings.push("invalid_alarm_timestamp");
  }

  // Last_Updated (DD/MM/YYYY IST safe + real calendar-date validation)
  const rawUpdated = cleanText(row.Last_Updated);
  const lastActivityAt = parseIndianAlarmIst(rawUpdated);
  if (rawUpdated && !lastActivityAt) {
    warnings.push("invalid_last_updated_timestamp");
  }

  // Contract value (supports Indian/Western commas like "1,50,000" and ₹/INR prefix)
  const parsedVal = parseInrAmount(row.Contract_Value_INR);
  const dealValueInr = parsedVal ?? 0;
  if (parsedVal === null) {
    warnings.push("invalid_deal_value");
  }

  // Call note & Stage 0 required reason (chk_stage0_reason)
  const latestCallNote = cleanText(row.Latest_Call_Note);
  let disqualifiedReason: string | null = null;
  if (mappedStage.stage === 0) {
    disqualifiedReason =
      latestCallNote?.slice(0, 300) ?? "Legacy v3.0.2 import (Not Interested)";
  }

  // Total_Contacts metadata
  const rawTotalContacts = row.Total_Contacts;
  let legacyTotalContacts: number | null = null;
  if (rawTotalContacts !== null && rawTotalContacts !== undefined && String(rawTotalContacts).trim() !== "") {
    const parsedCount = Number(rawTotalContacts);
    if (Number.isInteger(parsedCount) && parsedCount >= 0) {
      legacyTotalContacts = parsedCount;
    }
  }

  const primaryContactName = cleanText(row.Primary_Contact_Name);
  const city = cleanText(row.City);
  const hadExplicitLegacyId = explicitLegacyAccountId !== null;
  const legacyAccountId =
    explicitLegacyAccountId ??
    buildSyntheticLegacyId({
      workspace,
      name,
      phoneNormalized,
      primaryEmail,
      city,
      stateRegion,
      primaryContactName,
      legacyStage,
      dealValueInr
    });
  if (!hadExplicitLegacyId) {
    warnings.push("synthetic_legacy_id_generated");
  }

  return {
    workspace,
    legacyAccountId,
    hadExplicitLegacyId,
    name,
    stage: mappedStage.stage,
    stageKey: mappedStage.key,
    legacyStage,
    assignedRepUid,
    claimedRepLabel: rawRep,
    lastActivityAt,
    nextCallbackAt,
    primaryContactName,
    primaryContactRole: cleanText(row.Primary_Contact_Role),
    primaryEmail,
    primaryPhone,
    phoneNormalized,
    stateRegion,
    city,
    pricingSlab: mapPricingSlabKey(workspace, row.Slab),
    dealValueInr,
    channelPartner: cleanText(row.Partner) ?? "Direct",
    disqualifiedReason,
    legacyTotalContacts,
    latestCallNote,
    needsReview,
    warnings
  };
}

export interface V3ImportSummary {
  totalRows: number;
  byStage: Record<number, number>;
  needsReviewCount: number;
  warningCounts: Record<string, number>;
  duplicatePhoneCount: number;
  withCallNotes: number;
  withCallbackAlarms: number;
}

/** Aggregate PII-free dry-run reconciliation summary for leadership review. */
export function summarizeV3Import(rows: readonly TransformedV3Account[]): V3ImportSummary {
  const byStage: Record<number, number> = {};
  const warningCounts: Record<string, number> = {};
  const phoneSeen = new Set<string>();
  const dupPhones = new Set<string>();
  let needsReviewCount = 0;
  let withCallNotes = 0;
  let withCallbackAlarms = 0;

  for (const r of rows) {
    byStage[r.stage] = (byStage[r.stage] ?? 0) + 1;
    if (r.needsReview) needsReviewCount += 1;
    if (r.latestCallNote) withCallNotes += 1;
    if (r.nextCallbackAt) withCallbackAlarms += 1;
    for (const w of r.warnings) {
      warningCounts[w] = (warningCounts[w] ?? 0) + 1;
    }
    if (r.phoneNormalized) {
      if (phoneSeen.has(r.phoneNormalized)) dupPhones.add(r.phoneNormalized);
      phoneSeen.add(r.phoneNormalized);
    }
  }

  return {
    totalRows: rows.length,
    byStage,
    needsReviewCount,
    warningCounts,
    duplicatePhoneCount: dupPhones.size,
    withCallNotes,
    withCallbackAlarms
  };
}
