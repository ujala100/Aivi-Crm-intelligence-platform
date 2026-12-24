import assert from "node:assert/strict";
import test from "node:test";
import { STAGES, getStageKey, hasVerifiedContactForClaim } from "./stages.js";
import { transitionStageSchema, createCallLogSchema } from "./schemas.js";
import { isTerminalDialerEvent } from "./api.js";

test("canonical 11 stages map cleanly from 0 to 10", () => {
  assert.equal(STAGES.length, 11);
  assert.equal(STAGES[0]?.includedInOpenPipeline, false);
  assert.equal(STAGES[0]?.includedInWinRateDenominator, false);
  assert.equal(STAGES[10]?.includedInOpenPipeline, false);
  assert.equal(STAGES[10]?.includedInWinRateDenominator, true);
  assert.equal(getStageKey(0), "not_interested");
  assert.equal(getStageKey(4), "scheduling_demo");
  assert.equal(getStageKey(10), "final_stage");
});

test("Stage 1 claim gating accepts 10+ digit phone or valid linkedin.com URL only", () => {
  assert.equal(hasVerifiedContactForClaim({ phoneNormalized: "9876543210" }), true);
  assert.equal(hasVerifiedContactForClaim({ phoneNormalized: "98765" }), false);
  assert.equal(hasVerifiedContactForClaim({ linkedinUrl: "https://www.linkedin.com/in/test" }), true);
  assert.equal(hasVerifiedContactForClaim({ linkedinUrl: "https://evil.example/linkedin.com" }), false);
  assert.equal(hasVerifiedContactForClaim({ linkedinUrl: "javascript:alert(1)" }), false);
  assert.equal(hasVerifiedContactForClaim({}), false);
});

test("transitionStageSchema enforces disqualified_reason for Stage 0", () => {
  const missing = transitionStageSchema.safeParse({ version: 1, to_stage: 0 });
  assert.equal(missing.success, false);

  const valid = transitionStageSchema.safeParse({
    version: 1,
    to_stage: 0,
    disqualified_reason: "No Requirement"
  });
  assert.equal(valid.success, true);
});

test("call log channels accept dm/email/whatsapp/phone and only terminal dialer events count", () => {
  for (const ch of ["call", "phone", "dm", "email", "whatsapp", "meeting"]) {
    const res = createCallLogSchema.safeParse({ channel: ch, outcome: "connected" });
    assert.equal(res.success, true, `channel ${ch} should be valid`);
  }
  assert.equal(isTerminalDialerEvent("call.completed"), true);
  assert.equal(isTerminalDialerEvent("missed"), true);
  assert.equal(isTerminalDialerEvent("call.ringing"), false);
  assert.equal(isTerminalDialerEvent("call.answered"), false);
});
