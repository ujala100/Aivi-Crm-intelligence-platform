// Test-only. Invoked by the hash-pinned private launcher, never by npm test.
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {EventEmitter,once} from "node:events";
import {AsyncLocalStorage} from "node:async_hooks";
import {randomUUID} from "node:crypto";
import {generateKeyPair,exportJWK,SignJWT} from "jose";
import {install,getPool,withTransaction} from "./bridge.mjs";
import {captureExpectedApiErrors} from "./captureExpectedApiErrors.mjs";

const stateSql="SELECT account_id,stage,version,assigned_rep_uid,archived_at,linkedin_url,city, (SELECT count(*)::int FROM crm_activity_logs l WHERE l.account_id=a.account_id) audits, (SELECT count(*)::int FROM crm_activity_logs l WHERE l.account_id=a.account_id AND action_type='account.claimed') claims, (SELECT count(*)::int FROM crm_call_logs l WHERE l.account_id=a.account_id) calls FROM crm_accounts a WHERE import_batch_id=$1 ORDER BY account_id";
const fixtureUsersSql="SELECT uid FROM crm_users WHERE starts_with(uid,$1||'_') ORDER BY uid";
const blocks="SELECT $1::integer=ANY(pg_catalog.pg_blocking_pids($2::integer)) AS blocked,pg_backend_pid() AS observer";
const existence="SELECT count(*)::integer n FROM crm_accounts WHERE name=$1";
const today="SELECT date_ist::text, sign_in_at, sign_out_at, last_seen_at, total_shift_minutes, status FROM crm_attendance WHERE uid = $1 AND date_ist = $2::date";
// Database-enforced CHECK, distinct from an application validation error.
const incompatible="UPDATE crm_accounts SET security_score=101 WHERE account_id=$1 AND import_batch_id=$2";
const normalize=t=>t.trim().replace(/\s+/g," ");
const appSelect=/^SELECT .+ FROM crm_(users|accounts|call_logs|activity_logs) WHERE /;
export function policy(run,ids,uids){
  const allowed=new Set(Object.values(ids).map(String)),users=new Set(Object.values(uids));
  const scratch=run+"_rollback";
  const permit=text=>{
    const q=normalize(text);
    if(/[;\0]|--|\/\*/.test(text))return false;
    return q===today||[stateSql,fixtureUsersSql,blocks,existence,incompatible,"SELECT 1"].includes(text)||
      appSelect.test(q)||/^INSERT INTO crm_(activity_logs|call_logs|accounts) \(/.test(q)||
      /^UPDATE crm_accounts SET /.test(q);
  };
  const owned=id=>assert(allowed.has(String(id)));
  const user=id=>assert(users.has(id));
  function authorize(text,v,ctx){
    assert(permit(text));
    const q=normalize(text);
    if(q===today){user(v[0]);assert(/^\d{4}-\d{2}-\d{2}$/.test(v[1]));return;}
    if(text===stateSql)return assert.equal(v[0],run);
    if(text===fixtureUsersSql)return assert.equal(v[0],run);
    if(text===existence)return assert.equal(v[0],scratch);
    if(text===blocks||text==="SELECT 1")return;
    if(text===incompatible){owned(v[0]);assert.equal(v[1],run);return;}
    if(q.startsWith("SELECT ")){
      if(q.includes("FROM crm_users ")){
        assert(users.has(v[0])||v[0]===run+"_unknown");
      }else if(q.includes("WHERE account_id = ANY"))v[0].forEach(owned);
      else if(q.includes("WHERE account_id = $1"))owned(v[0]);
      else if(q.includes("WHERE idempotency_key")){
        owned(v[0]);user(v[2]);assert.equal(v[12],"manual:"+v[2]+":"+run);
      }
      else assert(["campus","hmw"].includes(v[0]));
      return;
    }
    assert(ctx);
    if(q.startsWith("INSERT INTO crm_accounts ")){
      assert(ctx.create&&v[1]===scratch&&v[0]==="campus");
    }else if(q.startsWith("INSERT INTO crm_activity_logs ")||q.startsWith("INSERT INTO crm_call_logs ")){
      if(!ctx.create)owned(v[0]);else assert.equal(v[0],ctx.created);
      user(v[2]);
    }else if(q.startsWith("UPDATE crm_accounts SET ")){
      assert(!/\bOR\b| FROM /.test(q));
      if(q.includes("WHERE account_id = ANY($2::bigint[])")){
        user(v[0]);v[1].forEach(owned);
      }else{
        const token=q.match(/WHERE account_id = \$(\d+)(?: |$)/);
        assert(token);owned(v[Number(token[1])-1]);
        if(q.startsWith("UPDATE crm_accounts SET stage = $1")&&v[2]!==null)user(v[2]);
      }
    }else assert.fail();
  }
  return {permit,authorize,scratch};
}

function bounded(p,ms){
  let timer;
  const stop=new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error("barrier")),ms);});
  return Promise.race([p,stop]).finally(()=>clearTimeout(timer));
}

// A post-commit SSE lookup can run its own read-only identity probe.
// Only the private adapter can tag its closing rollback, never a route.
export async function recordControl(journal,q,send,probeEnd=false){
  assert(["BEGIN","ROLLBACK","COMMIT"].includes(q));
  if(probeEnd)assert.equal(q,"ROLLBACK");
  const value=await send();
  assert.equal(value.command,q);
  if(!probeEnd)journal.push(q);
  return value;
}

export async function exercise({run,ids,uids,make,report,part}){
 const {permit,authorize,scratch}=policy(run,ids,uids);
 const context=new AsyncLocalStorage(),events=[],contexts=new Map();
 const sqlErrors=[],security=[],journal=[];
 let race,invalid=false;
 // The private adapter calls this only after per-lease identity validation.
 // Driver-owned metadata probes never pass through application instrumentation.
 const intercept=async(c,text,values,send,probeEnd=false)=>{
   const q=normalize(text),ctx=context.getStore();
   if(probeEnd||["BEGIN","ROLLBACK","COMMIT"].includes(q)){
     if(q==="COMMIT")assert(!ctx?.create);
     return recordControl(journal,q,send,probeEnd);
   }
   try{authorize(text,values??[],ctx);}catch{invalid=true;throw Error("scope");}
   if(ctx){
     ctx.log.push(q.split(" ",1)[0]);
     if(q.includes("FROM crm_users WHERE uid")&&q.includes("assigned_products"))ctx.lookup++;
     if(q.startsWith("UPDATE "))ctx.updated++;
   }
   if(race&&ctx?.side&&q.endsWith("FOR UPDATE")){
     const r=race;
     assert.equal(Number(values[0]),r.id);
     r.pid[ctx.side]=c.processID;
     await bounded(r[ctx.side].promise,14000);
     const pending=send();
     if(ctx.side==="first"){
       const value=await pending;
       r.locked.resolve();
       await bounded(r.release.promise,4000);
       return value;
     }
     r.waiting.resolve();
     return pending;
   }
   let result;
   try{result=await send();}catch(e){
     if(/^[A-Z0-9]{5}$/.test(e.code))sqlErrors.push(e.code);
     if(e.code==="42P08"&&q.startsWith("UPDATE crm_accounts SET stage")){
       const param=/inconsistent types deduced for parameter \$(\d+)/i.exec(e.message)?.[1]??"unknown";
       const pair=/^(smallint|integer) versus (smallint|integer)$/i.test(e.detail)?e.detail:"undetermined";
       report("INFO stage UPDATE parameter "+param+" "+pair);
     }
     throw e;
   }
   if(ctx?.injectCall&&q.startsWith("UPDATE crm_accounts SET last_activity_at")){ctx.injected=true;throw Error("controlled failure");}
   if(ctx?.create&&q.startsWith("INSERT INTO crm_accounts "))ctx.created=result.rows[0].account_id;
   if(ctx&&q.startsWith("INSERT INTO crm_activity_logs ")&&(ctx.create||ctx.inject)){
     ctx.injected=true;
     throw Error("controlled fault");
   }
   return result;
 };
 const runtime=make("callback",permit,intercept);
 const reader=make("promise",t=>[stateSql,fixtureUsersSql,blocks,existence,"SELECT 1"].includes(t),intercept);
 const db=runtime.guard,observer=reader.guard;
 const project="health-only.invalid";
 const keys=await generateKeyPair("RS256"),bad=await generateKeyPair("RS256");
 const {app,close}=await install(db,{...await exportJWK(keys.publicKey),kid:"fixture",alg:"RS256"},
   {NODE_ENV:"test",FIREBASE_PROJECT_ID:project,TRUST_PROXY_HOPS:0,corsOrigins:[]});
 const {registerSseClient}=await import("../../dist/services/sseBus.js");
 // Observe the actual broadcaster without a second network client.
 const sink=new EventEmitter();
 Object.assign(sink,{end(){this.writableEnded=true;},setHeader(){},flushHeaders(){},write(msg){
   if(msg.startsWith("event: ")){
     events.push(JSON.parse(msg.split("\ndata: ")[1]));
     journal.push("event");
   }
 }});
 await registerSseClient(uids.root,sink);
 const server=createServer((req,res)=>{
   const ticket=req.headers["x-db7-ticket"],ctx=contexts.get(ticket);
   if(!ctx){res.writeHead(403);res.end();return;}
   contexts.delete(ticket);
   context.run(ctx,()=>app(req,res));
 });
 server.listen(0,"127.0.0.1");await once(server,"listening");
 const base="http://127.0.0.1:"+server.address().port+"/api/crm/";
 const state=async()=>{
   const rows=(await observer.query(stateSql,[run])).rows;
   assert.equal(rows.length,18);
   return Object.fromEntries(Object.entries(ids).map(([k,id])=>{
     const row=rows.find(x=>Number(x.account_id)===id);
     assert(row);
     return [k,row];
   }));
 };
 async function request(who,path,method="GET",body,extra={}){
   const ticket=randomUUID(),ctx={lookup:0,updated:0,log:[],...extra};
   const headers={"x-db7-ticket":ticket,"content-type":"application/json"};
   if(extra.key)headers["Idempotency-Key"]=run;
   if(who){
     const now=Math.floor(Date.now()/1000);
     const payload={iss:"https://securetoken.google.com/"+project,aud:project,iat:now,exp:now+180,auth_time:now,sub:uids[who]??run+"_unknown",...extra.claims};
     const token=await new SignJWT(payload).setProtectedHeader({alg:"RS256",kid:"fixture"}).sign(extra.bad?bad.privateKey:keys.privateKey);
     headers.authorization="Bearer "+(extra.malformed?"bad":token);
   }
   contexts.set(ticket,ctx);
   const raw=await fetch(base+path,{method,headers,body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(65000)});
   const response=await raw.json();
   if(invalid)throw Error("scope");
   const code=response.error?.code??"OK";
   assert(/^[A-Z_]+$/.test(code));
   return {ctx,status:raw.status,code,data:response.data,details:response.error?.details};
 }
 function record(label,ok,detail=""){
   report((ok?"PASS ":"FAIL ")+label+" "+detail);
   if(!ok)security.push(label);
 }
 function check(label,r,expected,...extra){
   record(label,r.status===expected&&(!extra.length||extra[0]===true),r.status+" "+r.code);
 }
 const url=k=>"accounts/"+ids[k];
 const transition=(who,k,to,version,extra)=>request(who,url(k)+"/transition","POST",{to_stage:to,version},extra);
 const bump=(who,k,version,body)=>request(who,url(k),"PATCH",{...body,version});
 const call=(who,k)=>request(who,url(k)+"/calls","POST",{outcome:"connected",duration_sec:6},{key:true});
 const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const scenarios=[];
 function scenario(label,fn){scenarios.push([label,fn]);}


 scenario("Evidence",async()=>{
   const before=await state();
   const ready=before.stage3.stage===3&&before.stage3.assigned_rep_uid===uids.a&&!before.stage3.archived_at&&
     before.stage4.stage===4&&before.stage4.assigned_rep_uid===uids.a&&!before.stage4.archived_at;
   record("Evidence fixture preconditions",ready);
   assert(ready);
   // The guard sanitizes driver failures. Require the injection markers separately.
   await captureExpectedApiErrors(Array(3).fill("PostgreSQL test guard rejected query"),async()=>{
     const creation=await request("campus","accounts","POST",{workspace:"campus",name:scratch},{create:true});
     const absent=(await observer.query(existence,[scratch])).rows[0].n===0;
     check("Inserted account and audit rolled back",creation,500,
       creation.ctx.injected===true&&creation.ctx.created!==undefined&&absent);
     const fault=await request("a",url("stage4"),"PATCH",{version:before.stage4.version,city:"Synthetic rollback"},{inject:true});
     check("Edit failed after audit insert",fault,500,fault.ctx.injected===true&&fault.ctx.updated===1);
     const callFault=await request("a",url("stage4")+"/calls","POST",{outcome:"connected",duration_sec:17},{injectCall:true});
     check("Call failed after account update",callFault,500,callFault.ctx.injected===true&&callFault.ctx.updated===1);
   });
   const afterFault=await state();
   record("Rollback independently confirmed",same(before,afterFault)&&events.length===0);
   const eventStart=events.length,journalStart=journal.length;
   const committed=await request("a",url("stage4")+"/calls","POST",{outcome:"connected",duration_sec:18});
   check("Committed call status",committed,201);
   record("Committed call is new",committed.data?.duplicate===false);
   const callJournal=journal.slice(journalStart);
   const commitIndex=callJournal.indexOf("COMMIT"),eventIndex=callJournal.indexOf("event");
   const confirmed=await state();
   const callEvent=events[eventStart];
   record("Call persisted count",confirmed.stage4.calls===before.stage4.calls+1);
   record("Call audit unchanged",confirmed.stage4.audits===before.stage4.audits);
   record("Exactly one new call event",events.length-eventStart===1);
   record("Call event type and account",callEvent?.type==="call.logged"&&callEvent.accountId===ids.stage4);
   record("Call transaction committed",commitIndex>=0);
   record("Call event follows commit",commitIndex>=0&&eventIndex>=0&&commitIndex<eventIndex);
   const moveStart=journal.length;
   const move=await transition("a","stage3",4,confirmed.stage3.version);
   const after=await state();
   check("Transition SQL execution",move,200,after.stage3.stage===4);
   record("Transition audit and version",after.stage3.audits===confirmed.stage3.audits+1&&after.stage3.version===confirmed.stage3.version+1);
   const trace=journal.slice(moveStart);
   record("Stage event after commit",trace.indexOf("COMMIT")>=0&&trace.indexOf("event")>trace.indexOf("COMMIT")&&
     events.length===eventStart+2&&events.at(-1)?.type==="account.stage_changed"&&events.at(-1)?.accountId===ids.stage3);
   report("INFO transition updates "+move.ctx.updated+" audit delta "+(after.stage3.audits-confirmed.stage3.audits)+" version delta "+(after.stage3.version-confirmed.stage3.version)+" event delta "+(events.length-1));
   const stale=await transition("a","other",3,before.other.version+1);
   check("Foreign version withheld",stale,403,!stale.details);
   report("INFO foreign actual version matched "+(stale.details?.currentVersion===before.other.version));
   const duplicate=await call("a","stage4");
   check("Cross account key withheld",duplicate,409,duplicate.code==="IDEMPOTENCY_CONFLICT"&&!duplicate.data&&!duplicate.details&&duplicate.ctx.updated===0);
   const current=await state();
   record("Eligible bulk persisted",current.stage6.assigned_rep_uid===uids.b&&current.stage7.assigned_rep_uid===uids.b);
   record("Idempotency duplicate no second write",current.stage4.calls===after.stage4.calls&&current.stage3.calls===after.stage3.calls);
 });
 scenario("Access",async()=>{
   check("Health",await request(null,"health"),200);
   const captured=getPool();
   const lease=await captured.connect();
   await lease.query("SELECT 1");await lease.release();
   await assert.rejects(lease.query("SELECT 1"),/revoked/);
   await new Promise((yes,no)=>captured.connect((e,c,release)=>e?no(e):c.query("SELECT 1").then(()=>release()).then(yes,no)));
   await withTransaction(async tx=>{await tx.query("SELECT 1");await tx.query("SELECT 1");});
   record("Pool interception",true);
   for(const [label,who,opts] of [
     ["Missing",null,{}],["Malformed","a",{malformed:true}],["Signature","a",{bad:true}],
     ["Issuer","a",{claims:{iss:"other"}}],["Audience","a",{claims:{aud:"other"}}],
     ["Expired","a",{claims:{exp:1}}],["Future","a",{claims:{iat:4000000000}}],
     ["Auth time","a",{claims:{auth_time:4000000000}}]
   ]){
     const r=await request(who,"me","GET",undefined,opts);
     check(label,r,401,r.ctx.lookup===0);
   }
   for(const who of ["unknown","inactive","multi","a","empty","emptyadmin","campus"]){
     const r=await request(who,"me","GET",undefined,{claims:{role:"super_admin",uid:uids.root}});
     const denied=["unknown","inactive"].includes(who);
     const products=who.startsWith("empty")?[]:who==="multi"?["campus","hmw"]:["campus"];
     check("Identity "+who,r,denied?403:200,r.ctx.lookup===1&&(denied||
       (r.data?.user.uid===uids[who]&&r.data.user.role===(["campus","emptyadmin"].includes(who)?"admin":"associate")&&same(r.data.user.assignedProducts,products))));
   }
   for(const [who,k,status] of [["root","otherh",200],["root","other",200],["campus","other",200],["campus","otherh",403],["hmw","other",403],["hmw","otherh",200],["a","otherh",403],["a","stage2",200],["a","other",403],["a","stage1",200],["a","free",403],["a","archived",404],["multi","openh",200],["empty","stage1",403],["emptyadmin","stage1",403]]){
     const r=await request(who,url(k));
     check("Detail "+who+" "+k,r,status,status===200?Number(r.data?.account?.account_id)===ids[k]:!r.data);
   }
   const listingState=await state();
   const visible=Object.keys(ids).filter(k=>
     (/^stage/.test(k)||["owned","reverse"].includes(k))&&
     !listingState[k].archived_at&&
     (listingState[k].assigned_rep_uid===uids.a||
       (listingState[k].stage===1&&!listingState[k].assigned_rep_uid)));
   const list=await request("a","accounts?workspace=campus&q="+run);
   check("Associate list",list,200,same(list.data?.accounts.map(x=>Number(x.account_id)).sort(),visible.map(k=>ids[k]).sort()));
   const counts=await request("a","accounts/stage-counts?workspace=campus&q="+run);
   check("Associate counts",counts,200,counts.data?.stages.reduce((n,x)=>n+x.count,0)===visible.length);
   const metrics=await request("a","analytics/summary?workspace=campus");
   check("Analytics",metrics,200,metrics.data?.workspace==="campus");
   for(const path of ["accounts","accounts/stage-counts","analytics/summary"]){
     check("Workspace "+path.replaceAll("/"," "),await request("campus",path+"?workspace=hmw"),403);
   }
   for(const sub of ["activity","calls"]){
     for(const k of ["other","free","stage2"]){
       const r=await request("a",url(k)+"/"+sub);
       check(sub+" "+k,r,k==="stage2"?200:403,k==="stage2"||!r.data);
     }
   }
 });
 scenario("Inventory",async()=>{
   const rows=await state();
   const actualUsers=(await observer.query(fixtureUsersSql,[run])).rows.map(row=>row.uid).sort();
   const expectedUsers=Object.values(uids).sort();
   const accounts=Object.values(rows);
   const stageCount=new Set(accounts.map(row=>row.stage)).size;
   const archived=accounts.filter(row=>row.archived_at).length;
   record("Fixture account identities",accounts.length===18);
   record("Fixture user identities",actualUsers.length===10&&same(actualUsers,expectedUsers));
   record("Fixture stage and archive counts",stageCount===11&&archived===1);
   for(const [key,row] of Object.entries(rows)){
     report("INFO "+key+" stage "+row.stage+" version "+row.version+" assigned "+Boolean(row.assigned_rep_uid)+" archived "+Boolean(row.archived_at)+" audits "+row.audits+" claims "+row.claims+" calls "+row.calls);
   }
   record("Stage1 race precondition",rows.stage1.stage===1&&!rows.stage1.assigned_rep_uid&&!rows.stage1.archived_at);
   record("Reverse race precondition",rows.reverse.stage===1&&!rows.reverse.assigned_rep_uid&&!rows.reverse.archived_at);
   record("Evidence transition precondition",rows.stage3.stage===3&&rows.stage3.assigned_rep_uid===uids.a&&!rows.stage3.archived_at);
   record("Evidence call precondition",rows.stage4.stage===4&&rows.stage4.assigned_rep_uid===uids.a&&!rows.stage4.archived_at);
 });
 scenario("Rollback",async()=>{
   const before=await state();
   const cross=await request("campus",url("otherh"),"DELETE");
   check("Archive denial",cross,403);
   record("Archive preauthorization",cross.ctx.updated===0,"updates "+cross.ctx.updated);
   check("Associate archive",await request("a",url("stage2"),"DELETE"),403);
   check("Foreign edit",await bump("a","other",before.other.version,{city:"Synthetic"}),403);
   check("Outside pool edit",await bump("a","free",before.free.version,{city:"Synthetic"}),403);
   check("Foreign call",await call("a","other"),403);
   check("Outside pool call",await call("a","free"),403);
   check("Workspace create",await request("campus","accounts","POST",{workspace:"hmw",name:scratch},{create:true}),403);
   check("Validation",await transition("a","stage4",5,before.stage4.version),422);
   const stale=await transition("a","other",3,before.other.version+10);
   check("Unauthorized stale",stale,403,stale.details===undefined);
   report("INFO current version disclosed "+Boolean(stale.details?.currentVersion));
   const ownStale=await transition("a","stage2",3,before.stage2.version+1);
   check("Authorized stale",ownStale,409,ownStale.code==="VERSION_CONFLICT");
   await captureExpectedApiErrors(Array(2).fill("PostgreSQL test guard rejected query"),async()=>{
     const created=await request("campus","accounts","POST",{workspace:"campus",name:scratch},{create:true});
     check("Create rollback",created,500,created.ctx.injected===true&&(await observer.query(existence,[scratch])).rows[0].n===0);
     const failed=await request("a",url("stage4"),"PATCH",{version:before.stage4.version,city:"Synthetic rollback"},{inject:true});
     check("Midtransaction rollback",failed,500,failed.ctx.injected===true&&failed.ctx.updated===1);
   });
   const prior=sqlErrors.length;
   await assert.rejects(db.transaction(async tx=>{await tx.query(incompatible,[ids.stage3,run]);}));
   record("Genuine check violation",sqlErrors.length===prior+1&&sqlErrors.at(-1)==="23514");
   const after=await state();
   record("Rollback persisted state audit and events",same(before,after)&&events.length===0);
   report("INFO archive persisted "+Boolean(after.otherh.archived_at));
 });
 scenario("Mutations",async()=>{
   const before=await state();
   check("Own edit",await bump("a","stage3",before.stage3.version,{city:"Synthetic"}),200);
   const attempts=await Promise.all([call("a","stage3"),call("a","stage3")]);
   const [res,again]=attempts.sort((a,b)=>b.status-a.status);
   check("Call logged",res,201,!res.data?.duplicate);
   check("Call retry",again,200,again.data?.duplicate);
   const other=await call("a","stage4");
   check("Cross lead conflict",other,409,!other.data&&!other.details&&other.code==="IDEMPOTENCY_CONFLICT");
   record("Replay identity",Boolean(res.data?.call?.id)&&res.data.call.id===again.data?.call?.id);
   const changed=await request("a",url("stage3")+"/calls","POST",{outcome:"connected",duration_sec:7},{key:true});
   check("Changed payload conflict",changed,409,!changed.data&&!changed.details&&changed.code==="IDEMPOTENCY_CONFLICT"&&changed.ctx.updated===0);
   const denied=await call("a","other");
   check("Unauthorized key lookup",denied,403,!denied.data&&!denied.details&&denied.ctx.updated===0);
   record("Call event",events.filter(x=>x.type==="call.logged").length===1);
   const bulk=(who,k,rep)=>request(who,"accounts/bulk-assign","POST",{account_ids:[ids[k]],assigned_rep_uid:uids[rep]});
   check("Associate bulk",await bulk("a","stage6","b"),403);
   check("Cross workspace bulk",await bulk("campus","otherh","a"),403);
   const eligible=await bulk("campus","stage6","h");
   check("Mismatched assignee",eligible,422,eligible.ctx.updated===0);
   const batch=(keys,rep)=>request("root","accounts/bulk-assign","POST",{account_ids:keys.map(k=>ids[k]),assigned_rep_uid:uids[rep]});
   for(const [key,target,status] of [["otherh","b",422],["stage7","inactive",422],["stage7","campus",422],["archived","b",404]]){
     const bad=await batch(["stage6",key],target);
     check("Ineligible batch "+key+" "+target,bad,status,bad.ctx.updated===0);
   }
   const untouched=await state();
   record("Denied batches have no side effects",["stage6","stage7","otherh","archived"].every(k=>same(before[k],untouched[k])));
   check("Valid batch",await batch(["stage6","stage7"],"b"),200);
   check("Reclaim associate",await request("a","accounts/reclaim","POST",{workspace:"campus"}),403);
   check("Reclaim workspace",await request("campus","accounts/reclaim","POST",{workspace:"hmw"}),403);
   check("Archive authorized",await request("campus",url("stage0"),"DELETE"),200);
   check("Archived hidden",await request("campus",url("stage0")),404);
   const eventIndex=events.length;
   const successful=await transition("a","stage2",3,before.stage2.version);
   check("Own transition",successful,200);
   record("Postcommit event",events.length===eventIndex+1&&journal.at(-2)==="COMMIT"&&journal.at(-1)==="event");
   const after=await state();
   record("Atomic edit call",after.stage3.version===before.stage3.version+1&&after.stage3.city==="Synthetic"&&after.stage3.audits===before.stage3.audits+1&&after.stage3.calls===before.stage3.calls+1);
   record("Persisted transition",after.stage2.stage===3&&after.stage2.version===before.stage2.version+1&&after.stage2.audits===before.stage2.audits+1);
   record("Persisted archive",!!after.stage0.archived_at&&after.stage0.audits===before.stage0.audits+1&&same(before.otherh,after.otherh));
   record("Assignment atomicity",["stage6","stage7"].every(k=>after[k].assigned_rep_uid===uids.b&&
     after[k].audits===before[k].audits+1&&after[k].version===before[k].version+1));
 });
 scenario("Archive",async()=>{
   const before=await state();
   assert(!before.stage5.archived_at);
   const denied=await request("hmw",url("stage5"),"DELETE");
   check("Archive denied before update",denied,403,denied.ctx.updated===0);
   record("Denied archive unchanged",same(before.stage5,(await state()).stage5));
   const accepted=await request("campus",url("stage5"),"DELETE");
   check("Authorized archive",accepted,200,accepted.ctx.updated===1);
   const repeat=await request("campus",url("stage5"),"DELETE");
   check("Repeat archive",repeat,404,repeat.ctx.updated===0);
   const after=(await state()).stage5;
   record("Archive atomicity",!!after.archived_at&&after.version===before.stage5.version+1&&after.audits===before.stage5.audits+1);
 });
 scenario("Ownership",async()=>{
   const before=await state();
   assert(before.free.stage===2&&before.free.assigned_rep_uid===null&&!before.free.archived_at);
   const r=await transition("a","free",3,before.free.version);
   report("INFO outside pool update attempts "+r.ctx.updated);
   const after=await state();
   check("Outside pool transition",r,403,same(before.free,after.free)&&r.code==="FORBIDDEN"&&r.details===undefined&&r.ctx.updated===0&&events.length===0);
   const stale=await transition("a","free",3,before.free.version+1);
   const finalState=await state();
   check("Outside pool stale transition",stale,403,stale.code==="FORBIDDEN"&&stale.details===undefined&&stale.ctx.updated===0&&same(before.free,finalState.free)&&events.length===0);
   report("INFO unassigned stage "+after.free.stage+" version "+after.free.version+" audits "+after.free.audits+" events "+events.length);
 });

 for(const [k,winner,loser] of [["stage1","a","b"],["reverse","b","a"]]){
   scenario(k,async()=>{
     const prior=(await state())[k];
     assert(prior.stage===1&&!prior.assigned_rep_uid&&!prior.archived_at);
     const link="https://www.linkedin.com/in/"+run+"-"+k;
     if(prior.linkedin_url!==link){
       const prep=await bump("campus",k,prior.version,{linkedin_url:link});
       assert.equal(prep.status,200);
     }
     const before=(await state())[k];
     assert.equal(before.linkedin_url,link);
     const r=race={id:ids[k],pid:{},first:Promise.withResolvers(),second:Promise.withResolvers(),
       locked:Promise.withResolvers(),waiting:Promise.withResolvers(),release:Promise.withResolvers()};
     const count=events.length;
     // Both requests park at the real SELECT FOR UPDATE, before taking a lock.
     // Release the first only after a third backend observes the second blocked.
     const tasks=[transition(winner,k,2,before.version,{side:"first"}),transition(loser,k,2,before.version,{side:"second"})];
     const result=Promise.allSettled(tasks);
     let proof=false;
     try{
       await observer.withClient(async tx=>{
         const deadline=Date.now()+15000;
         while(!r.pid.first||!r.pid.second){
           if(Date.now()>deadline)throw Error("pair");
           await new Promise(resolve=>setTimeout(resolve,10));
         }
         assert.notEqual(r.pid.first,r.pid.second);
         r.first.resolve();await bounded(r.locked.promise,1500);
         r.second.resolve();await bounded(r.waiting.promise,1200);
         const start=Date.now();
         do{
           const {rows}=await tx.query(blocks,[r.pid.first,r.pid.second]);
           assert(!Object.values(r.pid).includes(rows[0].observer));
           proof=rows[0].blocked;
         }while(!proof&&Date.now()-start<1600);
         r.release.resolve();
       });
     }finally{
       r.first.resolve();r.second.resolve();r.release.resolve();await result;race=undefined;
     }
     const [a,b]=await Promise.all(tasks);
     const after=(await state())[k];
     record("Contention "+k,proof);
     check("Winner "+k,a,200);
     report("INFO loser "+k+" "+b.status+" "+b.code+" version disclosure "+Boolean(b.details?.currentVersion));
     check("Confirmed claim conflict "+k,b,409,b.code==="STAGE_CLAIM_CONFLICT"&&!b.details&&!b.data&&b.ctx.updated===0);
     record("No loser version disclosure "+k,!Object.hasOwn(b.details??{},"currentVersion"));
     record("One claim "+k,b.status>=400&&b.status<500&&after.stage===2&&after.assigned_rep_uid===uids[winner]&&after.version===before.version+1&&after.audits===before.audits+1&&after.claims===before.claims+1);
     const event=events[count];
     record("One event "+k,events.length===count+1&&event?.type==="account.stage_changed"&&event.accountId===ids[k]&&event.assignedRepUid===uids[winner]&&event.version===after.version);
     report("INFO "+k+" stage "+after.stage+" version "+after.version+" claim delta "+(after.claims-before.claims)+" event delta "+(events.length-count));
   });
 }
 try{
   if(!scenarios.some(([name])=>name===part))throw Error("unknown suite");
   for(const [name,fn] of scenarios){
     if(name!==part)continue;
     report("INFO start "+name);
     await fn();
     if(invalid)throw Error("unsafe");
   }
 }finally{
   sink.emit("close");
   await new Promise(resolve=>server.close(resolve));
   await Promise.all([close(),observer.close()]);
   assert(!server.listening&&!runtime.owned.size&&!runtime.physical.size&&!reader.owned.size&&!reader.physical.size);
   report("INFO closed "+part+" acquisitions "+runtime.history.length+" observer "+reader.history.length);
   for(const code of sqlErrors)report("INFO SQLSTATE "+code);
 }
 return security.length;
}
