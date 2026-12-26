import assert from "node:assert/strict";
import test from "node:test";
import {
  buildSyntheticLegacyId,
  isValidCalendarDate,
  mapPricingSlabKey,
  parseIndianAlarmIst,
  parseInrAmount,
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

test("parseInrAmount parses Indian/Western formatted amounts and flags invalid values", () => {
  assert.equal(parseInrAmount("1,50,000"), 150000);
  assert.equal(parseInrAmount("₹ 2,49,999.50"), 249999.5);
  assert.equal(parseInrAmount("INR 18000"), 18000);
  assert.equal(parseInrAmount("Rs. 59,988"), 59988);
  assert.equal(parseInrAmount(""), 0);
  assert.equal(parseInrAmount(null), 0);
  assert.equal(parseInrAmount("-500"), null);
  assert.equal(parseInrAmount("TBD"), null);

  const row = transformV3Row("campus", {
    Account_ID: "c_val",
    Name: "Comma Value College",
    Contract_Value_INR: "1,50,000"
  });
  assert.equal(row.dealValueInr, 150000);
  assert.ok(!row.warnings.includes("invalid_deal_value"));

  const badVal = transformV3Row("campus", {
    Account_ID: "c_badval",
    Name: "Bad Value College",
    Contract_Value_INR: "not-a-number"
  });
  assert.equal(badVal.dealValueInr, 0);
  assert.ok(badVal.warnings.includes("invalid_deal_value"));
});

test("parseIndianAlarmIst reads DD/MM/YYYY Last_Updated and rejects impossible calendar dates", () => {
  assert.equal(isValidCalendarDate(2024, 2, 29), true);
  assert.equal(isValidCalendarDate(2025, 2, 29), false);
  assert.equal(isValidCalendarDate(2026, 4, 31), false);

  assert.equal(parseIndianAlarmIst("31/02/2026, 11:00:00 am"), null);
  assert.equal(parseIndianAlarmIst("29/02/2025, 09:00:00 am"), null);
  assert.equal(parseIndianAlarmIst("2026-02-31"), null);
  assert.equal(parseIndianAlarmIst("05/06/2026"), "2026-06-05T00:00:00+05:30");
  assert.equal(parseIndianAlarmIst("05/06/2026, 14:30"), "2026-06-05T14:30:00+05:30");
  assert.equal(parseIndianAlarmIst("05/06/2026, 00:15:00 am"), null);

  const row = transformV3Row("campus", {
    Account_ID: "c_dt",
    Name: "Date College",
    Last_Updated: "05/06/2026, 10:15:00 am",
    Active_Alarm: "31/02/2026, 11:00:00 am"
  });
  assert.equal(row.lastActivityAt, "2026-06-05T10:15:00+05:30");
  assert.equal(row.nextCallbackAt, null);
  assert.ok(row.warnings.includes("invalid_alarm_timestamp"));
});

test("transformV3Row generates deterministic synthetic legacy_account_id when Account_ID is missing", () => {
  const r1 = transformV3Row("campus", {
    Name: "No ID College",
    Primary_Contact_Phone: "9876543210",
    City: "Lucknow",
    Contract_Value_INR: "1,50,000"
  });
  const r2 = transformV3Row("campus", {
    Name: "  no id college ",
    Primary_Contact_Phone: "+91 98765 43210",
    City: "lucknow",
    Contract_Value_INR: 150000
  });
  assert.equal(r1.hadExplicitLegacyId, false);
  assert.ok(r1.legacyAccountId?.startsWith("syn_"));
  assert.equal(r1.legacyAccountId, r2.legacyAccountId);
  assert.ok(r1.warnings.includes("synthetic_legacy_id_generated"));
  assert.equal(
    buildSyntheticLegacyId({
      workspace: "campus",
      name: "A",
      phoneNormalized: "9876543210",
      primaryEmail: null,
      city: null,
      stateRegion: null,
      primaryContactName: null,
      legacyStage: null,
      dealValueInr: 0
    }).length,
    24
  );
});
