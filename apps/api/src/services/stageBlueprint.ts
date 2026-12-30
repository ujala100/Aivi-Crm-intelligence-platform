import {
  getStageKey,
  hasVerifiedContactForClaim,
  type StageCode,
  type StageKey,
  type UserRole
} from "@aivi/shared";
import { AppError } from "../utils/errors.js";

export interface LockedAccountSnapshot {
  account_id: string | number;
  workspace: "campus" | "hmw";
  stage: number;
  assigned_rep_uid: string | null;
  version: number;
  phone_normalized: string | null;
  linkedin_url: string | null;
  demo_scheduled_at: Date | string | null;
  mou_sent_at: Date | string | null;
  mou_signed_at: Date | string | null;
  pilot_started_at: Date | string | null;
  closed_won_at: Date | string | null;
}

export interface TransitionRequest {
  version: number;
  to_stage: StageCode;
  disqualified_reason?: string;
  reopen_after_date?: string;
  demo_scheduled_at?: string;
  demo_link?: string;
  mou_doc_url?: string;
  note?: string;
}

export interface TransitionDecision {
  fromStage: StageCode;
  toStage: StageCode;
  toStageKey: StageKey;
  assignedRepUid: string | null;
  setClaimedAt: boolean;
  clearDisqualified: boolean;
  actionType:
    | "account.claimed"
    | "account.stage_changed"
    | "account.disqualified"
    | "account.reopened";
}

function isAdminRole(role: UserRole): boolean {
  return role === "super_admin" || role === "admin";
}

/**
 * Pure Blueprint & Concurrency decision validator for POST /api/crm/accounts/:id/transition.
 * Implements System Architecture §3.1-3.3 & FRD §4:
 * - Optimistic lock version check (409 VERSION_CONFLICT)
 * - Atomic Stage 1 claim check (409 STAGE_CLAIM_CONFLICT)
 * - Stage 1 -> 2..10 requires 10+ digit phone or valid LinkedIn URL (422 STAGE_GATE_FAILED)
 * - Stage 0 requires disqualified_reason and records actor WITHOUT taking ownership
 * - Re-opening Stage 0 -> 1 is Admin-only (DN-06 safe default)
 * - Moving backward, out of Stage 10, or marking Stage 8/10 is Admin-only (DN-13 safe default)
 * - Stage 5 requires demo_scheduled_at on payload or existing row (422 STAGE_GATE_FAILED)
 */
export function evaluateStageTransition(
  account: LockedAccountSnapshot,
  actor: { uid: string; role: UserRole },
  input: TransitionRequest
): TransitionDecision {
  const fromStage = account.stage as StageCode;
  const toStage = input.to_stage;
  const admin = isAdminRole(actor.role);
  const isClaimedByOther =
    account.assigned_rep_uid !== null && account.assigned_rep_uid !== actor.uid;

  // 1. Do not disclose version state to an associate who cannot access the lead.
  if (!admin && fromStage !== 1 && isClaimedByOther) {
    throw new AppError(403, "FORBIDDEN", "You can only transition leads assigned to you.");
  }

  // 2. Optimistic lock check
  if (account.version !== input.version) {
    if (!admin && isClaimedByOther) {
      throw new AppError(
        409,
        "VERSION_CONFLICT",
        "This lead was updated by someone else. Refresh and try again."
      );
    }
    throw new AppError(
      409,
      "VERSION_CONFLICT",
      "This lead was updated by someone else. Refresh and try again.",
      { currentVersion: account.version, providedVersion: input.version }
    );
  }

  // 3. Preserve the existing Stage 1 claim-conflict response.
  if (!admin && fromStage === 1 && isClaimedByOther) {
    throw new AppError(
      409,
      "STAGE_CLAIM_CONFLICT",
      "Lead has already been claimed by another associate."
    );
  }

  // 4. Re-opening from Stage 0 -> active (DN-06 safe default: Admin only)
  if (fromStage === 0 && toStage !== 0) {
    if (!admin) {
      throw new AppError(
        403,
        "FORBIDDEN",
        "Only an admin can re-open a Stage 0 (Not Interested) lead."
      );
    }
    return {
      fromStage,
      toStage,
      toStageKey: getStageKey(toStage),
      assignedRepUid: toStage === 1 ? null : account.assigned_rep_uid,
      setClaimedAt: false,
      clearDisqualified: true,
      actionType: "account.reopened"
    };
  }

  // 5. Moving to Stage 0 (Not Interested) — bypasses contact gate; does NOT assign ownership
  if (toStage === 0) {
    if (!input.disqualified_reason || input.disqualified_reason.trim().length === 0) {
      throw new AppError(
        422,
        "VALIDATION_ERROR",
        "disqualified_reason is required when moving to Stage 0 (Not Interested)."
      );
    }
    if (fromStage === 10 && !admin) {
      throw new AppError(
        403,
        "FORBIDDEN",
        "Only an admin can move a Stage 10 (Won) deal to Not Interested."
      );
    }
    return {
      fromStage,
      toStage: 0,
      toStageKey: "not_interested",
      assignedRepUid: account.assigned_rep_uid, // Do NOT auto-claim when disqualifying
      setClaimedAt: false,
      clearDisqualified: false,
      actionType: "account.disqualified"
    };
  }

  // 6. Same stage no-op protection (allow milestone edits via PATCH instead)
  if (fromStage === toStage) {
    throw new AppError(422, "VALIDATION_ERROR", "Lead is already in the requested stage.");
  }

  // 7. Moving backward, out of Stage 10, or marking Stage 8/10 (DN-13 safe default: Admin only)
  if (!admin && (fromStage === 10 || toStage < fromStage || toStage === 8 || toStage === 10)) {
    throw new AppError(
      403,
      "FORBIDDEN",
      "Only an admin can move deals backward, out of Stage 10, or mark Stage 8 (Signed) / 10 (Won)."
    );
  }

  // 8. Stage 1 -> 2..10 Blueprint contact gate + atomic ownership claim
  const claimingFromPool = fromStage === 1 && account.assigned_rep_uid === null;
  if (fromStage === 1) {
    const ok = hasVerifiedContactForClaim({
      phoneNormalized: account.phone_normalized,
      linkedinUrl: account.linkedin_url
    });
    if (!ok) {
      throw new AppError(
        422,
        "STAGE_GATE_FAILED",
        "Advancing from Stage 1 requires a verified 10+ digit phone number or a valid LinkedIn URL."
      );
    }
  }

  // 9. Stage 5 requires demo_scheduled_at (supplied or already saved)
  if (toStage === 5 && !input.demo_scheduled_at && !account.demo_scheduled_at) {
    throw new AppError(
      422,
      "STAGE_GATE_FAILED",
      "demo_scheduled_at is required when moving to Stage 5 (Scheduled Demo)."
    );
  }

  return {
    fromStage,
    toStage,
    toStageKey: getStageKey(toStage),
    assignedRepUid: claimingFromPool ? actor.uid : account.assigned_rep_uid,
    setClaimedAt: claimingFromPool,
    clearDisqualified: false,
    actionType: claimingFromPool ? "account.claimed" : "account.stage_changed"
  };
}

/**
 * Shared RBAC predicate for associate visibility (System Architecture §2.1):
 * Associates see their own leads plus unclaimed Stage 1 Open Pool leads.
 */
export function appendAssociateScope(
  conditions: string[],
  params: unknown[],
  actor: { uid: string; role: UserRole },
  tableAlias = ""
): void {
  if (isAdminRole(actor.role)) return;
  const prefix = tableAlias ? `${tableAlias}.` : "";
  params.push(actor.uid);
  const idx = params.length;
  conditions.push(`(${prefix}assigned_rep_uid = $${idx} OR (${prefix}stage = 1 AND ${prefix}assigned_rep_uid IS NULL))`);
}

/**
 * Shared helper validating that a user can access a specific locked/fetched account.
 */
export function assertCanAccessAccount(
  account: { stage: number; assigned_rep_uid: string | null },
  actor: { uid: string; role: UserRole }
): void {
  if (isAdminRole(actor.role)) return;
  const isOwner = account.assigned_rep_uid === actor.uid;
  const isOpenPool = account.stage === 1 && account.assigned_rep_uid === null;
  if (!isOwner && !isOpenPool) {
    throw new AppError(403, "FORBIDDEN", "You do not have access to this lead.");
  }
}
