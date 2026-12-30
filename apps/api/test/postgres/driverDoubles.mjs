const user = "aivi_test_app";
const db = "aivi_crm_test";
const host = "127.0.0.1";
export const marker = "synthetic-only";
/** @returns {import("./testDatabase.mjs").Target} */
export function target() {
  const encoded = Array.from(Buffer.from(marker), b => "%" + b.toString(16).toUpperCase()).join("");
  return {
    target: "Test", source: "apps/api/.env.test", inheritedNames: [],
    env: {
      NODE_ENV: "test", API_HOST: host, API_PORT: "8011",
      PG_POOL_MAX: "4", PG_IDLE_TIMEOUT_MS: "10000", PG_CONNECTION_TIMEOUT_MS: "3000",
      TRUST_PROXY_HOPS: "0", WEBHOOK_REPLAY_WINDOW_SEC: "300",
      CORS_ALLOWED_ORIGINS: "http://127.0.0.1:5173",
      FIREBASE_PROJECT_ID: "health-only.invalid",
      CONFIG_ENCRYPTION_KEY: Buffer.alloc(32).toString("base64"),
      DATABASE_URL: "postgresql://" + user + ":" + encoded + "@" + host + ":5432/" + db
    }
  };
}
export const pins = { cluster: "123456789", hba: "AB".repeat(32) };
export const local = {
  pid: 123, service: 100, parent: 100, started: "1798450837", created: "123456789",
  ip4: 123, ip6: 123,
  ...pins
};
export const session = {
  db, who: user, effective: user, addr: host, port: 5432, ver: "160016",
  standby: false, ro: "on", started: "1798450839", backendPid: 456,
  superuser: false, createdb: false, createrole: false, replication: false,
  bypassrls: false, hasMembership: false, login:true, inherit:false, searchPath:"pg_catalog, public", schemas:"pg_catalog,public", temp:false
};


/** @template T @returns {{promise:Promise<T>,resolve:(v:T)=>void,reject:(e:unknown)=>void}} */
export function deferred() {
  /** @type {(v:T)=>void} */
  let resolve = () => {};
  /** @type {(e:unknown)=>void} */
  let reject = () => {};
  const promise = new Promise((yes,no) => { resolve = yes; reject = no; });
  return {promise,resolve,reject};
}

import { EventEmitter } from "node:events";
export class FakeClient extends EventEmitter {
  /** @type {string|null} */
  status = "I";
  processID = session.backendPid;
  /** @type {string[]} */
  calls = [];
  /** @type {(destroy:boolean)=>boolean} */
  release = () => {throw Error(marker);};
  /** @type {Promise<unknown>|undefined} */
  blocked;
  getTransactionStatus() { return this.status; }
  /** @param {string} text @returns {Promise<unknown>} */
  async query(text) {
    this.calls.push(text);
    if (text === "BEGIN") this.status = "T";
    if (text === "COMMIT" || text === "ROLLBACK") this.status = "I";
    if (text === "fail") throw Error(marker);
    if(this.blocked)await this.blocked;
    return {command:["BEGIN","COMMIT","ROLLBACK"].includes(text)?text:"SELECT",rows:[{value:42}],rowCount:1};
  }
}

/** @typedef {import("./guardLifecycle.mjs").Callback} Callback */
export class FakePool {
  instrumented=new WeakSet();
  config=target();
  /** @type {string[]} */
  calls=[];
  /** @type {FakeClient[]} */
  clients=[];
  /** @type {Map<FakeClient,string[]>} */
  phases=new Map();
  /** @type {WeakMap<object,()=>void>} */
  removals=new WeakMap();
  /** @type {Callback|undefined} */
  repeat;
  /** @type {Promise<unknown>|undefined} */
  wait;
  /** @type {Promise<unknown>|undefined} */
  stop;
  fail="";
  reuse=false;
  instance={...local};
  snapshots=0;
  /** @param {import("./testDatabase.mjs").Target} expected */
  attest(expected){return expected.env.DATABASE_URL===this.config.env.DATABASE_URL;}
  /** @param {string} text */
  permits(text){return /^[a-z]+$/.test(text);}
  /** @param {()=>void} fn */
  monitor(fn){this.onFault=fn;}
  configuration(){ return this.config; }
  /** @param {FakeClient} c */
  checkout(c){
    this.clients.push(c);
    this.phases.set(c,[]);
    let used=false;
    c.release=destroy=>{
      if(used) throw Error(marker);
      used=true;
      this.calls.push(destroy?"destroy":"release");
      if(this.fail==="release")throw Error(marker);
      if(destroy && this.fail!=="removal"){
        this.calls.push("removed");
        this.removals.get(c)?.();
      }
      return true;
    };
    return c;
  }
  /** @param {Callback} [cb] @returns {Promise<FakeClient>|void} */
  connect(cb){
    this.calls.push("connect");
    this.repeat=cb;
    const get=async()=>{
      if(this.wait)await this.wait;
      if(this.fail==="acquire")throw Error(marker);
      const c=this.checkout((this.reuse && this.clients[0])||new FakeClient());
      const query=c.query.bind(c);
      if(!this.instrumented.has(c)){
        this.instrumented.add(c);
        c.query=async text=>{
          this.calls.push("work");
          if(this.fail==="rollback" && text==="ROLLBACK"){c.calls.push(text);throw Error(marker);}
          if(this.fail==="query") throw Error(marker);
          return query(text);
        };
      }
      if(this.fail==="malformed") Reflect.deleteProperty(c,"release");
      return c;
    };
    if(!cb)return get();
    void get().then(c=>cb(null,c,c.release),e=>cb(e));
  }
  /** @param {object} c @returns {Promise<void>} */
  watchRemoval(c){return new Promise(resolve=>this.removals.set(c,resolve));}
  async end(){this.calls.push("end");if(this.fail==="shutdown")throw Error(marker);await this.stop;return true;}
  snapshot=()=>{
    this.calls.push("snapshot");
    this.snapshots++;
    if(this.fail===(this.snapshots===1?"before":"after"))throw Error(marker);
    if(this.fail==="restart"&&this.snapshots===2)this.instance.created="987";
    return this.instance;
  };
  /** @type {import("./guardLifecycle.mjs").Dependencies["readSession"]} */
  readSession=async(c,phase)=>{
    this.calls.push(phase);
    if(this.fail===phase)throw Error(marker+this.config.env.DATABASE_URL);
    if(!(c instanceof FakeClient))throw Error(marker);
    this.phases.get(c)?.push(phase);
    if(this.fail==="dirty-"+phase)c.status="T";
    if(this.fail==="event-"+phase)c.emit("error", Error(marker));
    return {...session,ro:phase==="probe"?"on":"off",
      db:this.fail==="replacement"&&this.snapshots>2?"wrong":session.db,
      backendPid:this.fail==="swap"&&phase==="runtime"?999:session.backendPid};
  };
}

import { createGuard } from "./guardLifecycle.mjs";
/** @param {string} style @param {string|null} [failure] @param {boolean} [reuse] */
export function harness(style,failure,reuse=false){
  const pool=new FakePool();
  pool.fail=failure??"";
  pool.reuse=reuse;
  const input=target();
  const guard=createGuard(input,{pool,pins,style,snapshot:pool.snapshot,readSession:pool.readSession});
  return {guard,input,calls:pool.calls,instance:pool.instance,pool};
}
