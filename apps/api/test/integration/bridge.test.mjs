import test from "node:test";
import assert from "node:assert/strict";
import {generateKeyPair,exportJWK,SignJWT} from "jose";
import {once} from "node:events";
import {install,getPool,withTransaction} from "./bridge.mjs";
import {createGuard} from "../postgres/guardLifecycle.mjs";
import {FakePool,pins,target} from "../postgres/driverDoubles.mjs";
import {recordControl} from "./real.mjs";

test("only a verified metadata rollback is excluded from the event journal",async()=>{
  const journal=[];
  const result=command=>async()=>({command});
  for(const q of ["BEGIN","COMMIT"])await recordControl(journal,q,result(q));
  await recordControl(journal,"ROLLBACK",result("ROLLBACK"),true);
  journal.push("event");
  assert.deepEqual(journal,["BEGIN","COMMIT","event"]);
  await recordControl(journal,"ROLLBACK",result("ROLLBACK"));
  assert.equal(journal.at(-1),"ROLLBACK");
  await assert.rejects(recordControl(journal,"COMMIT",result("COMMIT"),true));
  await assert.rejects(recordControl(journal,"ROLLBACK",result("COMMIT"),true));
});

test("isolated app routes health and synthetic JWT lookup through guard",async()=>{
  const pool=new FakePool(),lookups=[];
  pool.permits=t=>t==="SELECT 1"||t==="nested"||t.includes("FROM crm_users")||t.includes("FROM crm_attendance");
  const checkout=pool.checkout.bind(pool);
  pool.checkout=c=>{
    checkout(c);
    pool.instrumented.add(c);
    const query=c.query.bind(c);
    c.query=async(text,args)=>{
      if(text.includes("FROM crm_attendance")){
        assert.equal(args[0],"active");
        assert.match(args[1],/^\d{4}-\d{2}-\d{2}$/);
        return {command:"SELECT",rowCount:0,rows:[]};
      }
      if(!text.includes("FROM crm_users"))return query(text,args);
      assert.match(text,/WHERE uid = \$1/);
      const uid=args[0];
      lookups.push(uid);
      const rows=uid==="unknown"?[]:[{uid,email:"synthetic@example.invalid",full_name:"Offline",role:"admin",assigned_products:["campus"],is_active:uid!=="inactive"}];
      return {command:"SELECT",rowCount:rows.length,rows};
    };
    return c;
  };
  const guard=createGuard(target(),{pool,pins,style:"callback",snapshot:pool.snapshot,readSession:pool.readSession});
  const project="health-only.invalid";
  const pair=await generateKeyPair("RS256"),other=await generateKeyPair("RS256");
  const {app,close}=await install(guard,{...await exportJWK(pair.publicKey),kid:"local",alg:"RS256"},
    {NODE_ENV:"test",FIREBASE_PROJECT_ID:project,TRUST_PROXY_HOPS:0,corsOrigins:[]});
  const server=app.listen(0,"127.0.0.1");
  await once(server,"listening");
  const base="http://127.0.0.1:"+server.address().port+"/api/crm/";
  const get=(route,token)=>fetch(base+route,{headers:token?{authorization:"Bearer "+token}:{}});
  const captured=getPool();
  try{
    assert.equal((await get("health")).status,200);
    assert.equal((await get("me")).status,401);
    assert.equal((await get("me","bad")).status,401);
    const now=Math.floor(Date.now()/1000);
    const claims={sub:"active",iat:now,exp:now+90,auth_time:now,aud:project,iss:"https://securetoken.google.com/"+project};
    for(const [change,status,key] of [[{},401,other.privateKey],[{iss:"wrong"},401],[{aud:"wrong"},401],[{exp:now-5},401],[{iat:now+300},401],[{auth_time:now+300},401],[{sub:"unknown"},403],[{sub:"inactive"},403],[{},200]]){
      const token=await new SignJWT({...claims,...change}).setProtectedHeader({alg:"RS256",kid:"local"}).sign(key??pair.privateKey);
      const response=await get("me",token);
      assert.equal(response.status,status);
      if(status===200){
        const {data}=await response.json();
        assert.equal(data.user.role,"admin");
        assert.equal(data.attendance,null);
        assert.deepEqual(data.user.assignedProducts,["campus"]);
      }
    }
    assert.deepEqual(lookups,["unknown","inactive","active"]);
    const client=await captured.connect();
    await client.query("SELECT 1");await client.release();
    await assert.rejects(client.query("SELECT 1"),/revoked/);
    await new Promise((yes,no)=>captured.connect((err,c,release)=>err?no(err):c.query("SELECT 1").then(()=>release()).then(yes,no)));
    await Promise.all([captured.query("SELECT 1"),captured.query("SELECT 1")]);
    await withTransaction(db=>db.query("nested"));
    assert.deepEqual(pool.clients.at(-1).calls,["BEGIN","nested","COMMIT"]);
    assert.equal(pool.clients.length,10);
    for(const phases of pool.phases.values())assert.deepEqual(phases,["probe","runtime"]);
  }finally{
    await new Promise(resolve=>server.close(resolve));
    await close();
  }
  assert.throws(()=>captured.query("SELECT 1"),/No test guard/);
});
