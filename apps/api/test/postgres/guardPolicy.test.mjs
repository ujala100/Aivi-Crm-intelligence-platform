import test from "node:test";
import assert from "node:assert/strict";
import { bindPolicy, validateInstance, validateTarget, validateSession } from "./testDatabase.mjs";
import { pins, target, local, session } from "./driverDoubles.mjs";

test("G-001 drift during snapshot", async () => {
  const input = target(), config = target();
  const policy = bindPolicy(input, pins, config);
  await Promise.resolve().then(() => { input.env.PG_POOL_MAX = "5"; });
  assert.throws(() => policy.check(config), /drift/);
  assert.equal(policy.target.env.PG_POOL_MAX, "4");
});
test("G-002 valid replacement", () => {
  const policy = bindPolicy(target(), pins, target());
  const other = target();
  other.env.CONFIG_ENCRYPTION_KEY = Buffer.alloc(32, 1).toString("base64");
  assert.throws(() => policy.check(other), /drift/);
});
test("G-003 unrelated adapter", () => {
  const config = target();
  config.env.PG_POOL_MAX = "6";
  assert.throws(() => bindPolicy(target(), pins, config), /adapter/);
});
test("G-004 inherited metadata", () => {
  assert.throws(() => validateInstance(Object.create(local), pins), /instance/);
  assert.throws(() => validateSession(Object.create(session), local, "probe", pins), /identity/);
});
test("G-005 accessor suppressed", () => {
  const t = target();
  let invoked = false;
  Object.defineProperty(t.env, "DATABASE_URL", {get() { invoked=true; throw Error("marker"); }});
  assert.throws(() => validateTarget(t), /environment/);
  assert.equal(invoked, false);
});
test("G-006 missing inventory", () => {
  const t=target();
  Reflect.deleteProperty(t,"inheritedNames");
  assert.throws(() => validateTarget(t), /selection/);
});
test("G-007 preload overrides", () => {
  for (const key of ["npm_config_node_options","NODE_OPTIONS","TSX_TSCONFIG_PATH"])
    assert.throws(() => validateTarget({...target(), inheritedNames:[key]}), /overrides/);
});
test("G-008 driver overrides", () => {
  for (const key of ["PGPASSFILE","PGOPTIONS","PGHOSTADDR","pgsslmode"])
    assert.throws(() => validateTarget({...target(), inheritedNames:[key]}), /overrides/);
});
test("G-009 inherited config", () => {
  const t=target();
  Object.setPrototypeOf(t.env, {PGUSER:"forbidden"});
  assert.throws(() => validateTarget(t), /environment/);
});
test("G-010 creation ticks", () => {
  for (const created of ["3155378976000000000","0","01"])
    assert.throws(() => validateInstance({...local,created},pins), /process/);
  validateInstance({...local,created:"3155378975999999999"},pins);
});
test("G-011 missing pins", () => {
  assert.throws(() => bindPolicy(target(), Object.create(null), target()), /policy/);
});
test("G-012 fingerprint drift", () => {
  const p={...pins};
  const policy=bindPolicy(target(),p,target());
  p.hba="BB".repeat(32);
  assert.throws(() => policy.check(target()), /drift/);
  assert.throws(() => validateInstance({...local,hba:p.hba},policy.pins), /cluster/);
});
