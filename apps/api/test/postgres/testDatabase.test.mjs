import test from "node:test";
import assert from "node:assert/strict";
import { validateTarget, validateInstance, validateSession } from "./testDatabase.mjs";
import { createGuard } from "./guardLifecycle.mjs";
import { target, local, session, pins, harness, marker, FakePool } from "./driverDoubles.mjs";
const {who:user,db,addr:host}=session;
test("exact synthetic configuration, both session phases and inclusive boundaries", () => {
  validateTarget(target());
  for (const offset of [0, 1, 2, 5]) {
    validateSession({ ...session, started: String(Number(local.started) + offset) }, local, "probe", pins);
  }
  validateSession({ ...session, ro: "off" }, local, "runtime", pins);
});

for (const name of ["PGHOST", "pgservice", "PGPASSWORD", "DATABASE_URL", "NODE_ENV",
  "DOTENV_CONFIG_PATH", "NODE_OPTIONS", "API_PORT", "CONFIG_ENCRYPTION_KEY"]) {
  test("inherited " + name, () => {
    assert.throws(() => validateTarget({ ...target(), inheritedNames: [name] }), /overrides/);
  });
}
test("selection must be explicit", () => {
  for (const change of [{ target: "Dev" }, { target: undefined }, { source: "apps/api/.env" },
    { source: undefined }, { inheritedNames: undefined }]) {
    assert.throws(() => validateTarget(Object.assign(target(), change)), /selection|overrides/);
  }
});
test("missing, malformed and unexpected settings", () => {
  for (const change of [{ NODE_ENV: "production" }, { NODE_ENV: "development" },
    { CONFIG_ENCRYPTION_KEY: "bad" }, { API_PORT: "8010" }, { API_HOST: "localhost" },
    { PGHOST: host }, { FIREBASE_PROJECT_ID: undefined }, { DATABASE_URL: undefined },
    { PG_POOL_MAX: "0" }, { PG_CONNECTION_TIMEOUT_MS: "NaN" }, { PG_IDLE_TIMEOUT_MS: "-1" },
    { CORS_ALLOWED_ORIGINS: "*" }, { TRUST_PROXY_HOPS: "6" }, { WEBHOOK_REPLAY_WINDOW_SEC: "1" }]) {
    const input = target();
    Object.assign(input.env, change);
    assert.throws(() => validateTarget(input), /rejected/);
  }
});
for (const [name, from, to] of /** @type {const} */ ([
  ["dev", db, "aivi_crm_dev"], ["default", db, "postgres"], ["production", db, "production"],
  ["template", db, "template1"], ["admin", user, "postgres"], ["owner", user, "aivi_test_migrator"],
  ["dev role", user, "aivi_dev_app"], ["remote", host, "example.invalid"], ["IPv6", host, "[::1]"],
  ["alternate loopback", host, "127.1"], ["port", "5432", "5433"], ["scheme", "postgresql", "http"],
  ["override", db, db + "?host=example.invalid"], ["fragment", db, db + "#x"],
  ["invalid encoding", "%73", "%FF"], ["null byte", "%73", "%00"]
])) {
  test("reject URL " + name, () => {
    const input = target();
    input.env.DATABASE_URL = (input.env.DATABASE_URL ?? "").replace(from, to);
    assert.throws(() => validateTarget(input), /rejected target/);
  });
}

for (const [field, bad] of Object.entries({
  cluster: 1, hba: "changed", pid: 0, service: "100", parent: 99,
  ip4: 500, ip6: null, created: {}, started: { value: local.started }
})) {
  test("instance rejects " + field, () => {
    assert.throws(() => validateInstance({ ...local, [field]: bad }, pins), /rejected/);
  });
}
for (const [field, bad] of Object.entries({
  db: "aivi_crm_dev", who: "postgres", effective: "aivi_test_migrator",
  addr: "localhost", port: "5432", ver: "160017", standby: true, ro: "off",
  started: "1798450843", backendPid: NaN, superuser: true, createdb: true,
  createrole: true, replication: true, bypassrls: true, hasMembership: true, temp:true, login:false, inherit:true, schemas:"public", searchPath:"public"
})) {
  test("session rejects changed or missing " + field, () => {
    for (const value of [bad, undefined]) {
      assert.throws(() => validateSession({ ...session, [field]: value }, local, "probe", pins), /rejected/);
    }
  });
}
test("invalid epochs and non-writable runtime fail closed", () => {
  for (const started of [undefined, null, "0", "01", "-1", "1.5", "9007199254740992",
    "NaN", "Infinity", 1798450839, "1798450836", { value: session.started }]) {
    assert.throws(() => validateSession(Object.assign({...session}, {started}), local, "probe", pins), /timestamp/);
  }
  assert.throws(() => validateSession(session, local, "runtime", pins), /mode/);
});

/** @param {string} stage */
const clean = stage => /** @param {unknown} e */ e => e instanceof Error && !!e.stack && e.message === "PostgreSQL test guard rejected " + stage &&
  !e.stack.includes(marker) && !e.stack.includes("postgresql://") && !e.cause;

for (const style of ["promise", "callback"]) {
  test(style + " validates every lease including reuse", async () => {
    const { guard, calls } = harness(style, null, true);
    assert.deepEqual(await guard.query("synthetic"), {rows:[{value:42}],rowCount:1,command:"SELECT"});
    await guard.withClient(c => c.query("synthetic"));
    const cycle = ["snapshot", "connect", "probe", "runtime", "snapshot", "work", "release"];
    assert.deepEqual(calls, [...cycle, ...cycle]);
    await guard.close();
  });
  for (const [failure, stage] of Object.entries({
    before: "snapshot", acquire: "acquire", probe: "probe", runtime: "runtime",
    swap: "backend", after: "snapshot", restart: "instance", work: "work", release: "release"
  })) {
    test(style + " fails closed at " + failure, async () => {
      const { guard, calls } = harness(style, failure);
      const request = failure === "work" ? guard.withClient(async db => {
        await db.query("synthetic");
        throw Error(marker);
      }) : guard.query("synthetic");
      await assert.rejects(request, clean(stage));
      if(failure==="release") await assert.rejects(guard.close(),clean("shutdown"));
      else await guard.close();
      assert.equal(calls.includes("work"), ["work", "release"].includes(failure));
      assert.equal(calls.filter(x => x === "destroy").length,
        ["before", "acquire", "release"].includes(failure) ? 0 : 1);
      assert.equal(calls.filter(x => x === "release").length, failure === "release" ? 1 : 0);
      assert.equal(calls.at(-1), "end");
    });
  }
  test(style + " rejects replacement client", async () => {
    const { guard, calls } = harness(style, "replacement");
    await guard.query("synthetic");
    await assert.rejects(guard.query("synthetic"), clean("database"));
    assert.equal(calls.filter(x => x === "work").length, 1);
    assert.deepEqual(calls.slice(-2), ["destroy","removed"]);
    await guard.close();
  });
}
test("pinned instance and target are rechecked between leases", async () => {
  const { guard, instance, input, calls } = harness("promise");
  await guard.query("synthetic");
  instance.created = "777";
  await assert.rejects(guard.query("synthetic"), clean("instance"));
  input.target = "Dev";
  await assert.rejects(guard.query("synthetic"), clean("selection"));
  assert.equal(calls.filter(x => x === "connect").length, 1);
  await guard.close();
});
test("shutdown waits for release, rejects new work and ends exactly once", async () => {
  const { guard, calls } = harness("promise");
  const pending = guard.query("synthetic");
  for(let i=0;i<100 && !calls.includes("work");i++) await Promise.resolve();
  assert.ok(calls.includes("work"));
  const closing = guard.close();
  await assert.rejects(guard.query("synthetic"), clean("closed"));
  await Promise.all([pending, closing, guard.close()]);
  assert.deepEqual(calls.slice(-2), ["release", "end"]);
  assert.equal(calls.filter(x => x === "end").length, 1);
});
test("shutdown failure is sanitized", async () => {
  const { guard } = harness("callback", "shutdown");
  await assert.rejects(guard.close(), clean("shutdown"));
});

test("callback queries cannot escape the lifetime of the lease", async () => {
  const { guard, calls } = harness("callback");
  await assert.rejects(Reflect.apply(guard.query, guard, ["synthetic", () => {}]), clean("query"));
  assert.deepEqual(calls, []);
  await guard.close();
});

test("overlapping operations validate and release independent clients", async () => {
  const pool=new FakePool();
  const guard=createGuard(target(), {pool,pins,style:"promise",snapshot:pool.snapshot,readSession:pool.readSession});
  await Promise.all([guard.query("a"),guard.query("b")]);
  await guard.close();
  assert.equal(pool.phases.size,2);
  for(const [c, phases] of pool.phases){
    assert.deepEqual(phases,["probe","runtime"]);
    assert.equal(c.calls.length,1);
  }
  assert.equal(pool.calls.filter(x=>x==="release").length,2);
});
