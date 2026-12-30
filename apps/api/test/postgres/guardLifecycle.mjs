// Test-only contract. The provider must own its pool and report actual
// configuration. No production singleton or pg module is imported.
import { isDeepStrictEqual } from "node:util";
import { bindPolicy, GuardError, requireCheck, validateInstance, validateSession } from "./testDatabase.mjs";
import { guardedLease, idle } from "./guardedLease.mjs";

/** @typedef {import("./testDatabase.mjs").Code} Code */
/** @typedef {import("./testDatabase.mjs").Target} Target */
/** @typedef {import("./testDatabase.mjs").Pins} Pins */
/** @typedef {import("./testDatabase.mjs").Instance} Instance */
/** @typedef {import("./testDatabase.mjs").Session} Session */
/** @typedef {import("./guardedLease.mjs").Capability} Capability */
/** @typedef {(destroy:boolean)=>unknown} Release */
/** @typedef {import("./guardedLease.mjs").Client & {release:Release}} Client */
/** @typedef {(error:unknown,client?:Client,release?:Release)=>void} Callback */
/** @typedef {{configuration:()=>Target, connect:(cb?:Callback)=>Promise<Client>|void,
 * watchRemoval:(client:Client)=>Promise<void>, end:()=>Promise<boolean>, attest:(expected:Target)=>boolean, permits:(sql:string)=>boolean,monitor:(fault:()=>void)=>void}} Pool */
/** @typedef {{client:Client, dispose:(destroy:boolean)=>Promise<void>}} Lease */
/** @typedef {(delay:number, task:()=>void)=>()=>void} Clock */
/** @typedef {{pool:Pool,style:string,pins:Pins,clock?:Clock,snapshot:()=>Instance|Promise<Instance>,
 * readSession:(client:Client,phase:"probe"|"runtime")=>Promise<Session>}} Dependencies */

// Physical identities may be reused only after acknowledged disposal.
const owners=new WeakSet();
/** @param {Pool} pool @param {Client} client @param {Release} release @param {()=>void} fault */
function capture(pool, client, release, fault) {
  const owned = release.bind(client);
  let used = false;
  client.on("error", fault);
  return {
    client,
    /** @param {boolean} destroy */
    async dispose(destroy) {
      if (used) throw new GuardError("release");
      used = true;
      // Subscribe before release. Removal may be signalled synchronously.
      const removed = destroy ? pool.watchRemoval(client) : undefined;
      removed?.catch(() => {});
      const ack=owned(destroy);
      if(ack!==true){
        if(ack instanceof Promise)ack.catch(()=>{});
        throw new GuardError("release");
      }
      if (destroy) {
        if (!(removed instanceof Promise)) throw new GuardError("removal");
        try { await removed; } catch { throw new GuardError("removal"); }
      }
      // On normal release the driver has restored its idle listener.
      client.off("error", fault);
      owners.delete(client);
    }
  };
}

/** @param {Pool} pool @param {string} style @param {()=>void} fault
 * @param {(lease:Lease)=>void} unexpected @param {()=>void} uncertain
 * @returns {Promise<Lease>} */
export function acquireLease(pool, style, fault, unexpected, uncertain) {
  return new Promise((resolve,reject) => {
    let completed = false;
    const seen = new WeakMap();
    /** @type {Callback} */
    function accept(error, client, release) {
      try {
        if (!client) {
          if (!error) uncertain();
          completed = true;
          reject(new GuardError("acquire"));
          return;
        }
        const owner = release ?? client.release;
        if (seen.has(client)) {
          // Never dispose a repeated notification for the valid lease.
          if (seen.get(client) !== owner) { uncertain(); fault(); }
          return;
        }
        if(owners.has(client)||owner!==client.release){
          uncertain();fault();throw new GuardError("acquire");
        }
        seen.set(client, owner);
        if (typeof owner !== "function") throw new GuardError("acquire");
        if (typeof client.on !== "function" || typeof client.off !== "function") {
          const ack=owner.call(client,true);if(ack instanceof Promise)ack.catch(()=>{});
          throw new GuardError("acquire");
        }
        owners.add(client);
        const lease = capture(pool, client, owner, completed ? uncertain : fault);
        if (completed || error) {
          unexpected(lease);
          if (!completed) reject(new GuardError("acquire"));
        } else resolve(lease);
        completed = true;
      } catch {
        completed = true;
        uncertain();
        reject(new GuardError("acquire"));
      }
    }
    try {
    if (style === "callback") {
      const returned=pool.connect(accept);
      if(returned!==undefined){
        completed=true; uncertain();fault();
        if(returned instanceof Promise)returned.then(c=>accept(null,c),()=>{});
        reject(new GuardError("acquire"));
      }
    }
    else {
      const result = pool.connect();
      if (!(result instanceof Promise)) { uncertain(); reject(new GuardError("acquire")); return; }
      result.then(client => accept(null,client), error => accept(error));
    }
    }catch{completed=true;uncertain();reject(new GuardError("acquire"));}
  });
}

// Deadlines are independent. A timeout rejects the caller, but the underlying
// promise remains in outstanding until it settles, including late acquisitions.
const deadlines = {
  "snapshot-timeout":10000, "acquire-timeout":5000, "identity-timeout":5000,
  "work-timeout":30000, "query-timeout":20000, "cleanup-timeout":8000, "shutdown-timeout":45000
};
/** @type {Clock} */
const timer=(delay,task)=>{const handle=setTimeout(task,delay);return ()=>clearTimeout(handle);};

/** @param {Target} input @param {Dependencies} deps */
export function createGuard(input, deps) {
  try{return build(input,deps);}catch(e){
    if(e instanceof GuardError)throw e;
    throw new GuardError("adapter");
  }
}
/** @param {Target} input @param {Dependencies} deps */
function build(input,deps){
  if(!deps)throw new GuardError("adapter");
  const {pool, style, pins, snapshot, readSession, clock=timer}=deps;
  requireCheck((style==="callback"||style==="promise") &&
    [pool?.configuration,pool?.connect,pool?.watchRemoval,pool?.end,pool?.monitor,pool?.attest,pool?.permits,snapshot,readSession,clock]
      .every(f=>typeof f==="function"),"adapter");
  function config(){
    try{return pool.configuration();}catch{throw new GuardError("adapter");}
  }
  const policy=bindPolicy(input,pins,config());
  // Detect provider method replacement before accepting new work.
  const methods = [pool.connect, pool.configuration, pool.watchRemoval, pool.end,pool.attest,pool.permits,pool.monitor];
  function check(){
    requireCheck([pool.connect,pool.configuration,pool.watchRemoval,pool.end,pool.attest,pool.permits,pool.monitor]
      .every((f,i)=>f===methods[i]),"drift");
    policy.check(config());
    requireCheck(pool.attest(policy.target)===true,"adapter");
  }
  /** @type {Instance|undefined} */
  let pinned;
  /** @type {Promise<void>|undefined} */
  let closing;
  /** @type {Set<Promise<unknown>>} */
  const outstanding=new Set();
  /** @type {Set<()=>void>} */
  const cancel=new Set();
  /** @type {Set<Code>} */
  const faults=new Set();
  const uncertain=()=>{faults.add("uncertain");};
  check();
  pool.monitor(uncertain);
  /** @template T @param {Promise<T>} op */
  function track(op){
    outstanding.add(op);
    const done=()=>outstanding.delete(op);
    op.then(done,done);
    return op;
  }
  /** @template T @param {Promise<T>} op @param {Code} code @param {AbortSignal} [signal] */
  async function bound(op,code,signal){
    track(op);
    if(!Object.hasOwn(deadlines,code)) throw new GuardError("adapter");
    const ms=deadlines[/** @type {keyof typeof deadlines} */(code)];
    /** @type {()=>void} */
    let stop=()=>{}, abort=()=>{};
    /** @type {Promise<never>} */
    const deadline=new Promise((_,reject)=>{
      stop=clock(ms,()=>reject(new GuardError(code)));
      abort=()=>reject(signal?.reason);
      if(signal?.aborted)abort();
      else signal?.addEventListener("abort",abort,{once:true});
    });
    try{return await Promise.race([op,deadline]);}
    finally{stop();signal?.removeEventListener("abort",abort);}
  }

  /** @param {Lease} lease @param {boolean} destroy */
  async function dispose(lease,destroy){
    try { await bound(lease.dispose(destroy),"cleanup-timeout"); }
    catch(e){
      const code=e instanceof GuardError ? e.checkpoint : "release";
      faults.add(code);
      if(destroy)faults.add("removal");
      throw new GuardError(code,destroy?["removal"]:[]);
    }
  }
  /** @param {Lease} lease */
  function discard(lease){
    if(finished)uncertain();
    track(dispose(lease,true)).catch(()=>{});
  }
  /** @template T @param {(db:Readonly<Capability>)=>Promise<T>} work */
  async function run(work, transactional=false){
    /** @type {Lease|undefined} */
    let lease;
    /** @type {ReturnType<typeof guardedLease>|undefined} */
    let scope;
    /** @type {Code} */
    let stage="selection";
    /** @type {GuardError|undefined} */
    let failure;
    const controller=new AbortController();
    const signal=controller.signal;
    const stop=()=>{if(!scope)controller.abort(new GuardError("closed"));else scope.seal();};
    cancel.add(stop);
    let releasing=false;
    const fault=()=>{if(releasing)uncertain();scope?.revoke();controller.abort(new GuardError("client"));};
    function ready(draining=false){
      if(signal.aborted)throw signal.reason;
      requireCheck(draining||!closing,"closed");
      requireCheck(!faults.size,"uncertain");
      check();
    }
    async function sample(){
      const raw=await bound(Promise.resolve(snapshot()),"snapshot-timeout",signal);
      validateInstance(raw,policy.pins);
      const copy=Object.freeze({...raw});
      pinned ??= copy;
      requireCheck(isDeepStrictEqual(pinned,copy),"instance");
      ready();
      return copy;
    }
    try {
      ready();
      stage="snapshot";
      const before=await sample();
      stage="acquire";
      ready();
      const acquisition=acquireLease(pool,style,fault,discard,uncertain);
      try{lease=await bound(acquisition,"acquire-timeout",signal);}
      catch(e){
        // Cancellation never transfers ownership to a later caller.
        track(acquisition.then(discard,()=>{}));
        throw e;
      }
      ready();
      const c=lease.client;
      requireCheck(typeof c.query==="function" && typeof c.getTransactionStatus==="function","acquire");
      idle(c);
      /** @param {"probe"|"runtime"} phase */
      async function inspect(phase){
        stage=phase;
        const row=await bound(readSession(c,phase),"identity-timeout",signal);
        ready();
        validateSession(row,before,phase,policy.pins);
        idle(c);
        return Object.freeze({...row});
      }
      const probe=await inspect("probe");
      requireCheck(c.processID===probe.backendPid,"backend");
      const runtime=await inspect("runtime");
      requireCheck(runtime.backendPid===probe.backendPid && runtime.started===probe.started,"backend");
      stage="snapshot";
      await sample();
      ready();
      idle(c);
      requireCheck(c.processID===probe.backendPid,"backend");
      stage="work";
      const current=guardedLease(c,(op,code)=>bound(op,code,signal),ready,text=>pool.permits(text)===true);
      scope=current;
      const result=await bound(current.execute(async db=>{
        if(!transactional)return work(db);
        await current.control("BEGIN");
        let value;
        try { value=await work(db); }
        catch(e){
          const primary=e instanceof GuardError?e.checkpoint:"work";
          try{await current.control("ROLLBACK");}
          catch(cleanup){throw new GuardError(primary,[cleanup instanceof GuardError?cleanup.checkpoint:"transaction"]);}
          throw e;
        }
        await current.control("COMMIT");
        return value;
      }),"work-timeout",signal);
      if(signal.aborted)throw signal.reason;
      check();
      idle(c);
      return result;
    }catch(e){
      if(scope?.uncertain()){
        faults.add("commit-unknown");
        failure=new GuardError("commit-unknown");
      }else failure=e instanceof GuardError ? new GuardError(e.checkpoint,e.cleanup) : new GuardError(stage);
      throw failure;
    }finally{
      scope?.revoke();
      cancel.delete(stop);
      if(lease){
        releasing=true;
        try{
          await dispose(lease,!!failure);
          if(!failure&&signal.aborted)throw new GuardError("client");
        }
        catch(e){
          const cleanup=e instanceof GuardError ? e : new GuardError("release");
          if(failure)throw new GuardError(failure.checkpoint,[...failure.cleanup,cleanup.checkpoint,...cleanup.cleanup]);
          throw cleanup;
        }
      }
    }
  }

  /** @template T @param {(db:Readonly<Capability>)=>Promise<T>} work */
  function submit(work,transactional=false){
    if(closing)return Promise.reject(new GuardError("closed"));
    if(faults.size)return Promise.reject(new GuardError("uncertain"));
    return track(Promise.resolve().then(()=>run(work,transactional)));
  }
  let finished=false;
  async function shutdown(){

    // Observers stay attached after the deadline. Never claim that timing
    // out cancels the underlying work or confirms physical termination.
    const drain=async()=>{
      while(outstanding.size)await Promise.allSettled([...outstanding]);
    };
    let expired=false;
    try{await boundShutdown(drain());}catch{expired=true;}
    try{
      const ended=pool.end();
      if(!(ended instanceof Promise)||await bound(ended,"cleanup-timeout")!==true)throw new GuardError("shutdown");
    }
    catch{faults.add("shutdown");}
    if(expired||outstanding.size)throw new GuardError("shutdown-timeout",[...faults]);
    if(faults.size)throw new GuardError("shutdown",[...faults]);
    finished=true;
  }
  // Do not track the shutdown waiter inside the set it is waiting for.
  /** @param {Promise<void>} drain */
  async function boundShutdown(drain){
    /** @type {()=>void} */
    let clear=()=>{};
    const deadline=new Promise((_,reject)=>{
      clear=clock(deadlines["shutdown-timeout"],()=>reject(new GuardError("shutdown-timeout")));
    });
    try{await Promise.race([drain,deadline]);}finally{clear();}
  }
  return Object.freeze({
    /** @template T @param {(db:Readonly<Capability>)=>Promise<T>} work */
    withClient(work){return submit(work);},
    // Only the dedicated test facade owns this transaction. Never wrap a
    // production transaction function in another BEGIN.
    /** @template T @param {(db:Readonly<Capability>)=>Promise<T>} work */
    transaction(work) {
      return submit(work,true);
    },
    /** @param {string} text @param {unknown[]} [values] */
    async query(text,values){
      requireCheck(arguments.length<=2 && typeof text==="string" &&
        (values===undefined||Array.isArray(values)),"query");
      return submit(db=>db.query(text,values));
    },
    close(){
      if(closing && finished && (faults.size||outstanding.size))return Promise.reject(new GuardError("shutdown",[...faults]));
      if(!closing){
        closing=Promise.resolve().then(shutdown);
        for(const stop of cancel)stop();
      }
      return closing;
    }
  });
}
