import test from "node:test";
import assert from "node:assert/strict";
import { guardedLease } from "./guardedLease.mjs";
import { FakeClient, deferred } from "./driverDoubles.mjs";

function setup() {
  const client = new FakeClient();
  const lease = guardedLease(client, p => p);
  return {client,lease};
}
test("G-013 returned capability", async () => {
  const {client,lease}=setup();
  const db=await lease.execute(async c=>c);
  assert.notEqual(db,client);
  assert.deepEqual(Object.keys(db),["query"]);
  await assert.rejects(db.query("late"), /revoked/);
});
test("G-014 retained method", async () => {
  const {client,lease}=setup();
  const q=await lease.execute(async c=>c.query);
  await assert.rejects(q("late"), /revoked/);
  assert.equal(client.calls.length,0);
});
test("G-015 release hidden", async () => {
  const {lease}=setup();
  await lease.execute(async c=>{ assert.equal("release" in c,false); assert.ok(Object.isFrozen(c)); });
});
test("G-016 unawaited query", async () => {
  const {client,lease}=setup();
  const gate=deferred();
  client.blocked=gate.promise;
  await assert.rejects(lease.execute(async c=>{void c.query("pending");}), /pending/);
  gate.resolve(1);
  assert.equal(client.calls.length,1);
});
test("G-017 overlap", async () => {
  const {client,lease}=setup();
  await assert.rejects(lease.execute(async c=>{
    void c.query("first");
    await c.query("second");
  }), /overlap/);
  assert.deepEqual(client.calls,["first"]);
});
test("G-018 callback inside work", async () => {
  const {client,lease}=setup();
  await assert.rejects(lease.execute(c=>Reflect.apply(c.query,null,["a",[],()=>{}])), /query/);
  assert.equal(client.calls.length,0);
});
test("G-019 termination hidden", async () => {
  const {lease}=setup();
  await lease.execute(async c=>{
    for(const k of ["end","connection","config","on","stream"])assert.equal(k in c,false);
  });
});
test("G-022 nested retention", async () => {
  const {client,lease}=setup();
  const nested=await lease.execute(async c=>()=>c.query("late"));
  await assert.rejects(nested(), /revoked/);
  assert.equal(client.calls.length,0);
});
test("G-023 failed work revokes", async () => {
  const {client,lease}=setup();
  const ref=deferred();
  await assert.rejects(lease.execute(async c=>{ref.resolve(c);throw Error("synthetic");}), /work/);
  const db=await ref.promise;
  assert.ok(db && typeof db==="object" && "query" in db && typeof db.query==="function");
  await assert.rejects(db.query("late"), /revoked/);
  assert.equal(client.calls.length,0);
});
test("transaction continuity", async () => {
  const {client,lease}=setup();
  await lease.execute(async c=>{await lease.control("BEGIN");await c.query("value");await lease.control("COMMIT");});
  assert.deepEqual(client.calls,["BEGIN","value","COMMIT"]);
});
