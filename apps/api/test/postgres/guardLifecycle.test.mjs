import test from "node:test";
import assert from "node:assert/strict";
import { acquireLease } from "./guardLifecycle.mjs";
import { FakePool, FakeClient } from "./driverDoubles.mjs";
import { idle } from "./guardedLease.mjs";

function rig(){
  const pool=new FakePool();
  const unexpected=/** @type {Promise<void>[]} */([]);
  let uncertain=false;
  const get=()=>acquireLease(pool,"callback",()=>assert.fail(),lease=>unexpected.push(lease.dispose(true)),()=>{uncertain=true;});
  return {pool,get,unexpected,uncertain:()=>uncertain};
}
test("G-020 captured generation",async()=>{
  const {pool,get}=rig();
  const lease=await get();
  lease.client.release=()=>assert.fail("wrong generation");
  await lease.dispose(false);
  assert.deepEqual(pool.calls,["connect","release"]);
});
test("G-021 double release",async()=>{
  const {pool,get}=rig();
  const lease=await get();
  await lease.dispose(false);
  await assert.rejects(lease.dispose(true),/release/);
  assert.deepEqual(pool.calls,["connect","release"]);
});
test("G-025 acquisition error",async()=>{
  const {pool,get}=rig();
  pool.fail="acquire";
  await assert.rejects(get(),/acquire/);
  assert.deepEqual(pool.calls,["connect"]);
});
test("G-026 duplicate callbacks",async()=>{
  const {pool,get,unexpected}=rig();
  const lease=await get();
  const cb=pool.repeat;
  assert.ok(cb);
  cb(null,lease.client,lease.client.release);
  assert.deepEqual(pool.calls,["connect"]);
  const other=pool.checkout(new FakeClient());
  cb(null,other,other.release);
  cb(null,other,other.release);
  await Promise.all(unexpected);
  assert.deepEqual(await lease.client.query("ok"),{command:"SELECT",rowCount:1,rows:[{value:42}]});
  await lease.dispose(false);
  assert.deepEqual(pool.calls,["connect","destroy","removed","work","release"]);
});
test("G-027 malformed lease",async()=>{
  const {pool,get,uncertain}=rig();
  pool.fail="malformed";
  await assert.rejects(get(),/acquire/);
  assert.ok(uncertain());
  assert.deepEqual(pool.calls,["connect"]);
});
test("unknown transaction status",()=>{
  const c=new FakeClient(); c.status=null;
  assert.throws(()=>idle(c),/transaction/);
});

import { createGuard } from "./guardLifecycle.mjs";
import { target, pins, deferred, marker } from "./driverDoubles.mjs";
import { GuardError } from "./testDatabase.mjs";

/** @param {()=>boolean} ready */
async function until(ready){
  for(let i=0;i<150&&!ready();i++)await Promise.resolve();
  assert.ok(ready(),"expected checkpoint not reached");
}

function controlled(){
  const pool=new FakePool();
  const input=target();
  /** @type {Map<()=>void,number>} */
  const tasks=new Map();
  /** @type {import("./guardLifecycle.mjs").Clock} */
  const clock=(ms,fn)=>{tasks.set(fn,ms);return ()=>{tasks.delete(fn);};};
  /** @param {number} ms */
  async function expire(ms){
    await until(()=>[...tasks.values()].includes(ms));
    for(const [fn,delay] of tasks)if(delay===ms)fn();
  }
  /** @type {import("./guardLifecycle.mjs").Dependencies} */
  const deps={pool,style:"callback",pins,clock,snapshot:pool.snapshot,readSession:pool.readSession};
  const start=()=>createGuard(input,deps);
  const destroyed=()=>{
    assert.equal(pool.calls.filter(x=>x==="destroy").length,1);
    assert.ok(pool.calls.includes("removed")&&!pool.calls.includes("release"));
    assert.equal(pool.clients[0]?.listenerCount("error"),0);
  };
  return {pool,input,expire,start,deps,destroyed,tasks};
}
test("G-024 shutdown seals capability",async()=>{
  const {pool,start}=controlled();
  const g=start(), block=deferred();
  const op=g.withClient(async c=>{
    await block.promise;
    await assert.rejects(c.query("late"),/revoked/);
  });
  await until(()=>pool.snapshots===2);
  // Let the work callback start before closing.
  await until(()=>pool.clients.length===1);
  for(let i=0;i<10;i++)await Promise.resolve();
  const done=g.close();
  block.resolve(1);
  await Promise.all([op,done]);
  assert.deepEqual(pool.calls.slice(-2),["release","end"]);
});
test("G-028 validation event",async()=>{
  const {pool,start,destroyed}=controlled();
  pool.fail="event-probe";
  const g=start();
  await assert.rejects(g.query("x"),/client/);
  destroyed();
  await g.close();
});
test("G-029 active event",async()=>{
  const {pool,start,destroyed}=controlled();
  const g=start();
  await assert.rejects(g.withClient(async db=>{
    pool.clients[0]?.emit("error",Error(marker));
    await db.query("late");
  }),/client/);
  assert.ok(!pool.calls.includes("work"));
  destroyed();
  await g.close();
});
test("G-030 idle replacement",async()=>{
  const {pool,start,destroyed}=controlled();
  const g=start();
  await g.query("first");
  pool.fail="replacement";
  await assert.rejects(g.query("second"),/database/);
  assert.notEqual(pool.clients[0],pool.clients[1]);
  assert.deepEqual(pool.calls.slice(-2),["destroy","removed"]);
  assert.equal(pool.clients[1]?.listenerCount("error"),0);
  await g.close();
});
for(const [id,state] of /** @type {const} */ ([["G-031","T"],["G-032","E"]])){
  test(id+" dirty checkout",async()=>{
    const {pool,start,destroyed}=controlled();
    const c=new FakeClient();
    c.status=state;
    pool.connect=cb=>{pool.checkout(c);cb?.(null,c,c.release);};
    const g=start();
    await assert.rejects(g.query("x"),/transaction/);
    assert.ok(!pool.calls.includes("probe"));
    destroyed();
    await g.close();
  });
}
test("G-033 dirty probe",async()=>{
  const {pool,start,destroyed}=controlled();
  pool.fail="dirty-probe";
  const g=start();
  await assert.rejects(g.query("x"),/transaction/);
  destroyed();
  await g.close();
});
test("G-034 unclosed transaction",async()=>{
  const {start,destroyed}=controlled();
  const g=start();
  await assert.rejects(g.query("BEGIN"),/transaction/);
  destroyed();
  await g.close();
});
test("G-035 rollback failure",async()=>{
  const {pool,start,destroyed}=controlled();
  const g=start();
  pool.fail="rollback";
  await assert.rejects(g.transaction(async()=>{throw Error(marker);}),e=>e instanceof GuardError&&e.checkpoint==="work"&&e.cleanup.includes("query"));
  assert.deepEqual(pool.clients[0]?.calls,["BEGIN","ROLLBACK"]);
  destroyed();
  await g.close();
});
test("G-036 backend drift",async()=>{
  const {pool,start,destroyed}=controlled();
  const g=start();
  await assert.rejects(g.transaction(async c=>{
    const client=pool.clients[0];
    assert.ok(client);
    client.processID++;
    await c.query("nested");
  }),/backend/);
  assert.deepEqual(pool.clients[0]?.calls,["BEGIN"]);
  destroyed();
  await g.close();
});
test("G-037 unresolved acquisition",async()=>{
  const {pool,start,expire}=controlled();
  pool.wait=deferred().promise;
  const g=start();
  const op=g.query("x");
  await expire(5000);
  await assert.rejects(op,/acquire-timeout/);
  const close=g.close();
  await expire(45000);
  await assert.rejects(close,/shutdown-timeout/);
  assert.deepEqual(pool.calls,["snapshot","connect","end"]);
});
test("G-038 late arrival",async()=>{
  const {pool,start,expire,destroyed}=controlled();
  const gate=deferred();pool.wait=gate.promise;
  const g=start();
  const op=g.query("x");
  await expire(5000);
  await assert.rejects(op,/acquire-timeout/);
  const close=g.close();
  gate.resolve(1);
  await close;
  destroyed();
  assert.ok(!pool.calls.includes("probe"));
});
test("G-039 stalled snapshot",async()=>{
  const {pool,start,expire,deps}=controlled();
  const gate=deferred();
  deps.snapshot=async()=>{await gate.promise;return pool.instance;};
  const g=start();
  const op=g.query("x");
  await expire(10000);
  await assert.rejects(op,/snapshot-timeout/);
  gate.resolve(1);
  await g.close();
  assert.deepEqual(pool.calls,["end"]);
});
test("G-040 stalled identity",async()=>{
  const {pool,start,expire,deps,destroyed}=controlled();
  const gate=deferred();
  deps.readSession=async(c,p)=>{await gate.promise;return pool.readSession(c,p);};
  const g=start();
  const op=g.query("x");
  await until(()=>pool.calls.includes("connect")&&pool.clients[0]?.listenerCount("error")===1);
  for(let i=0;i<10;i++)await Promise.resolve();
  await expire(5000);
  await assert.rejects(op,/identity-timeout/);
  gate.resolve(1);
  await g.close();
  destroyed();
});
test("G-041 hung work",async()=>{
  const {start,expire,destroyed}=controlled();
  const g=start();
  const op=g.withClient(()=>deferred().promise);
  await expire(30000);
  await assert.rejects(op,/work-timeout/);
  destroyed();
  const close=g.close();
  await expire(45000);
  await assert.rejects(close,/shutdown-timeout/);
});
test("G-042 delayed result",async()=>{
  const {pool,start,expire,destroyed}=controlled();
  const gate=deferred();
  const g=start();
  const op=g.withClient(async c=>{
    const client=pool.clients[0];assert.ok(client);
    client.blocked=gate.promise;
    await c.query("slow");
  });
  await expire(20000);
  await assert.rejects(op,/query-timeout/);
  destroyed();
  gate.resolve(1);
  await g.close();
});
test("G-043 exhausted pool",async()=>{
  const {pool,start,expire}=controlled();
  const g=start(),hold=deferred(),queue=deferred();
  const first=g.withClient(()=>hold.promise);
  await until(()=>pool.snapshots===2);
  pool.wait=queue.promise;
  const second=g.query("x");
  await expire(5000);
  await assert.rejects(second,/acquire-timeout/);
  queue.reject(Error(marker));hold.resolve(1);
  await first;
  await g.close();
  assert.equal(pool.clients.length,1);
  assert.ok(!pool.calls.includes("work"));
});
test("G-044 closing during acquisition",async()=>{
  const {pool,start,destroyed}=controlled();
  const gate=deferred();pool.wait=gate.promise;
  const g=start();
  const op=g.query("x");
  await until(()=>pool.calls.includes("connect"));
  const close=g.close();
  await assert.rejects(op,/closed/);
  gate.resolve(1);
  await close;
  destroyed();
});
test("G-045 shutdown drains query",async()=>{
  const {pool,start}=controlled();
  const g=start(),gate=deferred();
  const op=g.withClient(async c=>{
    const client=pool.clients[0];assert.ok(client);
    client.blocked=gate.promise;
    return c.query("slow");
  });
  await until(()=>pool.calls.includes("work"));
  const close=g.close();
  assert.equal(g.close(),close);
  await assert.rejects(g.query("x"),/closed/);
  assert.ok(!pool.calls.includes("release"));
  gate.resolve(1);
  await Promise.all([op,close]);
  assert.deepEqual(pool.calls.slice(-2),["release","end"]);
});
test("G-046 primary and release failure",async()=>{
  const {pool,start}=controlled();
  pool.fail="release";
  const g=start();
  await assert.rejects(g.withClient(async()=>{throw Error(marker);}),e=>
    e instanceof GuardError&&e.checkpoint==="work"&&e.cleanup.includes("release")&&
    !JSON.stringify(e).includes(marker)&&!e.cause);
  await assert.rejects(g.close(),/shutdown/);
  assert.equal(pool.calls.filter(x=>x==="destroy").length,1);
});
test("G-047 missing removal",async()=>{
  const {pool,start,expire}=controlled();
  pool.fail="removal";
  const g=start();
  const op=g.query("fail");
  await expire(8000);
  await assert.rejects(op,e=>e instanceof GuardError&&e.cleanup.includes("removal"));
  const close=g.close();
  await expire(45000);
  await assert.rejects(close,/shutdown-timeout/);
  assert.ok(!pool.calls.includes("release"));
});
test("G-048 hung pool end",async()=>{
  const {pool,start,expire}=controlled();
  pool.stop=deferred().promise;
  const g=start(),close=g.close();
  await expire(8000);
  await assert.rejects(close,/shutdown-timeout/);
  assert.equal(g.close(),close);
  assert.deepEqual(pool.calls,["end"]);
});

test("query failure is sanitized and destroys lease",async()=>{
  const {pool,start,destroyed}=controlled();
  pool.fail="query";
  const g=start();
  await assert.rejects(g.query("synthetic",[marker]),e=>e instanceof GuardError &&
    e.checkpoint==="query" && !String(e.stack).includes(marker) && !e.cause);
  destroyed();
  await g.close();
});
test("drift during pending snapshot prevents acquisition",async()=>{
  const {pool,input,start,deps}=controlled();
  deps.snapshot=async()=>{input.env.PG_POOL_MAX="10";return pool.instance;};
  const g=start();
  await assert.rejects(g.query("x"),/drift/);
  await g.close();
  assert.deepEqual(pool.calls,["end"]);
});
test("invalid adapter rejected before checkout",()=>{
  const {pool,start}=controlled();
  Object.defineProperty(pool,"end",{value:null});
  assert.throws(start,/adapter/);
  assert.deepEqual(pool.calls,[]);
});
test("fingerprint changes after probe destroy the client",async()=>{
  const {pool,start,deps,destroyed}=controlled();
  deps.snapshot=()=>{
    const m=pool.snapshot();
    return pool.snapshots===2?{...m,hba:"CD".repeat(32)}:m;
  };
  const g=start();
  await assert.rejects(g.query("x"),/cluster/);
  destroyed();
  await g.close();
});
test("transaction facade keeps one client through commit",async()=>{
  const {pool,start}=controlled();
  const g=start();
  await g.transaction(async db=>{await db.query("nested");});
  await g.close();
  assert.equal(pool.clients.length,1);
  assert.deepEqual(pool.clients[0]?.calls,["BEGIN","nested","COMMIT"]);
  assert.deepEqual(pool.calls.slice(-2),["release","end"]);
});
test("pending query blocks shutdown even after forced disposal",async()=>{
  const {pool,start,destroyed}=controlled();
  const g=start(),gate=deferred();
  await assert.rejects(g.withClient(async db=>{
    const c=pool.clients[0];assert.ok(c);c.blocked=gate.promise;
    void db.query("slow");
  }),/pending/);
  destroyed();
  const done=g.close();
  await Promise.resolve();
  assert.ok(!pool.calls.includes("end"));
  gate.resolve(1);
  await done;
});

for(const sql of ["ROLLBACK","COMMIT","BEGIN","END","x;BEGIN","SET ROLE x"]){
  test("FIX transaction ownership "+sql,async()=>{
    const {pool,start,destroyed}=controlled();
    const g=start();
    await assert.rejects(g.transaction(db=>db.query(sql)),/transaction/);
    assert.deepEqual(pool.clients[0]?.calls,["BEGIN"]);
    destroyed(); await g.close();
  });
}
test("FIX drift before commit",async()=>{
  const {pool,start,destroyed}=controlled(),g=start();
  await assert.rejects(g.transaction(async()=>{pool.config.env.PG_POOL_MAX="8";}),/drift/);
  assert.deepEqual(pool.clients[0]?.calls,["BEGIN"]);
  destroyed(); await g.close();
});
for(const mode of ["begin","tag","timeout","row","internal","async","releaseEvent","owner","throwLate","end","after","duplicate","rollback","reuse","shutdown","queryTimeout","releaseNoop","abortCommit"]){
 test("FIX "+mode,async()=>{
  const {pool,start,expire}=controlled();
  const client=new FakeClient(),real=client.query.bind(client),gate=deferred();
  /** @type {import("./guardLifecycle.mjs").Callback|undefined} */
  let saved;
  pool.connect=cb=>{
    saved??=cb;
    if(mode==="throwLate")throw Error(marker);
    pool.checkout(client);
    const release=client.release;
    if(mode==="async")Object.defineProperty(client,"release",{value:async()=>{throw Error(marker);}});
    if(mode==="releaseNoop")Object.defineProperty(client,"release",{value:()=>{}});
    if(mode==="releaseEvent")client.release=d=>{client.emit("error",Error(marker));return release(d);};
    cb?.(null,client,mode==="owner"?()=>true:client.release);
  };
  if(mode==="end")Object.defineProperty(pool,"end",{value:()=>undefined});
  client.query=async text=>{
    const raw=await real(text);
    if(mode==="begin"&&text==="BEGIN")client.status="I";
    if(mode==="tag"&&text==="COMMIT")return {command:"ROLLBACK",rowCount:null,rows:[]};
    if(mode==="abortCommit"&&text==="COMMIT")throw Error(marker);
    if((mode==="timeout"&&text==="COMMIT")||(mode==="queryTimeout"&&text==="x"))await gate.promise;
    if(mode==="row"&&text==="x")return {command:"SELECT",rowCount:1,rows:[{bad:client}]};
    if(mode==="internal"&&text==="x")return Object.assign({},raw,{_types:client});
    return raw;
  };
  const g=start();
  if(mode==="end"){await assert.rejects(g.close(),/shutdown/);return;}
  if(mode==="after"){
    await g.query("x");await g.close();
    const other=pool.checkout(new FakeClient());
    pool.fail="removal"; saved?.(null,other,other.release);
    await assert.rejects(g.close(),/shutdown/);
    pool.removals.get(other)?.();return;
  }
  if(mode==="throwLate"){
    await assert.rejects(g.query("x"),/acquire/);
    pool.checkout(client);saved?.(null,client,client.release);
    await assert.rejects(g.close(),/shutdown/);
    assert.deepEqual(pool.calls,["snapshot","destroy","removed","end"]);return;
  }
  if(mode==="reuse")await g.query("first");
  const op=g.transaction(async db=>{
    if(mode==="shutdown")void g.close();
    if(mode==="duplicate")await assert.rejects(g.query("y"));
    if(mode==="reuse")saved?.(null,client,client.release);
    if(mode==="rollback")throw Error(marker);
    return db.query("x");
  });
  if(mode==="internal"){
    assert.deepEqual(await op,{rows:[{value:42}],command:"SELECT",rowCount:1});
    await g.close();return;
  }
  if(mode==="timeout"||mode==="queryTimeout"){
    await until(()=>client.calls.includes(mode==="timeout"?"COMMIT":"x"));
    await expire(20000);
  }
  const unknown=["timeout","tag","abortCommit"].includes(mode);
  await assert.rejects(op,unknown?/commit-unknown/:/guard rejected/);
  gate.resolve(1);
  if(["async","releaseNoop","owner","releaseEvent","duplicate","reuse"].includes(mode)||unknown)
    await assert.rejects(g.close(),/shutdown/);
  else await g.close();
  if(!unknown&&!["async","releaseNoop","releaseEvent"].includes(mode))assert.ok(!client.calls.includes("COMMIT"));
  if(mode==="rollback")assert.deepEqual(client.calls,["BEGIN","ROLLBACK"]);
  if(mode==="duplicate")assert.ok(!client.calls.includes("y"));
 });
}
test("FIX malformed dependencies sanitized",()=>{
 const {pool,start}=controlled();
 Object.defineProperty(pool,"connect",{get(){throw Error(marker);}});
 assert.throws(start,e=>e instanceof GuardError&&!String(e.stack).includes(marker));
});
test("FIX adapter target attestation required",()=>{
 const {pool,start}=controlled();pool.attest=()=>false;
 assert.throws(start,/adapter/);assert.deepEqual(pool.calls,[]);
});
