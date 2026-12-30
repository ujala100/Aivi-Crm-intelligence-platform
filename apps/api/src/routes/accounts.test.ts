import assert from "node:assert/strict";
import test, { after, before, beforeEach, mock } from "node:test";
import express from "express";
import { generateKeyPair, SignJWT } from "jose";
import pg from "pg";
import type { UserRole } from "@aivi/shared";
import { createFirebaseAuth, requireFirebaseAuth } from "../middleware/authJwt.js";
import { errorHandler } from "../middleware/errorHandler.js";
import { accountsRouter } from "./accounts.js";
import { callsRouter } from "./calls.js";
import { analyticsRouter } from "./analytics.js";

// Exercise all three routers against the same identity and SQL fixtures.
// These are HTTP tests with a mocked pg driver, not PostgreSQL integration tests.
const user = {
  uid: "rep", role: "admin" as UserRole, assigned_products: ["campus"],
  is_active: true, email: "rep@example.invalid", full_name: "Rep"
};
const account = {
  account_id: "1", workspace: "hmw", assigned_rep_uid: null as string | null,
  stage: 1, version: 1, phone_normalized: "919876543210", linkedin_url: null,
  archived_at: null as Date | null
};
const statements: { sql: string; params: unknown[] }[] = [];
let target = { ...user, uid: "target" };
let claimObservation = false;
let claimProof = false;
let collision = false;
let equivalent = false;
let url: string;
let token: string;
let close: () => void;

async function query(text: string, params: unknown[] = []) {
  const sql = text.trim().replace(/\s+/g, " ");
  statements.push({ sql, params });
  let rows: unknown[] = [];
  if (sql.includes("FROM crm_users")) rows = [target];
  else if (sql.startsWith("SELECT 1 FROM crm_activity_logs")) rows = claimProof ? [{}] : [];
  else if (sql.endsWith("AND stage = 1 AND assigned_rep_uid IS NULL")) {
    rows = claimObservation ? [{ ...account, stage: 1, assigned_rep_uid: null, version: 1 }] : [];
  } else if (sql.startsWith("INSERT INTO crm_call_logs") && collision) rows = [];
  else if (sql.startsWith("SELECT * FROM crm_call_logs WHERE idempotency_key")) rows = equivalent ? [{ id: "7" }] : [];
  else if (sql.includes("GROUP BY stage")) {
    rows = [{ stage: 1, count: "1", total_value_inr: params[0] === "campus" ? "100" : "250" }];
  } else if (sql.includes("FROM crm_accounts") && sql.includes("account_id = ANY")) {
    rows = [{ ...account, workspace: "campus", account_id: "2" }, ...(account.archived_at ? [] : [account])];
  } else if (sql.includes("FROM crm_accounts WHERE account_id = $1 AND archived_at IS NULL FOR UPDATE")) {
    rows = account.archived_at ? [] : [account];
  } else if (sql.includes("FROM crm_accounts WHERE account_id =") || sql.includes("RETURNING")) {
    rows = [account];
  }
  return { rows, rowCount: rows.length };
}

before(async () => {
  process.env.DATABASE_URL = "postgres://test:test@127.0.0.1:5432/test";
  process.env.FIREBASE_PROJECT_ID = "test";
  process.env.CONFIG_ENCRYPTION_KEY = Buffer.alloc(32).toString("base64");
  mock.method(pg.Pool.prototype as any, "query", query);
  mock.method(pg.Pool.prototype as any, "connect", async () => ({ query, release() {} }));

  const { publicKey, privateKey } = await generateKeyPair("RS256");
  const now = Math.floor(Date.now() / 1000);
  token = await new SignJWT({
    sub: "rep", iss: "https://securetoken.google.com/test", aud: "test",
    iat: now, auth_time: now, exp: now + 600, role: "super_admin", assignedProducts: ["hmw"]
  }).setProtectedHeader({ alg: "RS256", kid: "local" }).sign(privateKey);
  const auth = createFirebaseAuth(() => "test", async () => publicKey, async () => user);
  for (const router of [accountsRouter, callsRouter, analyticsRouter]) {
    // Keep the real authentication flow with a local signing key and user lookup.
    const layer = router.stack[0]!;
    assert.equal(layer.handle, requireFirebaseAuth);
    mock.method(layer, "handle", auth);
  }
  const app = express();
  app.use(express.json());
  app.use("/accounts/:id/calls", callsRouter);
  app.use("/accounts", accountsRouter);
  app.use("/analytics", analyticsRouter);
  app.use(errorHandler);
  const server = app.listen(0, "127.0.0.1");
  await new Promise(resolve => server.once("listening", resolve));
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  url = "http://127.0.0.1:" + address.port;
  close = () => { server.closeAllConnections(); server.close(); };
});

after(() => { close?.(); mock.restoreAll(); });
beforeEach(() => {
  Object.assign(user, { role: "admin", assigned_products: ["campus"], is_active: true, uid: "rep" });
  target = { ...user, uid: "target", role: "associate", assigned_products: ["campus", "hmw"] };
  claimObservation = claimProof = collision = equivalent = false;
  Object.assign(account, { version: 1, workspace: "hmw", assigned_rep_uid: null, stage: 1, archived_at: null });
});

async function request(method: string, path: string, body?: object, authenticated = true, key?: string) {
  statements.length = 0;
  return fetch(url + path, {
    method, headers: {
      ...(key ? { "idempotency-key": key } : {}),
      "content-type": "application/json", "x-role": "super_admin",
      ...(authenticated ? { authorization: "Bearer " + token } : {})
    },
    body: body && JSON.stringify(body)
  });
}

const routes: [string, string, object?][] = [
  ["GET", "/accounts/stage-counts?workspace=hmw"],
  ["GET", "/accounts/export?workspace=hmw"],
  ["POST", "/accounts/import", { workspace: "hmw", rows: [{ name: "School" }] }],
  ["POST", "/accounts/bulk-assign", { account_ids: [2, 1], assigned_rep_uid: "target" }],
  ["POST", "/accounts/reclaim", { workspace: "hmw" }],
  ["GET", "/accounts?workspace=hmw"],
  ["POST", "/accounts", { workspace: "hmw", name: "School" }],
  ["GET", "/accounts/1?workspace=campus"],
  ["PATCH", "/accounts/1", { workspace: "campus", name: "School", version: 1 }],
  ["DELETE", "/accounts/1?workspace=campus"],
  ["GET", "/accounts/1/activity?workspace=campus"],
  ["POST", "/accounts/1/transition", { workspace: "campus", version: 1, to_stage: 2 }],
  ["GET", "/accounts/1/calls?workspace=campus"],
  ["POST", "/accounts/1/calls", { workspace: "campus", outcome: "answered" }],
  ["GET", "/analytics/summary?workspace=hmw"]
];

for (const [method, path, body] of routes) {
  test(method + " " + path + " enforces workspace scope", async () => {
    // A matching entry followed by an invalid entry catches regressions to includes().
    for (const products of [["campus"], [], ["hmw", "campus", "invalid"]]) {
      user.assigned_products = products;
      const response = await request(method, path, body);
      assert.equal(response.status, 403);
      assert.equal((await response.json()).error.code, "FORBIDDEN");
      const sql = statements.map(s => s.sql);
      assert.ok(!sql.includes("COMMIT"));
      assert.ok(!sql.some(q => /crm_(call|activity)_logs/.test(q)));
      if (method !== "GET" && (path.startsWith("/accounts/1") || path.endsWith("/bulk-assign"))) {
        assert.equal(sql[0], "BEGIN");
        assert.equal(sql.at(-1), "ROLLBACK");
      }
      if (method === "DELETE") {
        assert.ok(sql.some(q => q.startsWith("SELECT account_id, workspace, stage FROM crm_accounts") && q.includes("FOR UPDATE")));
        assert.ok(!sql.some(q => q.startsWith("UPDATE crm_accounts")));
        assert.equal(sql.at(-1), "ROLLBACK");
      } else {
        assert.ok(!sql.some(q => /^(INSERT|UPDATE|DELETE)/.test(q)));
      }
      if (path.endsWith("/bulk-assign")) {
        assert.ok(sql.some(q => q.includes("FOR UPDATE")));
        assert.equal(sql.at(-1), "ROLLBACK");
      }
      if (path.includes("workspace=hmw") || ["/accounts/import", "/accounts/reclaim", "/accounts"].includes(path)) {
        assert.equal(sql.length, 0);
      }
    }
    user.assigned_products = ["campus", "hmw"];
    const allowed = await request(method, path, body);
    assert.ok(allowed.ok, await allowed.text());
    if (method !== "GET") {
      assert.equal(statements[0]?.sql, "BEGIN");
      assert.equal(statements.at(-1)?.sql, "COMMIT");
      if (method === "DELETE") {
        const sql = statements.map(s => s.sql);
        const lockIndex = sql.findIndex(q => q.startsWith("SELECT account_id, workspace, stage FROM crm_accounts") && q.includes("FOR UPDATE"));
        const updateIndex = sql.findIndex(q => q.startsWith("UPDATE crm_accounts"));
        const auditIndex = sql.findIndex(q => q.startsWith("INSERT INTO crm_activity_logs"));
        assert.ok(lockIndex >= 0 && updateIndex > lockIndex && auditIndex > updateIndex);
      }
    }
  });
}

for (const [label, role, workspace, owner, stage, version, expected] of [
  ["unassigned outside pool", "associate", "campus", null, 2, 1, 403],
  ["unassigned outside pool stale", "associate", "campus", null, 2, 2, 403],
  ["foreign", "associate", "campus", "other", 2, 1, 403],
  ["foreign stale", "associate", "campus", "other", 2, 2, 403],
  ["already assigned Stage 1", "associate", "campus", "other", 1, 1, 403],
  ["owned", "associate", "campus", "rep", 2, 1, 200],
  ["owned stale", "associate", "campus", "rep", 2, 2, 409],
  ["open pool", "associate", "campus", null, 1, 1, 200],
  ["owned outside workspace", "associate", "hmw", "rep", 2, 1, 403],
  ["assigned admin", "admin", "campus", null, 2, 1, 200],
  ["outside admin", "admin", "hmw", null, 2, 2, 403],
  ["global super admin", "super_admin", "hmw", "other", 2, 1, 200],
  ["archived", "super_admin", "campus", null, 2, 1, 404]
] as const) {
  test("locked transition: " + label, async () => {
    user.role = role;
    Object.assign(account, { workspace, assigned_rep_uid: owner, stage });
    if (expected === 404) account.archived_at = new Date();
    const response = await request("POST", "/accounts/1/transition", { version, to_stage: stage + 1 });
    assert.equal(response.status, expected);
    const sql = statements.map(s => s.sql).filter(q => !q.endsWith("AND stage = 1 AND assigned_rep_uid IS NULL"));
    assert.equal(sql[0], "BEGIN");
    assert.match(sql[1]!, /^SELECT .*assigned_rep_uid.*FROM crm_accounts WHERE account_id = \$1 AND archived_at IS NULL FOR UPDATE$/);
    assert.match(sql[1]!.split(" FROM ")[0]!, /\barchived_at\b/);
    if (expected !== 200) {
      assert.deepEqual(sql.slice(2), ["ROLLBACK"]);
      const { error } = await response.json();
      if (expected === 403) {
        assert.equal(error.code, "FORBIDDEN");
        assert.equal(error.details, undefined);
        assert.doesNotMatch(error.message, /version|campus|hmw|other/i);
      } else if (expected === 409) assert.equal(error.code, "VERSION_CONFLICT");
      return;
    }
    assert.match(sql[2]!, /^UPDATE crm_accounts/);
    assert.match(sql[3]!, /^INSERT INTO crm_activity_logs/);
    assert.equal(sql[4], "COMMIT");
    if (stage === 1) assert.deepEqual(statements.find(s => s.sql.startsWith("UPDATE crm_accounts"))!.params.slice(2, 4), ["rep", true]);
  });
}

test("repeat archive preserves 404 without issuing an UPDATE", async () => {
  user.assigned_products = ["hmw"];
  account.archived_at = new Date();
  const response = await request("DELETE", "/accounts/1");
  assert.equal(response.status, 404);
  assert.equal((await response.json()).error.code, "NOT_FOUND");
  const sql = statements.map(s => s.sql);
  assert.ok(sql.some(q => q.startsWith("SELECT account_id, workspace, stage FROM crm_accounts") && q.includes("FOR UPDATE")));
  assert.ok(!sql.some(q => q.startsWith("UPDATE crm_accounts")));
  assert.equal(sql.at(-1), "ROLLBACK");
});

test("collections bind workspace and archive filters even for administrators", async () => {
  for (const role of ["admin", "super_admin", "associate"] as const) {
    user.role = role;
    user.assigned_products = role === "super_admin" ? [] : ["campus", "hmw"];
    for (const workspace of ["campus", "hmw"]) {
      for (const path of ["/accounts", "/accounts/stage-counts", "/analytics/summary", "/accounts/export"]) {
        const result = await request("GET", path + "?workspace=" + workspace);
        if (role === "associate" && path.endsWith("export")) {
          assert.equal(result.status, 403);
          assert.equal(statements.length, 0);
          continue;
        }
        assert.equal(result.status, 200);
        assert.equal(statements.length, path === "/accounts" ? 2 : 1);
        for (const { sql, params } of statements) {
          assert.ok(sql.includes("WHERE workspace = $1 AND archived_at IS NULL"), sql);
          assert.equal(params[0], workspace);
          const scope = "(assigned_rep_uid = $2 OR (stage = 1 AND assigned_rep_uid IS NULL))";
          assert.equal(sql.includes(scope), role === "associate", sql);
          if (role === "associate") assert.equal(params[1], user.uid);
        }
        if (path === "/analytics/summary") {
          const { data } = await result.json();
          assert.equal(data.workspace, workspace);
          assert.equal(data.openPipelineInr, workspace === "campus" ? 100 : 250);
        }
      }
    }
  }
});

test("HMW-only admin cannot access Campus including default analytics", async () => {
  user.assigned_products = ["hmw"];
  account.workspace = "campus";
  for (const path of ["/accounts?workspace=campus", "/accounts/1/calls", "/analytics/summary"]) {
    assert.equal((await request("GET", path)).status, 403);
  }
  assert.equal((await request("GET", "/analytics/summary?workspace=hmw")).status, 200);
});

test("associate workspace, ownership and Stage 1 open pool checks compose", async () => {
  user.role = "associate";
  for (const path of ["/accounts/1", "/accounts/1/calls"]) {
    for (const [workspace, owner, stage, status] of [
      ["hmw", "rep", 2, 403], ["campus", "rep", 2, 200], ["campus", "other", 1, 403],
      ["campus", null, 1, 200], ["campus", null, 2, 403]
    ] as const) {
      Object.assign(account, { workspace, assigned_rep_uid: owner, stage });
      assert.equal((await request("GET", path)).status, status);
    }
  }
  assert.equal((await request("GET", "/analytics/summary?workspace=hmw")).status, 403);
  assert.equal(statements.length, 0);
});

test("unknown query and persisted workspaces fail closed even for super admins", async () => {
  user.role = "super_admin";
  account.workspace = "unknown";
  for (const path of ["/accounts", "/analytics/summary"]) {
    assert.equal((await request("GET", path + "?workspace=unknown")).status, 422);
    assert.equal(statements.length, 0);
  }
  for (const path of ["/accounts/1", "/accounts/1/calls"]) {
    assert.equal((await request("GET", path)).status, 403);
  }
});

test("missing credentials and inactive users cannot reach business queries", async () => {
  user.is_active = false;
  for (const path of ["/accounts?workspace=campus", "/accounts/1/calls", "/analytics/summary"]) {
    assert.equal((await request("GET", path, undefined, false)).status, 401);
    assert.equal(statements.length, 0);
    assert.equal((await request("GET", path)).status, 403);
    assert.equal(statements.length, 0);
  }
});

test("invalid server-side UID cannot gain workspace access from token claims", async () => {
  user.uid = " ";
  assert.equal((await request("GET", "/analytics/summary")).status, 403);
  assert.equal(statements.length, 0);
});

for (const [label, role, products, active, archived, status] of [
  ["eligible", "associate", ["campus", "hmw"], true, false, 200],
  ["mixed workspaces", "associate", ["campus"], true, false, 422],
  ["malformed", "associate", ["campus", "hmw", "invalid"], true, false, 422],
  ["inactive", "associate", ["campus", "hmw"], false, false, 422],
  ["administrator", "admin", ["campus", "hmw"], true, false, 422],
  ["archived", "associate", ["campus", "hmw"], true, true, 404]
] as const) {
  test("bulk eligibility: " + label, async () => {
    user.role = "super_admin";
    Object.assign(target, { role, assigned_products: products, is_active: active });
    if (archived) account.archived_at = new Date();
    const r = await request("POST", "/accounts/bulk-assign", { account_ids: [2,1], assigned_rep_uid: "target" });
    assert.equal(r.status, status);
    assert.equal(statements.filter(q => q.sql.startsWith("UPDATE ")).length, status === 200 ? 1 : 0);
    assert.equal(statements.filter(q => q.sql.startsWith("INSERT INTO crm_activity_logs")).length, status === 200 ? 2 : 0);
    assert.equal(statements.at(-1)?.sql, status === 200 ? "COMMIT" : "ROLLBACK");
  });
}

test("manual call collision requires an authorized matching persisted payload", async () => {
  user.role = "associate";
  collision = true;
  const replay = () => request("POST", "/accounts/1/calls", { outcome: "connected" }, true, "retry");
  assert.equal((await replay()).status, 403);
  assert.ok(!statements.some(s => s.sql.includes("crm_call_logs")));
  account.workspace = "campus";
  const conflict = await replay();
  assert.equal(conflict.status, 409);
  assert.equal((await conflict.json()).error.code, "IDEMPOTENCY_CONFLICT");
  assert.ok(statements.some(q => q.sql.includes("ON CONFLICT (idempotency_key) DO NOTHING")));
  const match = statements.find(q => q.sql.includes("WHERE idempotency_key"))!;
  assert.equal(match.params.length, 13);
  for (const col of ["account_id","workspace","rep_uid","contact_name","phone_dialed","direction","channel",
    "outcome","duration_sec","recording_url","notes","next_callback_at"]) assert.ok(match.sql.includes(col));
  assert.equal(statements.at(-1)?.sql, "ROLLBACK");
  equivalent = true;
  assert.equal((await (await replay()).json()).data.duplicate, true);
  assert.ok(!statements.some(s => s.sql.startsWith("UPDATE")));
});

test("claim conflict needs both observed eligibility and matching claim evidence", async () => {
  user.role = "associate";
  Object.assign(account, { workspace: "campus", stage: 2, assigned_rep_uid: "other", version: 2 });
  for (const [seen, proof, version, status] of [[false,true,1,403],[true,false,1,403],[true,true,2,403],[true,true,1,409]] as const) {
    claimObservation = seen;
    claimProof = proof;
    const res = await request("POST", "/accounts/1/transition", { version, to_stage: 2 });
    assert.equal(res.status, status);
    const { error } = await res.json();
    assert.equal(error.code, status === 409 ? "STAGE_CLAIM_CONFLICT" : "FORBIDDEN");
    assert.equal(error.details, undefined);
    assert.equal(statements.at(-1)?.sql, "ROLLBACK");
    assert.ok(!statements.some(q => /^(UPDATE|INSERT)/.test(q.sql)));
  }
});

test("associate duplicate suggestions use persisted ownership and open pool scope", async () => {
  user.role = "associate";
  const res = await request("POST", "/accounts", { workspace: "campus", name: "School", primary_phone: "9999999999" });
  assert.equal(res.status, 201);
  const dup = statements.find(q => q.sql.includes("phone_normalized = $2"))!;
  assert.ok(dup.sql.includes("(assigned_rep_uid = $4 OR (stage = 1 AND assigned_rep_uid IS NULL))"));
  assert.equal(dup.params[3], "rep");
});

test("related history is pinned to the locked account and workspace", async () => {
  account.workspace = "campus";
  for (const path of ["/accounts/1", "/accounts/1/activity", "/accounts/1/calls"]) {
    assert.equal((await request("GET", path)).status, 200);
    assert.ok(statements[1]?.sql.endsWith("FOR SHARE"));
    const logs = statements.filter(s => /FROM crm_(activity|call)_logs/.test(s.sql));
    assert.equal(logs.length, path === "/accounts/1" ? 2 : 1);
    for (const q of logs) {
      assert.ok(q.sql.includes("WHERE account_id = $1 AND workspace = $2"));
      assert.deepEqual(q.params, [1, "campus"]);
    }
    assert.equal(statements.at(-1)?.sql, "COMMIT");
  }
});

test("oversized call key cannot silently disable retry protection", async () => {
  const r = await request("POST", "/accounts/1/calls", { outcome: "connected" }, true, "x".repeat(201));
  assert.equal(r.status, 422);
  assert.equal(statements.length, 0);
});
