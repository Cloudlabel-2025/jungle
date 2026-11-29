// Real production-server checks against disposable databases only. No dotenv import.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { platformModels } from "../lib/platform-auth.js";
import { platformCreateCollege } from "../lib/platform-management.js";
import { contextForCollege, registryModels, closeCollegeConnections } from "../lib/college-registry.js";
import { hashPassword } from "../lib/password.js";
import { globalCCPath } from "../lib/global-cc-path.js";

const replica = await MongoMemoryReplSet.create({binary:{version:"7.0.24"},replSet:{count:1}});
const base="http://127.0.0.1:3197", password="Disposable-cc-password-123";
let server, output="", checks=0;const timings=[];
try {
  for(const key of Object.keys(process.env)) if(key.startsWith("SMTP_"))delete process.env[key];
  Object.assign(process.env,{
    MONGODB_URI:replica.getUri("global_cc_http"),TENANT_MONGODB_URI:replica.getUri("global_cc_http"),MASTER_MONGODB_URI:replica.getUri("global_cc_http"),
    MASTER_DB_NAME:`gcc_http_${randomUUID().replaceAll("-","")}`,TENANCY_ENABLED:"true",SESSION_SECRET:"disposable-global-cc-http-secret-at-least-32-characters",
    CODEWILD_BUILD_CHECK:"1",APP_ORIGIN:base,CMS_PUBLIC_ORIGIN:base,DEMO_MODE:"false",COLLEGE_ROOT_DOMAIN:"",ROOT_DOMAIN:"",
    BLOB_READ_WRITE_TOKEN:"",CRON_SECRET:"",WEEK1_NOTIFICATION_WEBHOOK_URL:"",WEEK1_NOTIFICATION_WEBHOOK_TOKEN:"",WEEK1_COLLEGE_CONTACTS_JSON:"{}",
    SMTP_HOST:"",SMTP_PORT:"",SMTP_USER:"",SMTP_PASS:"",SMTP_CLIENT_SECRET:"",SMTP_CLIENT_ID:"",SMTP_TENANT_ID:"",
  });
  const {PlatformAdmin}=await platformModels();await PlatformAdmin.init();
  await PlatformAdmin.create({_id:"owner",name:"Global CC",email:"cc@cms.invalid",passwordHash:await hashPassword(password),mustChangePassword:false});
  const a=await platformCreateCollege("owner",{name:"HTTP College A",slug:"http-college-a",startDate:"2026-11-01"});
  const b=await platformCreateCollege("owner",{name:"HTTP College B",slug:"http-college-b",startDate:"2026-11-01"});
  const ca=await contextForCollege({_id:a.id}),cb=await contextForCollege({_id:b.id});
  await cb.models.User.create({_id:"b-player",name:"College B Player",role:"GAMER",cohortId:"alpha",email:"player@b.invalid"});
  for(const [id,role] of [["guide","MISSION_COMMANDER"],["player","GAMER"],["legacy","CENTRE_COMMAND"]]){
    await ca.models.User.create({_id:id,name:id,email:`${id}@a.invalid`,username:id,role,cohortId:"alpha"});
    await ca.models.Credential.create({_id:id,passwordHash:await hashPassword(password),mustChangePassword:false});
  }
  server=spawn(process.execPath,["node_modules/next/dist/bin/next","start","--hostname","127.0.0.1","-p","3197"],{env:{...process.env},windowsHide:true});
  server.stdout.on("data",bytes=>output+=bytes);server.stderr.on("data",bytes=>output+=bytes);
  let ready=false;
  for(let n=0;n<100;n++){try{if((await fetch(base+"/api/health")).ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,200));}
  assert.ok(ready,output);
  const cookieFrom=response=>response.headers.getSetCookie().map(c=>c.split(";")[0]).filter(c=>!c.endsWith("=")).join("; ");
  async function request(path,{cookie,body,method=body?"POST":"GET",status=200,origin=base,headers={}}={}){
    const started=performance.now();
    const response=await fetch(base+path,{method,redirect:"manual",signal:AbortSignal.timeout(60000),headers:{...headers,...(cookie?{Cookie:cookie}:{}),...(body?{"Content-Type":"application/json",Origin:origin}:{})},...(body?{body:JSON.stringify(body)}:{})});
    const text=await response.text();timings.push({path,method,status:response.status,ms:Math.round(performance.now()-started),bytes:Buffer.byteLength(text)});assert.equal(response.status,status,`${path}: ${text.slice(0,500)}\n${output.slice(-1200)}`);checks++;
    return {response,text,json:()=>JSON.parse(text)};
  }
  const login=await request("/api/platform/auth/login",{body:{email:"cc@cms.invalid",password}}),cookie=cookieFrom(login.response);
  assert.equal(login.json().admin.role,"CENTRE_COMMAND");
  const picker=(await request("/api/platform/colleges?picker=1",{cookie})).json();
  assert.ok(picker.colleges.length===2&&!picker.counts&&!picker.colleges[0].profile,"selector uses a small directory response without totals or profiles");
  const api=id=>`/api/cc-workspace/${id}/alpha`;
  await request(api(a.id)+"/auth/me",{status:401});
  for(const [id,name] of [[a.id,"HTTP College A"],[b.id,"HTTP College B"]]){
    const page=await request(globalCCPath(id,"alpha"),{cookie});
    assert.ok(page.text.includes(name),"workspace renders selected college");
    assert.ok(page.text.includes("One portal · All colleges"),"CMS switcher renders");
    assert.ok(page.text.includes('aria-label="CMS navigation"'),"college tools use the CMS shell");
    assert.ok(page.text.includes('aria-label="Platform navigation"'),"global CMS controls remain accessible beside college tools");
    assert.ok(!page.text.includes('class="arena '),"CMS does not embed the separate tenant shell");
    assert.ok(page.text.includes(`/platform/colleges/${id}/workspace/alpha/`),"navigation keeps college and cohort in its links");
    const me=(await request(api(id)+"/auth/me",{cookie})).json();
    assert.equal(me.user.role,"CENTRE_COMMAND");
  }
  await request(globalCCPath(b.id,"alpha","college-management"),{cookie});
  const members=(await request(api(b.id)+"/college-management/state",{cookie})).json();
  assert.ok(members.people.some(p=>p.id==="b-player"));
  assert.ok(!members.people.some(p=>p.id==="player"),"management reads the selected college only");
  const cohort=(await request(api(b.id)+"/college-management/cohorts",{cookie,body:{requestId:randomUUID(),code:"winter",name:"Winter",startDate:"2026-11-02"}})).json();
  const winter=(await request(`/api/cc-workspace/${b.id}/${cohort.id}/auth/me`,{cookie})).json();
  assert.equal(winter.user.cohortId,"winter");
  const [first,second]=await Promise.all([request(api(a.id)+"/auth/me",{cookie}),request(api(b.id)+"/auth/me",{cookie})]);
  assert.notEqual(first.json().user._id,second.json().user._id,"two tabs retain separate memberships");
  await request(api(b.id)+"/week1/program/open-first-part",{cookie,body:{},origin:"https://foreign.invalid",status:403});
  await request(api(b.id)+"/week1/program/open-first-part",{cookie,body:{},headers:{"x-codewild-college":a.id},status:409});
  await request(api(b.id)+"/week1/program/open-first-part",{cookie,body:{}});
  assert.equal((await cb.models.WeekOneProgram.findById("alpha").lean()).data.progressionMode,"COMPLETION");
  assert.equal(await ca.models.WeekOneProgram.exists({_id:"alpha"}),null);
  const state=(await request(api(b.id)+"/state",{cookie})).json();assert.equal(state.college.id,b.id);assert.equal(state.user.role,"CENTRE_COMMAND");
  const pdf=await request(api(b.id)+"/support/export",{cookie});assert.match(pdf.response.headers.get("content-type"),/application\/pdf/);assert.match(pdf.text,/^%PDF/);
  const {PlatformAudit,College}=await registryModels();
  assert.ok(await PlatformAudit.exists({actor:"owner",collegeId:b.id,action:"CC_WORKSPACE_ACTION","detail.state":"COMPLETED"}));
  for(const id of ["guide","player"]){
    const signed=await request("/api/auth/login",{body:{collegeSlug:"http-college-a",identifier:id,password}}),localCookie=cookieFrom(signed.response);
    assert.equal(signed.json().user.role,id==="guide"?"MISSION_COMMANDER":"GAMER");
    await request(api(b.id)+"/auth/me",{cookie:localCookie,status:401});
    await request("/api/platform/colleges",{cookie:localCookie,status:401});
    const own=(await request("/api/auth/me",{cookie:localCookie,headers:{"x-vow-cc-college":b.id,"x-vow-cc-cohort":"alpha"}})).json();
    assert.equal(own.user._id,id,"forged global headers are stripped by proxy");
  }
  const legacy=await request("/api/auth/login",{body:{collegeSlug:"http-college-a",identifier:"legacy",password}});
  assert.equal(legacy.json().redirect,"/platform");
  const legacyCookie=cookieFrom(legacy.response);
  await request(api(b.id)+"/auth/me",{cookie:legacyCookie});
  await College.updateOne({_id:b.id},{$set:{status:"INACTIVE"}});
  await request(api(b.id)+"/auth/me",{cookie,status:403});
  await request(`/api/platform/colleges/${b.id}`,{cookie});
  await PlatformAdmin.updateOne({_id:"owner"},{$set:{active:false}});
  await request(api(a.id)+"/auth/me",{cookie,status:401});
  console.log(`Global CC production-server acceptance passed: ${checks} HTTP checks, separate colleges, PDF export, audit, migration sign-in and access revocation.`);
  const timingFile=process.argv.find(arg=>arg.startsWith("--timings="))?.slice(10);if(timingFile)await writeFile(timingFile,JSON.stringify(timings,null,2));
  if(process.argv.includes("--hold-for-ui")){
    await PlatformAdmin.updateOne({_id:"owner"},{$set:{active:true}});await College.updateOne({_id:b.id},{$set:{status:"ACTIVE"}});
    await writeFile(".data/cms-portal-ui.done","pending");console.log("Disposable CMS browser fixture ready at "+base);
    const until=Date.now()+10*60000;
    while(Date.now()<until&&(await readFile(".data/cms-portal-ui.done","utf8"))!=="done")await new Promise(r=>setTimeout(r,500));
  }
}catch(error){console.error(output.slice(-6000));throw error;}
finally{if(server){server.kill();await new Promise(r=>server.exitCode!==null?r():server.once("exit",r));}await closeCollegeConnections();await replica.stop();}
