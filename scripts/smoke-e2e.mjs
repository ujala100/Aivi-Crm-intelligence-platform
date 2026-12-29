import assert from "node:assert/strict";
import crypto from "node:crypto";
import pg from "pg";

/**
 * Live Firebase-authenticated E2E smoke test for local development ONLY.
 *
 * Usage (start PostgreSQL + `npm run dev:api` first):
 *   Option A — email/password (uses VITE_FIREBASE_API_KEY from apps/web/.env):
 *     $env:TEST_EMAIL="you@example.com"; $env:TEST_PASSWORD="..."
 *     node --env-file=apps/api/.env --env-file=apps/web/.env scripts/smoke-e2e.mjs
 *
 *   Option B — existing ID token (never commit or log tokens):
 *     $env:FIREBASE_ID_TOKEN="<real-id-token>"
 *     node --env-file=apps/api/.env scripts/smoke-e2e.mjs
 */

const env = process.env;
const apiBase = (env.API_BASE_URL || "http://127.0.0.1:8010/api/crm").replace(/\/+$/, "");
const dbUrl = env.DATABASE_URL || "";

function assertLocalUrl(label, raw) {
  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    throw new Error(`${label} is missing or invalid.`);
  }
  if (!["127.0.0.1", "localhost"].includes(parsed.hostname)) {
    throw new Error(`${label} must point to 127.0.0.1 or localhost (refusing non-local target).`);
  }
}

assertLocalUrl("DATABASE_URL", dbUrl);
assertLocalUrl("API_BASE_URL", apiBase);

async function getFirebaseIdToken() {
  if (env.FIREBASE_ID_TOKEN?.trim()) {
    return env.FIREBASE_ID_TOKEN.trim();
  }
  const apiKey = env.FIREBASE_WEB_API_KEY || env.FIREBASE_API_KEY || env.VITE_FIREBASE_API_KEY;
  if (!apiKey || !env.TEST_EMAIL || !env.TEST_PASSWORD) {
    throw new Error(
      "Provide either FIREBASE_ID_TOKEN or TEST_EMAIL + TEST_PASSWORD + VITE_FIREBASE_API_KEY."
    );
  }
  const res = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(apiKey)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: env.TEST_EMAIL,
        password: env.TEST_PASSWORD,
        returnSecureToken: true
      })
    }
  );
  const json = await res.json();
  if (!res.ok || !json.idToken) {
    throw new Error(`Firebase sign-in failed: ${json.error?.message ?? res.status}`);
  }
  return json.idToken;
}

async function req(method, path, { token, body, headers = {} } = {}) {
  const res = await fetch(`${apiBase}${path}`, {
    method,
    headers: {
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {})
  });
  const json = await res.json().catch(() => null);
  return { status: res.status, json };
}

const pass = (name, detail = "") => console.log(`[PASS] ${name}${detail ? ` — ${detail}` : ""}`);

const token = await getFirebaseIdToken();
const db = new pg.Client({ connectionString: dbUrl });
await db.connect();

let createdAccountId = null;
let createdAttendanceToday = false;
let userUid = null;
let dateIst = null;

try {
  // 1. Public health
  const health = await req("GET", "/health");
  assert.equal(health.status, 200);
  assert.equal(health.json?.data?.db, "connected");
  pass("GET /health", "db=connected");

  // 2. Unauthenticated guard
  const unauth = await req("GET", "/me");
  assert.equal(unauth.status, 401);
  pass("GET /me (unauthenticated)", "401 UNAUTHORIZED");

  // 3. Authenticated /me
  const me = await req("GET", "/me", { token });
  assert.equal(me.status, 200, `Expected 200 on /me, got ${me.status} (${me.json?.error?.message ?? ""})`);
  userUid = me.json?.data?.user?.uid;
  assert.ok(userUid, "Expected uid in /me response");
  pass("GET /me (real Firebase JWT)", `role=${me.json.data.user.role}`);

  // 4. Create synthetic account (Campus)
  const uniquePhone = `98${String(Date.now()).slice(-8)}`;
  const created = await req("POST", "/accounts", {
    token,
    body: {
      workspace: "campus",
      name: `Smoke Test College ${Date.now()}`,
      primary_contact_name: "Smoke TPO",
      primary_phone: uniquePhone,
      pricing_slab: "pro_flagship",
      deal_value_inr: 249999
    }
  });
  assert.equal(created.status, 201, `POST /accounts failed: ${created.status}`);
  createdAccountId = Number(created.json.data.account.account_id);
  assert.equal(created.json.data.account.version, 1);
  assert.equal(created.json.data.account.stage, 1);
  pass("POST /accounts", `account_id=${createdAccountId}, version=1`);

  // 5. Optimistic lock PATCH (version 1 -> 2, stale 1 -> 409)
  const patchOk = await req("PATCH", `/accounts/${createdAccountId}`, {
    token,
    body: { version: 1, city: "Lucknow" }
  });
  assert.equal(patchOk.status, 200);
  assert.equal(patchOk.json.data.account.version, 2);

  const patchStale = await req("PATCH", `/accounts/${createdAccountId}`, {
    token,
    body: { version: 1, city: "Stale" }
  });
  assert.equal(patchStale.status, 409);
  assert.equal(patchStale.json?.error?.code, "VERSION_CONFLICT");
  pass("PATCH /accounts/:id optimistic lock", "v1->v2 OK, stale v1->409");

  // 6. Live HTTP 2-request FOR UPDATE claim race (expected: one 200, one 409)
  const [t1, t2] = await Promise.all([
    req("POST", `/accounts/${createdAccountId}/transition`, {
      token,
      body: { version: 2, to_stage: 2, note: "smoke race 1" }
    }),
    req("POST", `/accounts/${createdAccountId}/transition`, {
      token,
      body: { version: 2, to_stage: 2, note: "smoke race 2" }
    })
  ]);
  const statuses = [t1.status, t2.status].sort((a, b) => a - b);
  assert.deepEqual(statuses, [200, 409], `Expected [200, 409] race result, got ${JSON.stringify(statuses)}`);
  pass("POST /accounts/:id/transition FOR UPDATE race", `[${statuses.join(", ")}]`);

  // 7. Immutable call log + Idempotency-Key retry
  const idemKey = `smoke_${crypto.randomUUID()}`;
  const callBody = { channel: "call", direction: "outbound", outcome: "connected", duration_sec: 35, notes: "smoke test" };
  const call1 = await req("POST", `/accounts/${createdAccountId}/calls`, {
    token,
    headers: { "Idempotency-Key": idemKey },
    body: callBody
  });
  const call2 = await req("POST", `/accounts/${createdAccountId}/calls`, {
    token,
    headers: { "Idempotency-Key": idemKey },
    body: callBody
  });
  assert.equal(call1.status, 201);
  assert.equal(call2.status, 200);
  assert.equal(call2.json?.data?.duplicate, true);
  pass("POST /accounts/:id/calls idempotency", "201 then 200 duplicate=true");

  // 8. Analytics summary (RBAC + Stage-0 rollups)
  const analytics = await req("GET", "/analytics/summary?workspace=campus", { token });
  assert.equal(analytics.status, 200);
  assert.equal(typeof analytics.json.data.openPipelineInr, "number");
  assert.equal(typeof analytics.json.data.poolToWinRate, "number");
  pass("GET /analytics/summary?workspace=campus", `openPipelineInr=${analytics.json.data.openPipelineInr}`);

  // 9. Attendance today / sign-in / heartbeat
  const attToday = await req("GET", "/attendance/today", { token });
  assert.equal(attToday.status, 200);
  dateIst = attToday.json.data.date_ist;
  const hadAttendance = attToday.json.data.attendance !== null;

  const signIn = await req("POST", "/attendance/sign-in", { token });
  assert.ok([200, 201].includes(signIn.status), `Unexpected sign-in status ${signIn.status}`);
  if (signIn.status === 201 && !hadAttendance) createdAttendanceToday = true;

  if (!signIn.json.data.attendance.sign_out_at) {
    const hb = await req("POST", "/attendance/heartbeat", { token });
    assert.equal(hb.status, 200);
    pass("Attendance sign-in + heartbeat", `status=${hb.json.data.attendance.status}`);
  } else {
    pass("Attendance sign-in (already signed out today)", "heartbeat skipped");
  }

  // 10. Soft delete (archived_at) — requires admin/super_admin
  const del = await req("DELETE", `/accounts/${createdAccountId}`, { token });
  if (me.json.data.user.role === "associate") {
    assert.equal(del.status, 403);
    pass("DELETE /accounts/:id (associate blocked)", "403 FORBIDDEN");
  } else {
    assert.equal(del.status, 200);
    const afterDel = await req("GET", `/accounts/${createdAccountId}`, { token });
    assert.equal(afterDel.status, 404);
    pass("DELETE /accounts/:id soft delete", "200 then GET->404");
  }

  console.log("\nALL LIVE FIREBASE E2E SMOKE CHECKS PASSED");
} finally {
  if (createdAccountId !== null) {
    await db.query("DELETE FROM crm_call_logs WHERE account_id = $1", [createdAccountId]);
    await db.query("DELETE FROM crm_activity_logs WHERE account_id = $1", [createdAccountId]);
    await db.query("DELETE FROM crm_accounts WHERE account_id = $1", [createdAccountId]);
  }
  if (createdAttendanceToday && userUid && dateIst) {
    await db.query("DELETE FROM crm_attendance WHERE uid = $1 AND date_ist = $2::date", [userUid, dateIst]);
  }
  await db.end();
}
