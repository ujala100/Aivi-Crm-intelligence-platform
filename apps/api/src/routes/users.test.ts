import assert from "node:assert/strict";
import test, { after, before, beforeEach, mock } from "node:test";
import express, { type RequestHandler } from "express";
import pg from "pg";
import { sensitiveActionLimiter } from "../middleware/rateLimit.js";
import { usersRouter } from "./users.js";
import { errorHandler } from "../middleware/errorHandler.js";
import { getDateIst } from "../utils/istDate.js";
import type { UserRole } from "@aivi/shared";

const actor = { uid: "manager", fullName: "Manager", role: "admin" as UserRole,
  email: "manager@example.invalid", assignedProducts: ["campus"] };
const rep = { uid: "rep", full_name: "Rep", role: "associate", assigned_products: ["campus"], is_active: true };
const create = { uid: "new", email: "new@example.invalid", full_name: "New", assigned_products: ["campus"], role: "associate" };
let base: string;
let close: () => void;
const sql: string[] = [];
let audit: unknown[] = [];
let duplicate = "";
let fail = "";
async function query(text: string, params: unknown[]) {
  sql.push(text);
  if (text.startsWith("INSERT INTO crm_users")) {
    assert.doesNotMatch(text, /ON CONFLICT/);
    if (duplicate) throw Object.assign(Error("private collision"), { code:"23505", constraint:duplicate });
    const [uid,email,full_name,role,assigned_products,dialer_agent_id] = params;
    return { rows:[{uid,email,full_name,role,assigned_products,dialer_agent_id,is_active:true}], rowCount:1 };
  }
  if (text.startsWith("UPDATE crm_users")) {
    const field = /SET (\w+) =/.exec(text)![1]!;
    return { rows:[{...rep,[field]:params[1]}], rowCount:1 };
  }
  if (text.startsWith("INSERT INTO crm_activity_logs")) {
    assert.match(text, /account_id, actor_uid, action_type, prev_state, new_state/);
    assert.match(text, /VALUES \(NULL,/);
    audit = params;
  }
  if (fail && text.includes(fail)) throw Object.assign(Error("private database error"), {code:"42501"});
  if (text.includes("FROM crm_attendance")) {
    assert.deepEqual(params, [actor.uid, getDateIst()]);
    return { rows: [{status:"present"}] };
  }
  if (text.includes("FOR UPDATE")) return { rows: [rep, { ...actor, assigned_products: actor.assignedProducts, is_active: true }] };
  if (text.includes("FROM crm_users")) return { rows: [
    { ...rep, assigned_products: ["campus","hmw"], email: "hidden@example.invalid" },
    { ...rep, uid:"other", assigned_products:["hmw"] }, { ...rep, uid:"inactive", is_active:false },
    { ...rep, uid:"invalid", assigned_products:["campus","bad"] }
  ] };
  return { rows: [], rowCount: 1 };
}
before(async () => {
  process.env.DATABASE_URL = "postgres://127.0.0.1:5432/test";
  process.env.FIREBASE_PROJECT_ID = "test";
  process.env.CONFIG_ENCRYPTION_KEY = Buffer.alloc(32).toString("base64");
  mock.method(pg.Pool.prototype, "query", query);
  mock.method(pg.Pool.prototype, "connect", async () => ({ query, release() {} }));
  const identity: RequestHandler = (_req,res,next) => { res.locals.user = actor; next(); };
  mock.method(usersRouter.stack[0]!, "handle", identity);
  const app = express();
  app.use(express.json(), usersRouter, errorHandler);
  const server = app.listen(0, "127.0.0.1");
  await new Promise(resolve => server.once("listening", resolve));
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  base = "http://127.0.0.1:" + address.port;
  close = () => { server.closeAllConnections(); server.close(); };
});
after(() => { close?.(); mock.restoreAll(); });
beforeEach(() => {
  actor.role = "admin";
  Object.assign(rep, { role:"associate", assigned_products:["campus"], is_active:true });
  sensitiveActionLimiter.resetKey("127.0.0.1");
  duplicate = "";
  audit = [];
  fail = "";
  sql.length = 0;
});
const send = (path: string, body: object) => fetch(base+path, {
  method: path === "/" ? "POST" : "PATCH", headers: {"content-type":"application/json"}, body: JSON.stringify(body)
});

test("active roster exposes only shared assignments and attribution fields", async () => {
  actor.role = "associate";
  const r = await fetch(base+"/?workspace=campus");
  assert.equal(r.headers.get("cache-control"), "no-store");
  assert.deepEqual((await r.json()).data.users, [{uid:"rep",fullName:"Rep",role:"associate",assignedProducts:["campus"]}]);
  assert.equal((await fetch(base+"/?workspace=hmw")).status,403);
  assert.equal((await fetch(base+"/?role=admin")).status,422);
});
test("profile queries today's attendance for the authenticated UID", async () => {
  const data = (await (await fetch(base+"/me")).json()).data;
  assert.equal(data.date_ist,getDateIst());
  assert.equal(data.attendance.status,"present");
  assert.equal(data.user.uid,actor.uid);
});
test("associate, self, escalation and out of scope creation denied before SQL", async () => {
  actor.role = "associate";
  assert.equal((await send("/",create)).status,403);
  actor.role = "admin";
  assert.equal((await send("/manager",{is_active:false})).status,403);
  assert.equal((await send("/rep",{role:"admin"})).status,403);
  assert.equal((await send("/",{...create,role:"admin"})).status,403);
  assert.equal((await send("/",{...create,assigned_products:["hmw"]})).status,403);
  assert.equal(sql.length,0);
});
test("strict workspace inputs, no super admin creation or arbitrary fields", async () => {
  actor.role = "super_admin";
  for (const body of [{assigned_products:[]},{assigned_products:["campus","bad"]},{assigned_products:["hmw","hmw"]},{is_active:1},{full_name:"Test",role:"admin"},{password:"no"}]) {
    assert.equal((await send("/rep",body)).status,422);
  }
  assert.equal((await send("/",{...create,role:"super_admin"})).status,422);
  assert.equal(sql.length,0);
});
test("global profile edits cannot cross target scope or modify a super admin",async () => {
  rep.assigned_products.push("hmw");
  assert.equal((await send("/rep",{full_name:"Test"})).status,403);
  rep.role = "super_admin";
  actor.role = "super_admin";
  assert.equal((await send("/rep",{is_active:false})).status,403);
  assert.ok(!sql.some(q=>q.startsWith("UPDATE")));
});
test("CRM creation and promotion audit before commit with a writable double",async () => {
  assert.equal((await send("/",create)).status,201);
  assert.ok(sql.at(-2)?.includes("crm_activity_logs"));
  assert.equal(sql.at(-1),"COMMIT");
  actor.role = "super_admin";
  assert.equal((await send("/rep",{role:"admin"})).status,200);
  assert.ok(sql.at(-3)?.includes("SET role"));
  assert.ok(sql.at(-2)?.includes("crm_activity_logs"));
  assert.equal(sql.at(-1),"COMMIT");
});
test("runtime denial and audit failure roll back without disclosing SQL",async () => {
  for (fail of ["FOR UPDATE","crm_activity_logs"]) {
    const r=await send("/rep",{is_active:false});
    assert.equal(r.status,503);
    assert.doesNotMatch(await r.text(),/private database/);
    assert.equal(sql.at(-1),"ROLLBACK");
  }
});

test("unique identity violations roll back with the same redacted conflict", async () => {
  for (duplicate of ["crm_users_pkey","crm_users_email_key","crm_users_dialer_agent_id_key"]) {
    const response = await send("/", {...create,dialer_agent_id:"agent"});
    assert.equal(response.status,409);
    assert.equal((await response.json()).error.message,"User conflict.");
    assert.equal(sql.at(-1),"ROLLBACK");
    assert.deepEqual(audit,[]);
  }
});
test("insert accepts nullable dialer IDs and audits the returned identity", async () => {
  for (const dialer_agent_id of [null,"agent"]) {
    assert.equal((await send("/",{...create,dialer_agent_id})).status,201);
    assert.deepEqual(audit.slice(0,3),[actor.uid,"user.created",null]);
    assert.deepEqual(JSON.parse(String(audit[3])),{...create,dialer_agent_id,is_active:true});
  }
});
test("workspace reassignment requires super admin and audits both snapshots", async () => {
  const change = {assigned_products:["hmw"]};
  assert.equal((await send("/rep",change)).status,403);
  assert.equal(sql.length,0);
  actor.role = "super_admin";
  assert.equal((await send("/rep",change)).status,200);
  assert.deepEqual(JSON.parse(String(audit[2])),rep);
  assert.deepEqual(JSON.parse(String(audit[3])),{...rep,...change});
  rep.role = "super_admin";
  assert.equal((await send("/rep",change)).status,403);
});
test("scoped deactivation and super admin reactivation preserve audit order", async () => {
  rep.assigned_products.push("hmw");
  assert.equal((await send("/rep",{is_active:false})).status,403);
  rep.assigned_products = ["campus"];
  assert.equal((await send("/rep",{is_active:false})).status,200);
  assert.equal(audit[1],"user.deactivated");
  assert.equal(JSON.parse(String(audit[3])).is_active,false);
  rep.is_active = false;
  assert.equal((await send("/rep",{is_active:true})).status,403);
  actor.role = "super_admin";
  assert.equal((await send("/manager",{is_active:false})).status,403);
  assert.equal((await send("/rep",{is_active:true})).status,200);
  assert.equal(audit[1],"user.reactivated");
  assert.equal(JSON.parse(String(audit[2])).is_active,false);
  assert.equal(JSON.parse(String(audit[3])).is_active,true);
  assert.equal(sql.at(-1),"COMMIT");
  rep.role = "super_admin";
  assert.equal((await send("/rep",{is_active:true})).status,403);
});
