import assert from "node:assert/strict";
import test from "node:test";
import {
  loadV3AccountsIntoPg,
  normalizeRepMap,
  parseCliArgs,
  parseCsvRows,
  transformBatch,
  validateV3Headers,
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

test("parseCsvRows rejects unclosed quoted fields and wrong headers", () => {
  assert.throws(() => parseCsvRows("Account_ID,Name\nc_1,\"Unclosed"), /unclosed quoted/i);
  assert.throws(() => parseCsvRows("foo,bar,baz\n1,2,3"), /Invalid v3\.0\.2 headers/i);
  assert.throws(() => validateV3Headers(["Name"]), /Invalid v3\.0\.2 headers/i);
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

test("loadV3AccountsIntoPg blocks commit when unmapped reps exist", async () => {
  const batch = transformBatch("campus", [
    { Account_ID: "c_1", Name: "A", Stage: "2. Follow-up", Claimed_By_Rep: "Unmapped Rep" }
  ]);

  const mockClient: QueryClientLike = {
    async query() {
      throw new Error("Should not run SQL when unmapped reps exist");
    }
  };

  await assert.rejects(
    () =>
      loadV3AccountsIntoPg(mockClient, {
        workspace: "campus",
        batchId: "b_unmapped",
        actorUid: null,
        rows: batch.transformed,
        summary: batch.summary,
        unmappedReps: batch.unmappedReps,
        withoutLegacyIdCount: batch.withoutLegacyIdCount
      }),
    /unmapped rep name\(s\).*Unmapped Rep \(1\)/i
  );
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

test("loadV3AccountsIntoPg counts inserted vs skipped conflicts, saves call notes, and writes system audit row", async () => {
  const batch = transformBatch(
    "campus",
    [
      {
        Account_ID: "c_1",
        Name: "New Row With Note",
        Stage: "2. Follow-up",
        Claimed_By_Rep: "Demo Rep",
        Latest_Call_Note: "Call back Tuesday"
      },
      {
        Account_ID: "c_2",
        Name: "Unassigned Row With Note",
        Stage: "1. Start",
        Claimed_By_Rep: "Open Pool",
        Latest_Call_Note: "Found website"
      },
      { Account_ID: "c_3", Name: "Existing Row", Stage: "1. Start", Claimed_By_Rep: "Open Pool" }
    ],
    { "demo rep": "uid_rep_1" }
  );

  const queries: { text: string; values?: unknown[] }[] = [];
  let insertCall = 0;
  const mockClient: QueryClientLike = {
    async query(text, values) {
      queries.push({ text, values });
      if (text.includes("SELECT uid FROM crm_users")) {
        return { rows: [{ uid: "uid_rep_1" } as never] };
      }
      if (text.includes("INSERT INTO crm_accounts")) {
        insertCall += 1;
        return { rows: insertCall <= 2 ? [{ account_id: String(100 + insertCall) } as never] : [] };
      }
      if (text.includes("INSERT INTO crm_call_logs")) {
        return { rows: [{ id: "1" } as never] };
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
  assert.equal(report.insertedCount, 2);
  assert.equal(report.skippedExistingCount, 1);
  assert.equal(report.callNotesInsertedCount, 1);
  assert.equal(report.activityNotesInsertedCount, 1);

  const callInsert = queries.find((q) => q.text.includes("INSERT INTO crm_call_logs"));
  assert.ok(callInsert, "Expected call note insert for assigned rep");
  assert.equal(callInsert.values?.[5], "Call back Tuesday");
  assert.equal(callInsert.values?.[7], "v3note:campus:c_1");

  const noteAudit = queries.find((q) => q.text.includes("account.legacy_note_imported"));
  assert.ok(noteAudit, "Expected activity note fallback when rep_uid and actor_uid are null");

  const audit = queries.find((q) => q.text.includes("account.batch_imported"));
  assert.ok(audit, "Expected system-level audit log insert");
  assert.equal(audit.values?.[0], "campus");
  const meta = JSON.parse(String(audit.values?.[2]));
  assert.equal(meta.insertedCount, 2);
  assert.equal(meta.skippedExistingCount, 1);
  assert.equal(meta.callNotesInsertedCount, 1);
  assert.equal(meta.activityNotesInsertedCount, 1);
  assert.equal(meta.importBatchId, "b_2026");
});
