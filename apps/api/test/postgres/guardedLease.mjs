import { types } from "node:util";
import { GuardError, requireCheck } from "./testDatabase.mjs";

/** @typedef {import("./testDatabase.mjs").Code} Code */
/** @typedef {{query:(text:string, values?:unknown[])=>Promise<unknown>}} Capability */
/** @typedef {{processID:number, getTransactionStatus:()=>string|null, query:Capability['query'],
 * on:(event:"error", listener:()=>void)=>unknown, off:(event:"error",listener:()=>void)=>unknown}} Client */
/** @typedef {<T>(operation:Promise<T>, code:Code)=>Promise<T>} Bound */

/** @param {Client} client */
export function idle(client) {
  requireCheck(client.getTransactionStatus() === "I", "transaction");
}

// Each closure is one generation. No raw client, release or event API leaves it.
// Detach rows from the driver. Reject accessors, exotic objects and cycles.
 /** @param {unknown} value @param {number} depth @returns {unknown} */
function detach(value,depth){
  if(value===null || ["string","boolean","number","bigint"].includes(typeof value))return value;
  if(!value || typeof value!=="object" || types.isProxy(value) || depth>24)throw new GuardError("result");
  if(types.isDate(value))return new Date(Date.prototype.getTime.call(value));
  if(Buffer.isBuffer(value))return Buffer.from(value);
  const array=Array.isArray(value);
  requireCheck(array || [null,Object.prototype].includes(Object.getPrototypeOf(value)),"result");
  const out=array?[]:{};
  for(const k of Reflect.ownKeys(value)){
    if(array&&k==="length")continue;
    const d=Object.getOwnPropertyDescriptor(value,k);
    if(typeof k!=="string"||!d?.enumerable||!("value" in d))throw new GuardError("result");
    Object.defineProperty(out,k,{value:detach(d.value,depth+1),enumerable:true,writable:true,configurable:true});
  }
  return out;
}
/** @param {unknown} raw @param {string} command */
function project(raw,command){
  if(!raw||typeof raw!=="object"||types.isProxy(raw)||Array.isArray(raw))throw new GuardError("result");
  const {rows,rowCount,command:tag}=Object.getOwnPropertyDescriptors(raw);
  requireCheck(tag?.value===command && Array.isArray(rows?.value) &&
    (rowCount?.value===null || Number.isSafeInteger(rowCount?.value)),"result");
  return {command,rows:detach(rows?.value,0),rowCount:rowCount?.value};
}

/** @param {Client} client @param {Bound} bound @param {(draining?:boolean)=>void} recheck
 * @param {(sql:string)=>boolean} permits */
export function guardedLease(client, bound, recheck=()=>{}, permits=text=>/^[a-z]+$/.test(text)) {
  let transaction=false;
  let committing=false;
  const control=Symbol("control");
  const pid = client.processID;
  const generation = Symbol("lease");
  /** @type {symbol|null} */
  let active = generation;
  let pending = false;
  let sealed = false;
  /** @type {GuardError|undefined} */
  let failure;
  function revoke() { active = null; }

  /** @param {Code} code */
  function reject(code) {
    revoke();
    failure ??= new GuardError(code);
    return failure;
  }

  /** @param {unknown[]} args */
  async function issue(...args) {
    if (sealed || active !== generation) throw new GuardError("revoked");
    const internal=args[0]===control;
    if(internal)args.shift();
    const [text, values] = args;
    if (args.length > 2 || typeof text !== "string" ||
        (values !== undefined && !Array.isArray(values))) throw reject("query");
    if (client.processID !== pid) throw reject("backend");
    if (pending) throw reject("overlap");
    pending = true;
    try {
      recheck();
      const command=internal?text:text.trimStart().split(/\s+/)[0]?.toUpperCase();
      if(!internal && (!permits(text)||/[;\0]/.test(text)||/^(BEGIN|COMMIT|ROLLBACK|END|ABORT|START|SAVEPOINT|RELEASE|PREPARE|SET|RESET|DISCARD)$/.test(command??"")))throw reject("transaction");
      const tag=internal?text:(["INSERT","UPDATE","DELETE"].includes(command??"")?command:"SELECT");
      if(client.getTransactionStatus()!==(transaction?"T":"I"))throw reject("transaction");
      if(internal && text==="COMMIT")committing=true;
      const op = client.query(text, values);
      if (!(op instanceof Promise)) throw reject("query");
      const result = await bound(op, "query-timeout");
      if (active !== generation) throw new GuardError("revoked");
      if (client.processID !== pid) throw reject("backend");
      const state = client.getTransactionStatus();
      const next=internal?text==="BEGIN":transaction;
      if(state!==(next?"T":"I"))throw reject("transaction");
      const clean=project(result,tag??"SELECT");
      recheck(true);
      transaction=next;
      committing=false;
      return clean;
    } catch (e) {
      if(committing) throw reject("commit-unknown");
      if (e instanceof GuardError) throw reject(e.checkpoint);
      throw reject("query");
    } finally {
      pending = false;
    }
  }

  /** @type {Readonly<Capability>} */
  const capability = Object.freeze({
    query(...args) {
      const request = issue(...args);
      // Observe abandoned rejections while preserving the caller's promise.
      request.catch(() => {});
      return request;
    }
  });

  return {
    revoke,
    uncertain:()=>committing,
    /** @param {"BEGIN"|"COMMIT"|"ROLLBACK"} text */
    control(text){return issue(control,text);},
    seal() { sealed = true; },
    /** @template T @param {(db:Readonly<Capability>)=>Promise<T>} work */
    async execute(work) {
      if (!active) throw new GuardError("revoked");
      try {
        const result = await work(capability);
        revoke();
        if (failure) throw failure;
        if (pending) throw reject("pending");
        if(client.processID !== pid)throw reject("backend");
        idle(client);
        return result;
      } catch (e) {
        if (e instanceof GuardError && (e.checkpoint==="transaction" || e.cleanup.length)) throw e;
        throw failure ?? reject("work");
      } finally {
        revoke();
      }
    }
  };
}
