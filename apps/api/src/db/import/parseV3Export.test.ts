import assert from "node:assert/strict";
import test from "node:test";
import {
  mapPricingSlabKey,
  parseIndianAlarmIst,
  summarizeV3Import,
  transformV3Row
} from "./parseV3Export.js";

test("parseIndianAlarmIst converts DD/MM/YYYY hh:mm:ss am/pm to +05:30 ISO", () => {
  assert.equal(
    parseIndianAlarmIst("24/12/2026, 11:00:00 am"),
    "2026-12-24T11:00:00+05:30"
  );
  assert.equal(
    parseIndianAlarmIst("05/01/2027, 03:30:15 pm"),
    "2027-01-05T15:30:15+05:30"
  );
  assert.equal(parseIndianAlarmIst("not a date"), null);
  assert.equal(parseIndianAlarmIst(""), null);
});

test("mapPricingSlabKey maps display labels to canonical keys", () => {
  assert.equal(mapPricingSlabKey("campus", "Pro Flagship"), "pro_flagship");
  assert.equal(mapPricingSlabKey("hmw", "Builder Pro Annual"), "builder_pro_annual");
  assert.equal(mapPricingSlabKey("campus", "Unknown"), "pro_flagship");
});

test("transformV3Row strips hardcoded Uttar Pradesh on HMW rows", () => {
  const out = transformV3Row(
    "hmw",
    {
      Account_ID: "hmw_1",
      Name: "Demo App",
      State: "Uttar Pradesh",
      Stage: "3. Score DM / Email",
      Claimed_By_Rep: "Demo Rep",
      Slab: "Builder Pro Annual",
      Contract_Value_INR: 18000,
      Primary_Contact_Email: "Founder@Example.com"
    },
    { "demo rep": "uid_rep_1" }
  );
  assert.equal(out.stateRegion, null);
  assert.equal(out.stage, 3);
  assert.equal(out.assignedRepUid, "uid_rep_1");
  assert.equal(out.primaryEmail, "founder@example.com");
  assert.ok(out.warnings.includes("hmw_hardcoded_state_stripped"));
});

test("transformV3Row handles multi-phone, Stage 8 reason fallback, bad email, Warm Lead, unclaimed active", () => {
  const warm = transformV3Row("campus", {
    Account_ID: "c_1",
    Name: "Warm College",
    Stage: "5. Warm Lead",
    Claimed_By_Rep: "Open Pool",
    Primary_Contact_Phone: "6397192602, 01342-286093 / 286094",
    Primary_Contact_Email: "bad-email@@college",
    Active_Alarm: "24/12/2026, 11:00:00 am"
  });
  assert.equal(warm.stage, 4);
  assert.equal(warm.needsReview, true);
  assert.equal(warm.phoneNormalized, "6397192602");
  assert.equal(warm.primaryEmail, null);
  assert.equal(warm.nextCallbackAt, "2026-12-24T11:00:00+05:30");
  assert.ok(warm.warnings.includes("invalid_email_quarantined"));
  assert.ok(warm.warnings.includes("unclaimed_active_stage"));

  const notInt = transformV3Row("campus", {
    Account_ID: "c_2",
    Name: "Opted Out",
    Stage: "8. Not Interested",
    Claimed_By_Rep: "Open Pool",
    Latest_Call_Note: ""
  });
  assert.equal(notInt.stage, 0);
  assert.equal(notInt.disqualifiedReason, "Legacy v3.0.2 import (Not Interested)");

  const summary = summarizeV3Import([warm, notInt]);
  assert.equal(summary.totalRows, 2);
  assert.equal(summary.byStage[4], 1);
  assert.equal(summary.byStage[0], 1);
  assert.equal(summary.needsReviewCount, 1);
  assert.equal(summary.withCallbackAlarms, 1);
});
