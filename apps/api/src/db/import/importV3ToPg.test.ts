import assert from "node:assert/strict";
import test from "node:test";
import {
  loadV3AccountsIntoPg,
  normalizeRepMap,
  parseCliArgs,
  parseCsvRows,
  transformBatch,
  type QueryClientLike
} from "./importV3ToPg.js";

test("parseCsvRows handles BOM, quoted commas, escaped quotes, and CRLF newlines", () => {
  const csv = [
    "\uFEFFAccount_ID,Name,Stage,Latest_Call_Note,City",
    "c_1,\"Alpha, Institute of Tech\",1. Start,\"Spoke with \"\"Dean\"\"\nCall back\",Lucknow",
    "c_2,Beta College,8. Not Interested,,Jaipur",
    ""
  ].join("\r\n");

  const rows = parseCsvRows(csv);
  assert.equal(rows.length, 2);
  assert.equal(rows[0]?.Account_ID, "c_1");
  assert.equal(rows[0]?.Name, "Alpha, Institute of Tech");
  assert.equal(rows[0]?.Latest_Call_Note, "Spoke with \"Dean\"\nCall back");
  assert.equal(rows[1]?.Latest_Call_Note, null);
  assert.equal(rows[1]?.City, "Jaipur");
});

test("parseCsvRows rejects unclosed quoted fields", () => {
  assert.throws(() => parseCsvRows("Name\n\"Unclosed"), /unclosed quoted/i);
});

test("parseCliArgs defaults to dry-run and parses --commit and options", () => {
  const dry = parseCliArgs(["--workspace", "campus", "--input", "data.csv"]);
  assert.equal(dry.commit, false);
  assert.equal(dry.workspace, "campus");
  assert.equal(dry.inputPath, "data.csv");

  const live = parseCliArgs([
    "--workspace", "hmw",
    "--input", "hmw.json",
    "--rep-map", "reps.json",
    "--batch-id", "batch-1",
    "--actor-uid", "admin_1",
    "--commit"
  ]);
  assert.equal(live.commit, true);
  assert.equal(live.workspace, "hmw");
  assert.equal(live.repMapPath, "reps.json");
  assert.equal(live.batchId, "batch-1");
  assert.equal(live.actorUid, "admin_1");

  assert.throws(() => parseCliArgs(["--workspace", "campus"]), /--input/);
  assert.throws(() => parseCliArgs(["--workspace", "invalid", "--input", "x.csv"]));
  assert.throws(() => parseCliArgs(["--bogus", "--workspace", "campus", "--input", "x.csv"]), /Unknown flag/);
});

test("normalizeRepMap and transformBatch track unmapped reps and missing legacy IDs", () => {
  const repMap = normalizeRepMap({ "  Demo Rep  ": " uid_1 ", "": "ignored", bad: "  " });
  assert.deepEqual(repMap, { "demo rep": "uid_1" });

  const batch = transformBatch(
    "campus",
    [
      { Account_ID: "c_1", Name: "Mapped", Stage: "2. Follow-up", Claimed_By_Rep: "Demo Rep" },
      { Account_ID: null, Name: "Unmapped", Stage: "2. Follow-up", Claimed_By_Rep: "Unknown Rep" }
    ],
    repMap
  );
  assert.equal(batch.transformed[0]?.assignedRepUid, "uid_1");
  assert.equal(batch.withoutLegacyIdCount, 1);
  assert.deepEqual(batch.unmappedReps, { "Unknown Rep": 1 });
});

test("loadV3AccountsIntoPg fails fast when referenced crm_users UID is missing", async () => {
  const batch = transformBatch("campus", [
    { Account_ID: "c_1", Name: "A", Stage: "2. Follow-up", Claimed_By_Rep: "Rep X" }
  ], { "rep x": "missing_uid" });

  const mockClient: QueryClientLike = {
    async query() {
      return { rows: [] };
    }
  };

  await assert.rejects(
    () =>
      loadV3AccountsIntoPg(mockClient, {
        workspace: "campus",
        batchId: "b_test",
        actorUid: null,
        rows: batch.transformed,
        summary: batch.summary,
        unmappedReps: batch.unmappedReps,
        withoutLegacyIdCount: batch.withoutLegacyIdCount
      }),
    /missing_uid/
  );
});

test("loadV3AccountsIntoPg counts inserted vs skipped conflicts and writes system audit row", async () => {
  const batch = transformBatch("campus", [
    { Account_ID: "c_1", Name: "New Row", Stage: "1. Start", Claimed_By_Rep: "Open Pool" },
    { Account_ID: "c_2", Name: "Existing Row", Stage: "1. Start", Claimed_By_Rep: "Open Pool" }
  ]);

  const queries: { text: string; values?: unknown[] }[] = [];
  let insertCall = 0;
  const mockClient: QueryClientLike = {
    async query(text, values) {
      queries.push({ text, values });
      if (text.includes("INSERT INTO crm_accounts")) {
        insertCall += 1;
        return { rows: insertCall === 1 ? [{ account_id: "101" } as never] : [] };
      }
      return { rows: [] };
    }
  };

  const report = await loadV3AccountsIntoPg(mockClient, {
    workspace: "campus",
    batchId: "b_2026",
    actorUid: null,
    rows: batch.transformed,
    summary: batch.summary,
    unmappedReps: batch.unmappedReps,
    withoutLegacyIdCount: batch.withoutLegacyIdCount
  });

  assert.equal(report.mode, "commit");
  assert.equal(report.insertedCount, 1);
  assert.equal(report.skippedExistingCount, 1);

  const audit = queries.find((q) => q.text.includes("INSERT INTO crm_activity_logs"));
  assert.ok(audit, "Expected system-level audit log insert");
  assert.equal(audit.values?.[0], "campus");
  const meta = JSON.parse(String(audit.values?.[2]));
  assert.equal(meta.insertedCount, 1);
  assert.equal(meta.skippedExistingCount, 1);
  assert.equal(meta.importBatchId, "b_2026");
});
