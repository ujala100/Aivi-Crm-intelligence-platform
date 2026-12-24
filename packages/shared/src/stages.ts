import type { Workspace } from "./workspaces.js";

export const STAGE_CODES = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;
export type StageCode = (typeof STAGE_CODES)[number];

export const STAGE_KEYS = [
  "not_interested",
  "start",
  "follow_up",
  "email_sent",
  "scheduling_demo",
  "scheduled_demo",
  "mou_sent",
  "follow_up_mou_sent",
  "mou_signed",
  "free_pilot_session",
  "final_stage"
] as const;
export type StageKey = (typeof STAGE_KEYS)[number];

export interface StageDefinition {
  code: StageCode;
  key: StageKey;
  labels: Record<Workspace, string>;
  includedInOpenPipeline: boolean;
  includedInWinRateDenominator: boolean;
  includedInQualifiedDenominator: boolean;
}

export const STAGES: readonly StageDefinition[] = [
  {
    code: 0,
    key: "not_interested",
    labels: { campus: "0. Not Interested", hmw: "0. Not Interested" },
    includedInOpenPipeline: false,
    includedInWinRateDenominator: false,
    includedInQualifiedDenominator: false
  },
  {
    code: 1,
    key: "start",
    labels: { campus: "1. Start", hmw: "1. Start" },
    includedInOpenPipeline: true,
    includedInWinRateDenominator: true,
    includedInQualifiedDenominator: false
  },
  {
    code: 2,
    key: "follow_up",
    labels: { campus: "2. Follow-up", hmw: "2. Follow-up" },
    includedInOpenPipeline: true,
    includedInWinRateDenominator: true,
    includedInQualifiedDenominator: false
  },
  {
    code: 3,
    key: "email_sent",
    labels: { campus: "3. Email Sent", hmw: "3. Email Sent" },
    includedInOpenPipeline: true,
    includedInWinRateDenominator: true,
    includedInQualifiedDenominator: false
  },
  {
    code: 4,
    key: "scheduling_demo",
    labels: { campus: "4. Scheduling Demo", hmw: "4. Scheduling Demo" },
    includedInOpenPipeline: true,
    includedInWinRateDenominator: true,
    includedInQualifiedDenominator: true
  },
  {
    code: 5,
    key: "scheduled_demo",
    labels: { campus: "5. Scheduled Demo", hmw: "5. Scheduled Demo" },
    includedInOpenPipeline: true,
    includedInWinRateDenominator: true,
    includedInQualifiedDenominator: true
  },
  {
    code: 6,
    key: "mou_sent",
    labels: { campus: "6. MOU Sent", hmw: "6. Proposal / MOU Sent" },
    includedInOpenPipeline: true,
    includedInWinRateDenominator: true,
    includedInQualifiedDenominator: true
  },
  {
    code: 7,
    key: "follow_up_mou_sent",
    labels: { campus: "7. Follow-up MOU Sent", hmw: "7. Follow-up Proposal" },
    includedInOpenPipeline: true,
    includedInWinRateDenominator: true,
    includedInQualifiedDenominator: true
  },
  {
    code: 8,
    key: "mou_signed",
    labels: { campus: "8. MOU Signed", hmw: "8. Agreement Signed" },
    includedInOpenPipeline: true,
    includedInWinRateDenominator: true,
    includedInQualifiedDenominator: true
  },
  {
    code: 9,
    key: "free_pilot_session",
    labels: { campus: "9. Free Pilot Session", hmw: "9. Free Pilot / Trial" },
    includedInOpenPipeline: true,
    includedInWinRateDenominator: true,
    includedInQualifiedDenominator: true
  },
  {
    code: 10,
    key: "final_stage",
    labels: { campus: "10. Final Stage (Won)", hmw: "10. Final Stage (Won)" },
    includedInOpenPipeline: false,
    includedInWinRateDenominator: true,
    includedInQualifiedDenominator: true
  }
] as const;

export const STAGE_KEY_BY_CODE: Record<StageCode, StageKey> = {
  0: "not_interested",
  1: "start",
  2: "follow_up",
  3: "email_sent",
  4: "scheduling_demo",
  5: "scheduled_demo",
  6: "mou_sent",
  7: "follow_up_mou_sent",
  8: "mou_signed",
  9: "free_pilot_session",
  10: "final_stage"
};

export function getStageKey(code: StageCode): StageKey {
  return STAGE_KEY_BY_CODE[code];
}

export function isStageCode(value: number): value is StageCode {
  return Number.isInteger(value) && value >= 0 && value <= 10;
}

/** Standard disqualification reasons for Stage 0 */
export const DISQUALIFIED_REASONS = [
  "Budget Mismatch",
  "Competitor Locked",
  "Invalid Contact",
  "No Requirement",
  "No Response",
  "Other"
] as const;

/**
 * Checks whether an account has enough contact info to advance out of Stage 1
 * into active outreach stages (2-10). Moving to Stage 0 bypasses this gate.
 */
export function hasVerifiedContactForClaim(input: {
  phoneNormalized?: string | null;
  linkedinUrl?: string | null;
}): boolean {
  const digits = (input.phoneNormalized ?? "").replace(/\D/g, "");
  if (digits.length >= 10) return true;

  const linkedin = (input.linkedinUrl ?? "").trim();
  if (!linkedin) return false;
  try {
    const parsed = new URL(linkedin);
    return (
      (parsed.protocol === "https:" || parsed.protocol === "http:") &&
      (parsed.hostname === "linkedin.com" || parsed.hostname.endsWith(".linkedin.com"))
    );
  } catch {
    return false;
  }
}

export interface LegacyStageMapResult {
  stage: StageCode;
  key: StageKey;
  needsReview: boolean;
}

/**
 * Optional v3.0.2 CSV import stage mapper (DN-02 safe default:
 * old "5. Warm Lead" maps to stage 1/needsReview=true for manual triage).
 */
export function mapLegacyStage(raw: string | null | undefined): LegacyStageMapResult {
  const normalized = (raw ?? "").trim().toLowerCase();
  if (!normalized || normalized.includes("start")) {
    return { stage: 1, key: "start", needsReview: false };
  }
  if (normalized.includes("not interested") || normalized.startsWith("8.")) {
    return { stage: 0, key: "not_interested", needsReview: false };
  }
  if (normalized.includes("follow-up") || normalized.includes("passive scan")) {
    return { stage: 2, key: "follow_up", needsReview: false };
  }
  if (normalized.includes("email sent") || normalized.includes("score dm")) {
    return { stage: 3, key: "email_sent", needsReview: false };
  }
  if (normalized.includes("warm lead")) {
    return { stage: 4, key: "scheduling_demo", needsReview: true };
  }
  if (normalized.includes("scheduled demo")) {
    return { stage: 5, key: "scheduled_demo", needsReview: false };
  }
  if (normalized.includes("mou signing") || normalized.includes("pro proposal") || normalized.includes("proposal")) {
    return { stage: 6, key: "mou_sent", needsReview: false };
  }
  if (normalized.includes("closed") || normalized.includes("pilot live")) {
    return { stage: 10, key: "final_stage", needsReview: false };
  }
  return { stage: 1, key: "start", needsReview: true };
}
