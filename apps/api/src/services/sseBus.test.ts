import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import test, { afterEach, beforeEach, mock } from "node:test";
import type { Response } from "express";
import pg from "pg";
import { broadcastSseEvent, consumeSseTicket, issueSseTicket, registerSseClient } from "./sseBus.js";

let actor = { uid: "rep", role: "associate", assigned_products: ["campus"], is_active: true };
let lead = { workspace: "campus", stage: 2, assigned_rep_uid: "rep" as string | null, version: 2, archived_at: null as Date | null };
let now = 1000;
let refresh: () => Promise<void>;
let ping: () => void;
let lookupMs = 0;
let unavailable = false;
const sinks: EventEmitter[] = [];
function sink() {
  const messages: string[] = [];
  const res = Object.assign(new EventEmitter(), {
    setHeader() {}, writableEnded: false,
    end() { this.writableEnded = true; },
    write(s: string) { if (s.startsWith("event:")) messages.push(s); }
  });
  sinks.push(res);
  return { res, messages, connect: () => registerSseClient("rep", res as unknown as Response) };
}
beforeEach(() => {
  actor = { uid: "rep", role: "associate", assigned_products: ["campus"], is_active: true };
  lead = { workspace: "campus", stage: 2, assigned_rep_uid: "rep", version: 2, archived_at: null };
  now = 1000;
  unavailable = false;
  lookupMs = 0;
  process.env.DATABASE_URL = "postgres://test:test@127.0.0.1:5432/test";
  process.env.FIREBASE_PROJECT_ID = "test";
  process.env.CONFIG_ENCRYPTION_KEY = Buffer.alloc(32).toString("base64");
  mock.method(Date, "now", () => now);
  mock.method(pg.Pool.prototype, "query", async (sql: string) => {
    if (unavailable) throw Error("offline");
    if (sql.includes("FROM crm_users")) now += lookupMs;
    return { rows: [sql.includes("FROM crm_users") ? { ...actor } : { ...lead }] };
  });
  const schedule = globalThis.setInterval;
  mock.method(globalThis, "setInterval", (fn: () => Promise<void>, ms: number) => {
    if (ms === 15000) refresh = fn;
    else {
      assert.equal(ms, 25000);
      ping = fn;
    }
    return schedule(() => {}, 60000);
  });
});
afterEach(() => {
  for (const res of sinks.splice(0)) res.emit("close");
  mock.restoreAll();
});
const stage = () => broadcastSseEvent({ type: "account.stage_changed", workspace: "campus",
  accountId: 1, fromStage: 2, toStage: 1, assignedRepUid: lead.assigned_rep_uid, version: 2, timestamp: "now" });
const call = () => broadcastSseEvent({ type: "call.logged", workspace: "campus", accountId: 1,
  repUid: "rep", source: "manual", durationSec: 5, timestamp: "now" });

test("ticket is single use, expires, and cannot preserve stale authority", async () => {
  const token = issueSseTicket(actor.uid);
  actor.is_active = false;
  const id = consumeSseTicket(token)!;
  assert.equal(id.uid, actor.uid);
  assert.equal(consumeSseTicket(token), null);
  await assert.rejects(registerSseClient(id.uid, sink().res as unknown as Response));
  const expired = issueSseTicket(actor.uid);
  now += 30000;
  assert.equal(consumeSseTicket(expired), null);
});
test("invalid CRM role, workspace data and mismatched UID fail closed", async () => {
  for (const bad of [{role:"unknown"}, {assigned_products:["campus","bad"]}, {uid:"other"}]) {
    const saved = actor;
    actor = { ...actor, ...bad };
    await assert.rejects(sink().connect());
    actor = saved;
  }
});
test("assigned Stage 1, unassigned later stages and stale events are isolated", async () => {
  const a = sink();
  await a.connect();
  lead.stage = 1;
  lead.assigned_rep_uid = "other";
  await stage(); await call();
  lead.assigned_rep_uid = null;
  lead.stage = 3;
  await call();
  await broadcastSseEvent({ type: "account.stage_changed", workspace: "campus", accountId: 1,
    fromStage: 2, toStage: 3, assignedRepUid: null, version: 2, timestamp: "now" });
  assert.equal(a.messages.length, 0);
  lead.stage = 1;
  await stage(); await call();
  lead.version++;
  await stage();
  lead.archived_at = new Date();
  await call();
  assert.equal(a.messages.length, 2);
});
test("admin workspace restrictions and super administrator scope", async () => {
  actor.role = "admin";
  actor.assigned_products = ["hmw"];
  const a = sink();
  await a.connect();
  actor.role = "super_admin";
  const root = sink();
  await root.connect();
  await call();
  assert.equal(a.messages.length, 0);
  assert.equal(root.messages.length, 1);
});
test("slow identity lookups renew before the first heartbeat without extending stale access", async () => {
  const a = sink();
  lookupMs = 6000;
  await a.connect();
  now += 15000;
  await refresh();
  now += 4000;
  ping();
  await call();
  assert.equal(a.messages.length, 1);
  now += 20000;
  await refresh();
  assert.ok(a.res.writableEnded);
});
test("renewal revokes workspace access and disconnects inactive users", async () => {
  const a = sink();
  await a.connect(); await call();
  actor.assigned_products = [];
  now += 25000;
  await refresh(); await call();
  assert.equal(a.messages.length, 1);
  actor.is_active = false;
  await refresh();
  assert.ok(a.res.writableEnded);
});
test("failed lookups and overdue refresh never allow delivery", async () => {
  const a = sink();
  await a.connect();
  unavailable = true;
  await call(); await refresh();
  assert.ok(a.res.writableEnded);
  unavailable = false;
  const b = sink();
  await b.connect();
  now += 30000;
  await call();
  assert.ok(b.res.writableEnded);
  assert.equal(a.messages.length + b.messages.length, 0);
});
test("attendance is self only for associates and closed streams receive nothing", async () => {
  const a = sink();
  await a.connect();
  for (const uid of ["other","rep"]) await broadcastSseEvent({
    type: "attendance.updated", uid, dateIst: "2026-12-29", status: "signed_out", timestamp: "now"
  });
  a.res.emit("close");
  await call();
  assert.equal(a.messages.length, 1);
});
