import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { workspaceSchema, type Workspace } from "@aivi/shared";
import {
  summarizeV3Import,
  transformV3Row,
  type TransformedV3Account,
  type V3ExportRow,
  type V3ImportSummary
} from "./parseV3Export.js";

/**
 * Owner: Adnan (Backend Core & Database Lead; Backup: Tamaghna)
 * Safe, idempotent PostgreSQL loader CLI wrapping parseV3Export.ts.
 *
 * Defaults strictly to --dry-run (zero DB writes, no DB connection required).
 * Pass --commit to load rows inside a single PostgreSQL transaction using
 * uq_crm_accounts_ws_legacy_id (ON CONFLICT DO NOTHING so existing CRM edits
 * are never overwritten on re-runs).
 */

export interface QueryResultLike<T = Record<string, unknown>> {
  rows: T[];
  rowCount?: number | null;
}

export interface QueryClientLike {
  query<T = Record<string, unknown>>(text: string, values?: unknown[]): Promise<QueryResultLike<T>>;
}

export interface CliOptions {
  workspace: Workspace;
  inputPath: string;
  repMapPath: string | null;
  batchId: string | null;
  actorUid: string | null;
  commit: boolean;
  help: boolean;
}

export interface LoadReport {
  mode: "dry_run" | "commit";
  workspace: Workspace;
  batchId: string;
  summary: V3ImportSummary;
  unmappedReps: Record<string, number>;
  withoutLegacyIdCount: number;
  insertedCount: number;
  skippedExistingCount: number;
  callNotesInsertedCount: number;
  activityNotesInsertedCount: number;
}

const KNOWN_V3_HEADERS = new Set<string>([
  "Account_ID",
  "Name",
  "City",
  "State",
  "Partner",
  "Stage",
  "Claimed_By_Rep",
  "Slab",
  "Contract_Value_INR",
  "Primary_Contact_Name",
  "Primary_Contact_Role",
  "Primary_Contact_Phone",
  "Primary_Contact_Email",
  "Total_Contacts",
  "Latest_Call_Note",
  "Active_Alarm",
  "Last_Updated"
]);

/**
 * Ensures input headers actually match a v3.0.2 export instead of silently inserting
 * "Unnamed Account" rows from an unrelated CSV/JSON file.
 */
export function validateV3Headers(headers: readonly string[]): void {
  const cleaned = headers.map((h) => h.trim()).filter(Boolean);
  if (cleaned.length === 0) {
    throw new Error("Input file has no column headers.");
  }
  const hasName = cleaned.includes("Name");
  const recognized = cleaned.filter((h) => KNOWN_V3_HEADERS.has(h));
  if (!hasName || recognized.length < 2) {
    throw new Error(
      `Invalid v3.0.2 headers. Required column 'Name' plus at least one recognized v3.0.2 column (e.g. Account_ID, Stage, Primary_Contact_Phone). Found: ${cleaned.join(", ")}`
    );
  }
}

export function normalizeRepMap(raw: Readonly<Record<string, unknown>>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw)) {
    const key = k.trim().toLowerCase();
    const val = typeof v === "string" ? v.trim() : "";
    if (key && val) out[key] = val;
  }
  return out;
}

/**
 * RFC 4180 compliant CSV parser (UTF-8 BOM safe, quoted commas/newlines, "" escape).
 */
export function parseCsvRows(rawContent: string): V3ExportRow[] {
  const content = rawContent.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < content.length; i += 1) {
    const ch = content[i]!;
    if (inQuotes) {
      if (ch === "\"") {
        if (content[i + 1] === "\"") {
          field += "\"";
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === "\"") {
      inQuotes = true;
    } else if (ch === ",") {
      currentRow.push(field);
      field = "";
    } else if (ch === "\r" || ch === "\n") {
      if (ch === "\r" && content[i + 1] === "\n") i += 1;
      currentRow.push(field);
      field = "";
      if (currentRow.some((cell) => cell.trim() !== "")) {
        rows.push(currentRow);
      }
      currentRow = [];
    } else {
      field += ch;
    }
  }

  if (inQuotes) {
    throw new Error("Malformed CSV: unclosed quoted field.");
  }

  if (field.length > 0 || currentRow.length > 0) {
    currentRow.push(field);
    if (currentRow.some((cell) => cell.trim() !== "")) {
      rows.push(currentRow);
    }
  }

  if (rows.length === 0) return [];
  const headers = rows[0]!.map((h) => h.trim());
  validateV3Headers(headers);
  const records: V3ExportRow[] = [];

  for (let r = 1; r < rows.length; r += 1) {
    const cols = rows[r]!;
    const obj: Record<string, string | null> = {};
    for (let c = 0; c < headers.length; c += 1) {
      const header = headers[c];
      if (!header) continue;
      const val = cols[c];
      obj[header] = val !== undefined && val !== "" ? val : null;
    }
    records.push(obj as V3ExportRow);
  }

  return records;
}

export function collectUnmappedReps(rows: readonly TransformedV3Account[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const r of rows) {
    if (r.warnings.includes("unmapped_rep_name") && r.claimedRepLabel) {
      counts[r.claimedRepLabel] = (counts[r.claimedRepLabel] ?? 0) + 1;
    }
  }
  return counts;
}

export function parseCliArgs(argv: readonly string[]): CliOptions {
  if (argv.includes("--help") || argv.includes("-h")) {
    return {
      workspace: "campus",
      inputPath: "",
      repMapPath: null,
      batchId: null,
      actorUid: null,
      commit: false,
      help: true
    };
  }

  let workspaceRaw: string | null = null;
  let inputPath: string | null = null;
  let repMapPath: string | null = null;
  let batchId: string | null = null;
  let actorUid: string | null = null;
  let commit = false;

  const takeValue = (idx: number, flag: string): string => {
    const val = argv[idx + 1];
    if (!val || val.startsWith("--")) {
      throw new Error(`Missing value for flag ${flag}`);
    }
    return val;
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]!;
    if (arg === "--commit") {
      commit = true;
    } else if (arg === "--dry-run") {
      commit = false;
    } else if (arg === "--workspace") {
      workspaceRaw = takeValue(i, arg);
      i += 1;
    } else if (arg === "--input") {
      inputPath = takeValue(i, arg);
      i += 1;
    } else if (arg === "--rep-map") {
      repMapPath = takeValue(i, arg);
      i += 1;
    } else if (arg === "--batch-id") {
      batchId = takeValue(i, arg);
      i += 1;
    } else if (arg === "--actor-uid") {
      actorUid = takeValue(i, arg);
      i += 1;
    } else {
      throw new Error(`Unknown flag: ${arg}`);
    }
  }

  if (!workspaceRaw) throw new Error("Required flag missing: --workspace <campus|hmw>");
  if (!inputPath) throw new Error("Required flag missing: --input <path.json|path.csv>");

  const workspace = workspaceSchema.parse(workspaceRaw);
  return {
    workspace,
    inputPath,
    repMapPath,
    batchId,
    actorUid,
    commit,
    help: false
  };
}

export function buildDefaultBatchId(workspace: Workspace, now = new Date()): string {
  const datePart = now.toISOString().slice(0, 10);
  return `v3-${workspace}-${datePart}-${crypto.randomUUID().slice(0, 8)}`;
}

export function loadInputFile(filePath: string): V3ExportRow[] {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === ".xlsx" || ext === ".xls") {
    throw new Error(
      "Direct .xlsx parsing is intentionally omitted to keep production deps lean and audit-clean. Export the sheet to .csv or .json first."
    );
  }
  const content = fs.readFileSync(filePath, "utf8");
  if (ext === ".csv") {
    return parseCsvRows(content);
  }
  if (ext === ".json") {
    const parsed: unknown = JSON.parse(content);
    if (!Array.isArray(parsed)) {
      throw new Error("JSON input must be an array of row objects.");
    }
    if (parsed.length > 0) {
      const allKeys = new Set<string>();
      for (const item of parsed) {
        if (!item || typeof item !== "object" || Array.isArray(item)) {
          throw new Error("JSON input must contain only row objects.");
        }
        for (const k of Object.keys(item)) allKeys.add(k);
      }
      validateV3Headers([...allKeys]);
    }
    return parsed as V3ExportRow[];
  }
  throw new Error(`Unsupported file extension '${ext}'. Use .csv or .json.`);
}

export function transformBatch(
  workspace: Workspace,
  rawRows: readonly V3ExportRow[],
  repUidByName: Readonly<Record<string, string>> = {}
): {
  transformed: TransformedV3Account[];
  summary: V3ImportSummary;
  unmappedReps: Record<string, number>;
  withoutLegacyIdCount: number;
} {
  const transformed = rawRows.map((row) => transformV3Row(workspace, row, repUidByName));
  return {
    transformed,
    summary: summarizeV3Import(transformed),
    unmappedReps: collectUnmappedReps(transformed),
    withoutLegacyIdCount: transformed.filter((r) => !r.hadExplicitLegacyId).length
  };
}

const INSERT_ACCOUNT_SQL = `
  INSERT INTO crm_accounts (
    workspace, name, stage, stage_key, legacy_stage, import_batch_id,
    legacy_account_id, legacy_total_contacts, needs_review,
    assigned_rep_uid, claimed_at, last_activity_at, next_callback_at,
    primary_contact_name, primary_contact_role, primary_email,
    primary_phone, phone_normalized, state_region, city,
    pricing_slab, deal_value_inr, channel_partner, disqualified_reason
  ) VALUES (
    $1, $2, $3, $4, $5, $6,
    $7, $8, $9,
    $10, CASE WHEN $10::text IS NOT NULL THEN COALESCE($11::timestamptz, NOW()) ELSE NULL END,
    COALESCE($11::timestamptz, NOW()), $12::timestamptz,
    $13, $14, $15,
    $16, $17, $18, $19,
    $20, $21, $22, $23
  )
  ON CONFLICT (workspace, legacy_account_id) WHERE legacy_account_id IS NOT NULL DO NOTHING
  RETURNING account_id
`;

const INSERT_LEGACY_CALL_NOTE_SQL = `
  INSERT INTO crm_call_logs (
    account_id, workspace, rep_uid, contact_name, phone_dialed,
    provider, direction, channel, outcome, duration_sec,
    notes, next_callback_at, source, idempotency_key, created_at
  ) VALUES (
    $1, $2, $3, $4, $5,
    'manual', 'outbound', 'call', 'legacy_note', 0,
    $6, $7::timestamptz, 'manual', $8, COALESCE($9::timestamptz, NOW())
  )
  ON CONFLICT (idempotency_key) DO NOTHING
  RETURNING id
`;

const INSERT_LEGACY_ACTIVITY_NOTE_SQL = `
  INSERT INTO crm_activity_logs (account_id, workspace, actor_uid, action_type, metadata, created_at)
  VALUES ($1, $2, NULL, 'account.legacy_note_imported', $3::jsonb, COALESCE($4::timestamptz, NOW()))
`;

/**
 * Inserts a transformed batch inside an active PostgreSQL transaction client.
 * - Blocks commit if any unmapped rep names remain.
 * - Verifies every referenced crm_users UID upfront.
 * - Uses explicit or deterministic synthetic legacy_account_id so re-runs never duplicate.
 * - Preserves Latest_Call_Note in crm_call_logs (or crm_activity_logs if no rep/actor UID exists).
 */
export async function loadV3AccountsIntoPg(
  client: QueryClientLike,
  options: {
    workspace: Workspace;
    batchId: string;
    actorUid: string | null;
    rows: readonly TransformedV3Account[];
    summary: V3ImportSummary;
    unmappedReps: Readonly<Record<string, number>>;
    withoutLegacyIdCount: number;
  }
): Promise<LoadReport> {
  const unmappedEntries = Object.entries(options.unmappedReps);
  if (unmappedEntries.length > 0) {
    const formatted = unmappedEntries.map(([name, count]) => `${name} (${count})`).join(", ");
    throw new Error(
      `Commit blocked: unmapped rep name(s) detected: ${formatted}. Map them in --rep-map before running --commit.`
    );
  }

  const referencedUids = new Set<string>();
  if (options.actorUid) referencedUids.add(options.actorUid);
  for (const row of options.rows) {
    if (row.assignedRepUid) referencedUids.add(row.assignedRepUid);
  }

  if (referencedUids.size > 0) {
    const uids = [...referencedUids].sort();
    const res = await client.query<{ uid: string }>(
      `SELECT uid FROM crm_users WHERE uid = ANY($1::text[])`,
      [uids]
    );
    const found = new Set(res.rows.map((r) => r.uid));
    const missing = uids.filter((u) => !found.has(u));
    if (missing.length > 0) {
      throw new Error(
        `Missing referenced crm_users UID(s): ${missing.join(", ")}. Create or map them before running --commit.`
      );
    }
  }

  let insertedCount = 0;
  let skippedExistingCount = 0;
  let callNotesInsertedCount = 0;
  let activityNotesInsertedCount = 0;

  for (const row of options.rows) {
    const params = [
      row.workspace,
      row.name,
      row.stage,
      row.stageKey,
      row.legacyStage,
      options.batchId,
      row.legacyAccountId,
      row.legacyTotalContacts,
      row.needsReview,
      row.assignedRepUid,
      row.lastActivityAt,
      row.nextCallbackAt,
      row.primaryContactName,
      row.primaryContactRole,
      row.primaryEmail,
      row.primaryPhone,
      row.phoneNormalized,
      row.stateRegion,
      row.city,
      row.pricingSlab,
      row.dealValueInr,
      row.channelPartner,
      row.disqualifiedReason
    ];

    const res = await client.query<{ account_id: string }>(INSERT_ACCOUNT_SQL, params);
    const insertedRow = res.rows[0];
    if (!insertedRow) {
      skippedExistingCount += 1;
      continue;
    }

    insertedCount += 1;

    if (row.latestCallNote) {
      const noteRepUid = row.assignedRepUid ?? options.actorUid;
      if (noteRepUid) {
        const noteRes = await client.query<{ id: string }>(INSERT_LEGACY_CALL_NOTE_SQL, [
          insertedRow.account_id,
          row.workspace,
          noteRepUid,
          row.primaryContactName,
          row.primaryPhone,
          row.latestCallNote,
          row.nextCallbackAt,
          `v3note:${row.workspace}:${row.legacyAccountId}`,
          row.lastActivityAt
        ]);
        if (noteRes.rows.length > 0) callNotesInsertedCount += 1;
      } else {
        await client.query(INSERT_LEGACY_ACTIVITY_NOTE_SQL, [
          insertedRow.account_id,
          row.workspace,
          JSON.stringify({
            source: "v3_loader_cli",
            importBatchId: options.batchId,
            notes: row.latestCallNote
          }),
          row.lastActivityAt
        ]);
        activityNotesInsertedCount += 1;
      }
    }
  }

  await client.query(
    `INSERT INTO crm_activity_logs (account_id, workspace, actor_uid, action_type, metadata)
     VALUES (NULL, $1, $2, 'account.batch_imported', $3::jsonb)`,
    [
      options.workspace,
      options.actorUid,
      JSON.stringify({
        source: "v3_loader_cli",
        importBatchId: options.batchId,
        totalRows: options.rows.length,
        insertedCount,
        skippedExistingCount,
        callNotesInsertedCount,
        activityNotesInsertedCount,
        needsReviewCount: options.summary.needsReviewCount,
        withoutLegacyIdCount: options.withoutLegacyIdCount,
        warningCounts: options.summary.warningCounts,
        unmappedRepCount: Object.keys(options.unmappedReps).length
      })
    ]
  );

  return {
    mode: "commit",
    workspace: options.workspace,
    batchId: options.batchId,
    summary: options.summary,
    unmappedReps: { ...options.unmappedReps },
    withoutLegacyIdCount: options.withoutLegacyIdCount,
    insertedCount,
    skippedExistingCount,
    callNotesInsertedCount,
    activityNotesInsertedCount
  };
}

function printUsage(): void {
  console.log(`
AIVI Revenue OS v4.0 — v3.0.2 PostgreSQL Loader CLI (default: --dry-run)

Usage:
  node --env-file=apps/api/.env apps/api/dist/db/import/importV3ToPg.js \\
    --workspace <campus|hmw> --input <file.csv|file.json> [options]

Options:
  --rep-map <file.json>   JSON map of { "Rep Display Name": "firebase_uid" }
  --batch-id <id>         Custom import_batch_id (default: v3-<ws>-<date>-<rand>)
  --actor-uid <uid>       Optional crm_users.uid for the batch audit log row
  --dry-run               Parse and print reconciliation summary only (default)
  --commit                Write rows to PostgreSQL inside one transaction
  --help                  Show this help
`.trim());
}

async function main(): Promise<void> {
  const opts = parseCliArgs(process.argv.slice(2));
  if (opts.help) {
    printUsage();
    return;
  }

  const repMap: Record<string, string> = opts.repMapPath
    ? normalizeRepMap(JSON.parse(fs.readFileSync(opts.repMapPath, "utf8")) as Record<string, unknown>)
    : {};

  const rawRows = loadInputFile(opts.inputPath);
  const batchId = opts.batchId ?? buildDefaultBatchId(opts.workspace);
  const batch = transformBatch(opts.workspace, rawRows, repMap);

  if (!opts.commit) {
    const report: LoadReport = {
      mode: "dry_run",
      workspace: opts.workspace,
      batchId,
      summary: batch.summary,
      unmappedReps: batch.unmappedReps,
      withoutLegacyIdCount: batch.withoutLegacyIdCount,
      insertedCount: 0,
      skippedExistingCount: 0,
      callNotesInsertedCount: 0,
      activityNotesInsertedCount: 0
    };
    console.log(JSON.stringify(report, null, 2));
    console.error("\n[DRY RUN] Zero database writes performed. Re-run with --commit to load.");
    return;
  }

  const { closePool, withTransaction } = await import("../pool.js");
  try {
    const report = await withTransaction((client) =>
      loadV3AccountsIntoPg(client, {
        workspace: opts.workspace,
        batchId,
        actorUid: opts.actorUid,
        rows: batch.transformed,
        summary: batch.summary,
        unmappedReps: batch.unmappedReps,
        withoutLegacyIdCount: batch.withoutLegacyIdCount
      })
    );
    console.log(JSON.stringify(report, null, 2));
  } finally {
    await closePool();
  }
}

const isEntrypoint =
  typeof process.argv[1] === "string" &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isEntrypoint) {
  main().catch((err: unknown) => {
    console.error(`[IMPORT ERROR] ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  });
}
