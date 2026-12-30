import assert from "node:assert/strict";
import test from "node:test";
import { mapLegacyStage } from "@aivi/shared";
import {
  appendAssociateScope,
  evaluateStageTransition,
  type LockedAccountSnapshot
} from "./stageBlueprint.js";
import { AppError } from "../utils/errors.js";

function makeAccount(overrides: Partial<LockedAccountSnapshot> = {}): LockedAccountSnapshot {
  return {
    account_id: 1,
    workspace: "campus",
    stage: 1,
    assigned_rep_uid: null,
    version: 1,
    phone_normalized: "9876543210",
    linkedin_url: null,
    demo_scheduled_at: null,
    mou_sent_at: null,
    mou_signed_at: null,
    pilot_started_at: null,
    closed_won_at: null,
    ...overrides
  };
}

test("Stage 1 -> 2 atomically claims an Open Pool lead for an associate", () => {
  const decision = evaluateStageTransition(
    makeAccount(),
    { uid: "rep_a", role: "associate" },
    { version: 1, to_stage: 2 }
  );
  assert.equal(decision.actionType, "account.claimed");
  assert.equal(decision.assignedRepUid, "rep_a");
  assert.equal(decision.setClaimedAt, true);
  assert.equal(decision.toStageKey, "follow_up");
});

test("Stage 1 claim conflict throws 409 STAGE_CLAIM_CONFLICT if already claimed by another rep", () => {
  assert.throws(
    () =>
      evaluateStageTransition(
        makeAccount({ assigned_rep_uid: "rep_a" }),
        { uid: "rep_b", role: "associate" },
        { version: 1, to_stage: 2 }
      ),
    (err: unknown) => err instanceof AppError && err.status === 409 && err.code === "STAGE_CLAIM_CONFLICT"
  );
});

test("Stale version throws 409 VERSION_CONFLICT", () => {
  assert.throws(
    () =>
      evaluateStageTransition(
        makeAccount({ version: 3 }),
        { uid: "rep_a", role: "associate" },
        { version: 2, to_stage: 2 }
      ),
    (err: unknown) => err instanceof AppError && err.status === 409 && err.code === "VERSION_CONFLICT"
  );
});

test("Non-owner cannot use stale versions to distinguish a claimed lead", () => {
  for (const version of [2, 3]) {
    assert.throws(
      () =>
        evaluateStageTransition(
          makeAccount({ stage: 3, assigned_rep_uid: "rep_a", version: 3 }),
          { uid: "rep_b", role: "associate" },
          { version, to_stage: 4 }
        ),
      (err: unknown) =>
        err instanceof AppError &&
        err.status === 403 &&
        err.code === "FORBIDDEN" &&
        err.details === undefined
    );
  }
});

test("Stale Stage 1 claim conflicts do not disclose the current version", () => {
  assert.throws(
    () =>
      evaluateStageTransition(
        makeAccount({ assigned_rep_uid: "rep_a", version: 3 }),
        { uid: "rep_b", role: "associate" },
        { version: 2, to_stage: 2 }
      ),
    (err: unknown) => err instanceof AppError && err.details === undefined
  );
});

test("Stage 1 -> 2 without phone or LinkedIn URL throws 422 STAGE_GATE_FAILED", () => {
  assert.throws(
    () =>
      evaluateStageTransition(
        makeAccount({ phone_normalized: null, linkedin_url: null }),
        { uid: "rep_a", role: "associate" },
        { version: 1, to_stage: 2 }
      ),
    (err: unknown) => err instanceof AppError && err.status === 422 && err.code === "STAGE_GATE_FAILED"
  );
});

test("Moving Stage 1 -> 0 bypasses contact gate, requires reason, and does NOT claim ownership", () => {
  assert.throws(
    () =>
      evaluateStageTransition(
        makeAccount({ phone_normalized: null }),
        { uid: "rep_a", role: "associate" },
        { version: 1, to_stage: 0 }
      ),
    (err: unknown) => err instanceof AppError && err.status === 422
  );

  const ok = evaluateStageTransition(
    makeAccount({ phone_normalized: null }),
    { uid: "rep_a", role: "associate" },
    { version: 1, to_stage: 0, disqualified_reason: "Invalid Contact" }
  );
  assert.equal(ok.actionType, "account.disqualified");
  assert.equal(ok.assignedRepUid, null);
  assert.equal(ok.setClaimedAt, false);
});

test("Associates cannot move backward, mark Stage 8/10, or re-open Stage 0 (DN-06/DN-13)", () => {
  for (const [from, to] of [
    [4, 2],
    [7, 8],
    [9, 10],
    [0, 1]
  ] as const) {
    assert.throws(
      () =>
        evaluateStageTransition(
          makeAccount({ stage: from, assigned_rep_uid: "rep_a" }),
          { uid: "rep_a", role: "associate" },
          { version: 1, to_stage: to }
        ),
      (err: unknown) => err instanceof AppError && err.status === 403
    );
  }

  // Admins CAN re-open Stage 0 -> 1 and mark Stage 10 Won
  const reopened = evaluateStageTransition(
    makeAccount({ stage: 0, assigned_rep_uid: "rep_a" }),
    { uid: "admin_1", role: "admin" },
    { version: 1, to_stage: 1 }
  );
  assert.equal(reopened.actionType, "account.reopened");
  assert.equal(reopened.clearDisqualified, true);
  assert.equal(reopened.assignedRepUid, null);
});

test("Moving to Stage 5 requires demo_scheduled_at", () => {
  assert.throws(
    () =>
      evaluateStageTransition(
        makeAccount({ stage: 4, assigned_rep_uid: "rep_a" }),
        { uid: "rep_a", role: "associate" },
        { version: 1, to_stage: 5 }
      ),
    (err: unknown) => err instanceof AppError && err.status === 422 && err.code === "STAGE_GATE_FAILED"
  );

  const ok = evaluateStageTransition(
    makeAccount({ stage: 4, assigned_rep_uid: "rep_a" }),
    { uid: "rep_a", role: "associate" },
    { version: 1, to_stage: 5, demo_scheduled_at: "2026-12-26T15:00:00+05:30" }
  );
  assert.equal(ok.toStageKey, "scheduled_demo");
});

test("appendAssociateScope limits associates and skips admins", () => {
  const c1: string[] = [];
  const p1: unknown[] = [];
  appendAssociateScope(c1, p1, { uid: "rep_a", role: "associate" });
  assert.deepEqual(p1, ["rep_a"]);
  assert.match(c1[0] ?? "", /assigned_rep_uid = \$1/);

  const c2: string[] = [];
  const p2: unknown[] = [];
  appendAssociateScope(c2, p2, { uid: "admin_1", role: "admin" });
  assert.equal(c2.length, 0);
});

test("mapLegacyStage flags Warm Lead for review per DN-02", () => {
  const warm = mapLegacyStage("5. Warm Lead");
  assert.equal(warm.stage, 4);
  assert.equal(warm.needsReview, true);
  assert.equal(mapLegacyStage("8. Not Interested").stage, 0);
  assert.equal(mapLegacyStage("7. Closed Won").stage, 10);
});
