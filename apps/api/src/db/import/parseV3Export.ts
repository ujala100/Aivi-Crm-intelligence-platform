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
const INDIAN_ALARM_RE =
  /^(\d{1,2})\/(\d{1,2})\/(\d{4}),?\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(am|pm)$/i;

function cleanText(raw: string | number | null | undefined): string | null {
  if (raw === null || raw === undefined) return null;
  const s = String(raw).trim();
  return s.length > 0 ? s : null;
}

/**
 * Parses Indian locale timestamps seen in v3.0.2 Active_Alarm cells,
 * e.g. "24/12/2026, 11:00:00 am" -> "2026-12-24T11:00:00+05:30".
 * Returns null if empty or unparseable.
 */
export function parseIndianAlarmIst(raw: string | null | undefined): string | null {
  const s = cleanText(raw);
  if (!s) return null;

  const match = INDIAN_ALARM_RE.exec(s);
  if (match) {
    const day = Number(match[1]);
    const month = Number(match[2]);
    const year = Number(match[3]);
    let hour = Number(match[4]);
    const minute = Number(match[5]);
    const second = Number(match[6] ?? "0");
    const period = match[7]!.toLowerCase();

    if (period === "pm" && hour < 12) hour += 12;
    if (period === "am" && hour === 12) hour = 0;

    if (
      month < 1 || month > 12 ||
      day < 1 || day > 31 ||
      hour < 0 || hour > 23 ||
      minute < 0 || minute > 59 ||
      second < 0 || second > 59
    ) {
      return null;
    }

    const pad = (n: number) => String(n).padStart(2, "0");
    return `${year}-${pad(month)}-${pad(day)}T${pad(hour)}:${pad(minute)}:${pad(second)}+05:30`;
  }

  // Fallback for ISO strings if already normalized
  const parsed = new Date(s);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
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
  const legacyAccountId = cleanText(row.Account_ID);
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

  // Last_Updated
  const rawUpdated = cleanText(row.Last_Updated);
  let lastActivityAt: string | null = null;
  if (rawUpdated) {
    const dt = new Date(rawUpdated);
    if (!Number.isNaN(dt.getTime())) lastActivityAt = dt.toISOString();
  }

  // Contract value
  const numericVal = Number(row.Contract_Value_INR ?? 0);
  const dealValueInr = Number.isFinite(numericVal) && numericVal >= 0 ? numericVal : 0;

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

  return {
    workspace,
    legacyAccountId,
    name,
    stage: mappedStage.stage,
    stageKey: mappedStage.key,
    legacyStage,
    assignedRepUid,
    claimedRepLabel: rawRep,
    lastActivityAt,
    nextCallbackAt,
    primaryContactName: cleanText(row.Primary_Contact_Name),
    primaryContactRole: cleanText(row.Primary_Contact_Role),
    primaryEmail,
    primaryPhone,
    phoneNormalized,
    stateRegion,
    city: cleanText(row.City),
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
