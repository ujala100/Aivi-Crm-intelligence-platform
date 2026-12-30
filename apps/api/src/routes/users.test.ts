import assert from "node:assert/strict";
import test, { after, before, beforeEach, mock } from "node:test";
import express, { type RequestHandler } from "express";
import pg from "pg";
import { usersRouter } from "./users.js";
import { errorHandler } from "../middleware/errorHandler.js";
import { getDateIst } from "../utils/istDate.js";
import type { UserRole } from "@aivi/shared";

const actor = { uid: "manager", fullName: "Manager", role: "admin" as UserRole,
  email: "manager@example.invalid", assignedProducts: ["campus"] };
const rep = { uid: "rep", full_name: "Rep", role: "associate", assigned_products: ["campus"], is_active: true };
let base: string;
let close: () => void;
const sql: string[] = [];
async function query(text: string, params: unknown[]) {
  sql.push(text);
  if (text.includes("FROM crm_attendance")) {
    assert.deepEqual(params, [actor.uid, getDateIst()]);
    return { rows: [{status:"present"}] };
  }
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
  sql.length = 0;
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
