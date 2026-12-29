import assert from "node:assert/strict";
import crypto from "node:crypto";
import type { AddressInfo } from "node:net";
import test, { after, before, beforeEach, mock } from "node:test";
import pg from "pg";

const masterKey = crypto.randomBytes(32).toString("base64");
process.env.DATABASE_URL = "postgres://test:test@127.0.0.1:5432/test";
process.env.CONFIG_ENCRYPTION_KEY = masterKey;
process.env.FIREBASE_PROJECT_ID = "test-project";
process.env.WEBHOOK_REPLAY_WINDOW_SEC = "300";

const secret = "test-webhook-secret-0123456789abcdef";
const claimed = new Set<string>();
let callLogs = 0;
let matchedAccounts = 1;
let url = "";
let close = () => {};

before(async () => {
  const { encryptSecret } = await import("../services/cryptoSecrets.js");
  const envelope = encryptSecret(secret, masterKey, "dialer.webhook_secret");

  const query = async (sql: string, values: unknown[] = []) => {
    let rows: unknown[] = [];
    if (sql.includes("FROM crm_config")) rows = [{ config_value: envelope }];
    else if (sql.includes("INSERT INTO crm_webhook_logs") && sql.includes("DO UPDATE")) {
      const key = String(values[3]);
      rows = claimed.has(key) ? [] : [{ id: 1 }];
      claimed.add(key);
    } else if (sql.includes("FROM crm_accounts")) {
      rows = Array.from({ length: matchedAccounts }, () => ({ account_id: "1", workspace: "campus" }));
    } else if (sql.includes("FROM crm_users")) rows = [{ uid: "rep-1" }];
    else if (sql.includes("INSERT INTO crm_call_logs")) {
      callLogs++;
      rows = [{ id: 1 }];
    }
    return { rows, rowCount: rows.length };
  };
  mock.method(pg.Pool.prototype as any, "query", query);
  mock.method(pg.Pool.prototype as any, "connect", async () => ({ query, release() {} }));

  const { createApp } = await import("../app.js");
  const server = createApp().listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/crm/webhooks/dialer`;
  close = () => {
    server.closeAllConnections();
    server.close();
  };
});

after(() => {
  close();
  mock.restoreAll();
});

beforeEach(() => {
  claimed.clear();
  callLogs = 0;
  matchedAccounts = 1;
});

async function send(options: { key?: string; ageSec?: number } = {}) {
  const body = JSON.stringify({
    provider: "custom", event_type: "call.completed", external_call_id: "call-1",
    rep_uid: "agent-1", to_phone: "+919123456789", direction: "outbound",
    status: "answered", duration_sec: 60, timestamp: new Date().toISOString()
  });
  const ts = String(Math.floor(Date.now() / 1000) - (options.ageSec ?? 0));
  const signature = crypto.createHmac("sha256", options.key ?? secret).update(`${ts}.${body}`).digest("hex");
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-AIVI-Timestamp": ts, "X-AIVI-Signature": signature },
    body
  });
  const json = (await res.json()) as { data?: { status: string } };
  return { status: res.status, result: json.data?.status };
}

test("webhook rejects a bad signature without claiming the event", async () => {
  assert.equal((await send({ key: "wrong" })).status, 401);
  assert.equal(claimed.size, 0);
  assert.equal(callLogs, 0);
});

test("webhook rejects an old timestamp", async () => {
  assert.equal((await send({ ageSec: 3600 })).status, 401);
  assert.equal(callLogs, 0);
});

test("webhook counts a repeated event once", async () => {
  assert.deepEqual(await send(), { status: 200, result: "processed" });
  assert.deepEqual(await send(), { status: 200, result: "duplicate" });
  assert.equal(callLogs, 1);
});

test("webhook sends an unmatched number to triage", async () => {
  matchedAccounts = 0;
  assert.deepEqual(await send(), { status: 200, result: "needs_triage" });
  assert.equal(callLogs, 0);
});
