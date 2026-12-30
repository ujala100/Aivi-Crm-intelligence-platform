// Import only in a dedicated process, before the application graph is loaded.
import { registerHooks } from "node:module";
import { createLocalJWKSet } from "jose";
import { AsyncLocalStorage } from "node:async_hooks";
const root=new URL("../../dist/",import.meta.url).href;
const url=(path)=>new URL(path,root).href;
let active;
const scoped=new AsyncLocalStorage();
const requireGuard=()=>{
  if(!active)throw Error("No test guard");
  return active.guard;
};
export function getEnv(){
  requireGuard();
  return active.config;
}
export function createRemoteJWKSet(){
  requireGuard();
  return active.keys;
}
export {errors,jwtVerify} from "jose";

const pool=Object.freeze({
  query(...args){return requireGuard().query(...args);},
  // Production routes currently use withTransaction. For direct checkout consumers
  // hold the guarded scope until explicit release. Never expose a native client.
  connect(callback){
    const ready=Promise.withResolvers(),held=Promise.withResolvers();
    let released=false;
    const operation=requireGuard().withClient(async db=>{
      const release=(destroy=false)=>{
        if(released)throw Error("duplicate release");
        released=true;
        if(destroy)held.reject(Error("destroy requested"));else held.resolve();
        return operation;
      };
      ready.resolve(Object.freeze({query:db.query,release}));
      await held.promise;
    });
    operation.catch(()=>{ready.reject(Error("checkout failed"));});
    if(callback){
      ready.promise.then(c=>{try{callback(null,c,c.release);}catch{if(!released)c.release(true);}},()=>callback(Error("checkout failed"))).catch(()=>{});
      return;
    }
    return ready.promise;
  },
  end:()=>closePool()
});
export function getPool(){requireGuard();return pool;}
export async function withTransaction(work){
  if(scoped.getStore())throw Error("Nested transaction unsupported");
  let routeError;
  try{
    return await requireGuard().transaction(db=>scoped.run(true,async()=>{
      try{return await work(db);}catch(e){
        if(e instanceof active.AppError)routeError=e;
        throw e;
      }
    }));
  }catch(e){
    if(routeError&&e.checkpoint==="work"&&!e.cleanup.length)throw routeError;
    throw e;
  }
}
export async function closePool(){
  const guard=requireGuard();active=undefined;await guard.close();
}

export async function install(guard,publicJwk,config){
  if(active||config.NODE_ENV!=="test"||config.FIREBASE_PROJECT_ID!=="health-only.invalid")throw Error("test only");
  const seen=new Set();
  const hooks=registerHooks({
    resolve(specifier,context,next){
      if(specifier==="pg"||specifier.startsWith("pg/")||specifier==="pg-pool"||specifier.startsWith("dotenv"))throw Error("direct database or environment import");
      if(specifier==="jose"&&context.parentURL===url("middleware/authJwt.js")){
        seen.add("jwt");
        return {url:import.meta.url,shortCircuit:true};
      }
      const resolved=next(specifier,context);
      if([url("db/pool.js"),url("config/env.js")].includes(resolved.url)){
        seen.add(resolved.url);
        return {url:import.meta.url,shortCircuit:true};
      }
      if(resolved.url.startsWith(root+"db/pool.js"))throw Error("unexpected pool variant");
      return resolved;
    }
  });
  const {AppError}=await import(url("utils/errors.js"));
  active={guard,keys:createLocalJWKSet({keys:[publicJwk]}),config:Object.freeze({...config}),AppError};
  const {createApp}=await import(url("app.js"));
  if(seen.size!==3)throw Error("application imported before test hooks");
  return {app:createApp(),close:async()=>{await closePool();hooks.deregister();}};
}
