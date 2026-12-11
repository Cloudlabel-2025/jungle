import assert from 'node:assert/strict';
import { d05Status } from './programme-decision-status.mjs';
import { randomUUID,createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { mkdir,readFile,writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { performance } from 'node:perf_hooks';
import mongoose from 'mongoose';
import { models } from '../lib/db.js';
import { discussionChannel } from '../lib/group-discussion.js';
import { disposableReplica,fixtureEnvironment,questFixture,pause } from './phase-nineteen-fixtures.mjs';
import { stateRequestHeaders,decodeStateResponse } from '../lib/state-client-transport.js';
import { realisticHistory, protectedHistory } from './realistic-local-fixtures.mjs';
const id=randomUUID().replaceAll('-',''),name=`p19_c_${id}`;
let replica;
let env;
const directory=resolve('.data/phase-nineteen-load',id),base='http://127.0.0.1:3195';
const evidence=resolve(process.argv.find(v=>v.startsWith('--evidence='))?.slice(11)||'artifacts/phase-nineteen');
const maxUsers=Number(process.argv.find(v=>v.startsWith('--max-users='))?.slice(12)||100);assert.ok([25,50,100].includes(maxUsers));
const stateDelta=process.argv.includes('--state-delta');
const realistic=process.argv.includes('--realistic');
const onlyUsers=process.argv.find(v=>v.startsWith('--only-users='))?.slice(13).split(',').map(Number);
assert.ok(!onlyUsers||onlyUsers.every(n=>[25,50,100].includes(n)));
if(realistic&&maxUsers===100){
 const gatePath=process.argv.find(v=>v.startsWith('--stability-evidence='))?.slice(21);
 assert.ok(gatePath,'Realistic 100-user testing requires recorded stability evidence');
 const gate=JSON.parse(await readFile(gatePath,'utf8'));assert.equal(gate.allow100,true);assert.equal(gate.queuedSessionRevocationPassed,true);
 assert.deepEqual(gate.stableActorCounts,[25,50]);assert.equal(gate.repeatsPerSize,2);
}
await mkdir(directory,{recursive:true});await mkdir(evidence,{recursive:true});
const metricsFile=resolve(directory,'runtime.json'),samples=[],actors=[],stages=[];
let server,log='',harnessFailure;
 const results={syntheticOnly:true,externalServices:'BLOCKED',d05:d05Status,base,stages,stateDelta,realistic,
 scope:'Authenticated loopback HTTP, synthetic scheduled cohort. Not browser/device, production, provider or capacity acceptance.',
 stopRules:{unexpectedErrors:0,p95ms:6000,...(realistic?{stateP95ms:6000}:{}),peakServerRssMiB:1536}};
async function request(label,path,{actor,body,stage=0,expected=[200]}={}){
 const start=performance.now();let response,text,result;
 try{
  response=await fetch(base+path,{method:body?'POST':'GET',headers:{...(actor?{Cookie:actor.cookie}:{}),...(body?{'Content-Type':'application/json',Origin:base}:{}),...(stateDelta&&path==='/api/state'?stateRequestHeaders(actor?.catalogue):{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(20000)});
  text=await response.text();try{result=JSON.parse(text);}catch{}
  samples.push({stage,label,ms:Math.round(performance.now()-start),status:response.status,bytes:Buffer.byteLength(text),expected:expected.includes(response.status),...(path==='/api/state'?{definitionsOmitted:result?.stateTransport?.projectLevelsOmitted===true}:{})});
  if(stateDelta&&path==='/api/state'&&response.ok){const decoded=decodeStateResponse(result,actor?.catalogue);actor.catalogue=decoded.catalogue;result=decoded.state;}
  if(actor&&response.ok)assert.ok((response.headers.get('cache-control')||'').includes('no-store'),'Authenticated response must remain uncached');
  return {response,data:result};
 }catch(error){samples.push({stage,label,ms:Math.round(performance.now()-start),status:0,bytes:0,expected:false});return {error:error.name};}
}
function summary(rows){const n=rows.map(x=>x.ms).sort((a,b)=>a-b);return {requests:n.length,p50ms:n[Math.ceil(n.length*.5)-1],p95ms:n[Math.ceil(n.length*.95)-1],maxMs:n.at(-1),errors:rows.filter(x=>!x.expected).length,totalBytes:rows.reduce((s,x)=>s+x.bytes,0)};}
async function metrics(){await pause(600);try{return JSON.parse(await readFile(metricsFile,'utf8'));}catch{return null;}}
const protectedRows=async()=>realistic?protectedHistory():await Promise.all([
 models.WeekOneProgram.find().sort({_id:1}).lean(),models.Team.find().sort({_id:1}).lean(),models.DayOneRecord.find().select('-questAccessRevision').sort({_id:1}).lean(),
 ]);
const canonical=value=>value===undefined?'[undefined]':JSON.stringify(JSON.parse(JSON.stringify(value)),function(_key,v){return v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.entries(v).sort(([a],[b])=>a.localeCompare(b))):v;});
const digest=value=>createHash('sha256').update(canonical(value)).digest('hex');
function differences(a,b,path=''){
 if(canonical(a)===canonical(b))return [];
 if(!a||!b||typeof a!=='object'||typeof b!=='object')return [path];
 return [...new Set([...Object.keys(a),...Object.keys(b)])].flatMap(k=>differences(a[k],b[k],`${path}.${k}`));
}
try{
  replica=await disposableReplica();
  for(const size of [25,50,100].filter(n=>n<=maxUsers&&(!onlyUsers||onlyUsers.includes(n)))){
 env=fixtureEnvironment(replica,`${name}_${size}`);Object.assign(process.env,env);
 const f=await questFixture(size/5,{credentials:true});actors.length=0;
 const fixtureProfile=realistic?await realisticHistory(f,replica):null;
 server=spawn(process.execPath,['--import',pathToFileURL(resolve('scripts/phase-nineteen-runtime.mjs')).href,'node_modules/next/dist/bin/next','start','--hostname','127.0.0.1','-p','3195'],
  {windowsHide:true,env:{...env,APP_ORIGIN:base,P19_DISPOSABLE:'yes',P19_METRICS_FILE:metricsFile},stdio:['ignore','pipe','pipe']});
 server.stdout.on('data',b=>log+=b);server.stderr.on('data',b=>log+=b);
 let ready=false;for(let n=0;n<150;n++){assert.ok(server.exitCode===null,'Disposable server exited during startup');try{if((await fetch(base+'/api/health',{signal:AbortSignal.timeout(2000)})).ok){ready=true;break;}}catch{}await pause(200);}
 assert.ok(ready,'Disposable production server did not start');
 console.log(`Disposable fixture ready for ${size} actors`);
  for(let start=actors.length;start<size;start+=5)await Promise.all(f.gamers.slice(start,Math.min(start+5,size)).map(async user=>{
   const r=await request('login','/api/auth/login',{body:{email:user.email,password:f.password}});assert.equal(r.response?.status,200,'Fixture login failed');
   actors.push({user,cookie:r.response.headers.getSetCookie().map(v=>v.split(';')[0]).join('; ')});
  }));
  actors.sort((a,b)=>Number(a.user._id.replace('pilot-g',''))-Number(b.user._id.replace('pilot-g','')));
  const active=actors.slice(0,size),begin=await metrics(),start=performance.now();
  // First-stage initial request is kept separate from steady-state waves.
  const first=await request('first-state','/api/state',{actor:active[0],stage:size});
  const stateFieldBytes=Object.fromEntries(Object.entries(first.data||{}).map(([k,v])=>[k,Buffer.byteLength(JSON.stringify(v)??'null')]).sort((a,b)=>b[1]-a[1]));
  const before=await protectedRows();
  await writeFile(resolve(directory,`protected-before-${size}.json`),JSON.stringify(before));
  for(let wave=0;wave<3;wave++)await Promise.all(active.map(async actor=>{
   const state=await request('state-read','/api/state',{actor,stage:size});if(state.response?.ok){
    assert.equal(state.data.user._id,actor.user._id);
    if(realistic){assert.equal(state.data.projectAttempts.length,2);assert.equal(state.data.tasks.length,50);
     assert.ok(state.data.projectAttempts.every(p=>p.teamId===actor.user.teamId&&p.definitionSnapshot.name.startsWith('Pinned v1:')));
     assert.ok(state.data.tasks.every(t=>t.teamId===actor.user.teamId));
     assert.equal(state.data.journals.length,5);assert.ok(state.data.journals.every(j=>j.userId===actor.user._id));
     assert.equal(state.data.support.tickets.length,2);assert.ok(state.data.support.tickets.every(t=>t.createdBy===actor.user._id));}
   }
   const quest=await request('quest-read','/api/question-quest?week=1',{actor,stage:size});if(quest.response?.ok)assert.ok(quest.data.questions.every(q=>q.gamerId===actor.user._id),'Private Quest isolation under load');
   await request('message-read','/api/messages?discussionWeek=1',{actor,stage:size});
  }));
  const operations=[];
  for(const actor of active){
   const index=Number(actor.user._id.replace('pilot-g','')),group=f.groups[Math.floor(index/5)];
   const message={discussionWeek:1,teamId:discussionChannel(f.cohortId,1,group.id),message:`Synthetic stage ${size} player ${index}`,requestId:`p19-message-${size}-${index}`};
   const question={action:'submit',week:1,entryKind:'HELP',text:`Private synthetic phase 19 question ${size} for player ${index}`,requestId:`p19-help-${size}-${index}`};
   operations.push({actor,message,question});
  }
  const posted=await Promise.all(operations.map(async op=>{
   const m=await request('message-write','/api/messages',{actor:op.actor,body:op.message,stage:size});
   const q=await request('quest-write','/api/question-quest',{actor:op.actor,body:op.question,stage:size});return {...op,m,q};
  }));
  // Retry one successful client request: no duplicate write is allowed.
  const successful=posted.find(x=>x.m.response?.ok&&x.q.response?.ok);
  if(successful){
   const countMessages=await models.Message.countDocuments(),countQuestions=await models.QuestQuestion.countDocuments();
   await request('message-idempotent-retry','/api/messages',{actor:successful.actor,body:successful.message,stage:size});
   await request('quest-idempotent-retry','/api/question-quest',{actor:successful.actor,body:successful.question,stage:size});
   assert.equal(await models.Message.countDocuments(),countMessages);assert.equal(await models.QuestQuestion.countDocuments(),countQuestions);
   const visibleAt=performance.now();await pause(4000);
   const seen=await request('foreground-poll','/api/question-quest?week=1',{actor:successful.actor,stage:size});
   assert.ok(seen.data?.questions.some(q=>q.text===successful.question.text),'Successful write must appear on the next authorized poll');
   results.lastForegroundPollMs=Math.round(performance.now()-visibleAt);
  }
  const end=await metrics(),rows=samples.filter(x=>x.stage===size),totals=summary(rows),labels=Object.fromEntries([...new Set(rows.map(x=>x.label))].map(label=>[label,summary(rows.filter(x=>x.label===label))]));
  const stage={actors:size,...totals,endpoints:labels,elapsedMs:Math.round(performance.now()-start),metricsAvailable:!!begin&&!!end,
   runtime:end?{queryOperations:end.operations-(begin?.operations||0),readOperations:end.reads-(begin?.reads||0),writeOperations:end.writes-(begin?.writes||0),
    cpuMs:Math.round(((end.cpu.user+end.cpu.system)-((begin?.cpu.user||0)+(begin?.cpu.system||0)))/1000),
    peakServerRssMiB:Math.round(end.peakRss/1048576),peakServerHeapMiB:Math.round(end.peakHeap/1048576),eventLoopP95Ms:Math.round(end.eventLoopP95Ms),eventLoopMaxMs:Math.round(end.eventLoopMaxMs)}:null};
  stage.stateFieldBytes=stateFieldBytes;stage.routeProfile=end?.routes;stage.fixtureProfile=fixtureProfile;
  stage.expectedWriteLockCounters=(await models.DayOneRecord.find().select('questAccessRevision').lean()).reduce((n,r)=>n+(r.questAccessRevision||0),0);
  const after=await protectedRows();await writeFile(resolve(directory,`protected-after-${size}.json`),JSON.stringify(after));
  stage.protectedFixtureStateUnchanged=digest(after)===digest(before);stage.changedProtectedPaths=differences(before,after);
  stages.push(stage);
  const unstable=totals.errors>0||totals.p95ms>6000||(realistic&&labels['state-read'].p95ms>6000)||(stage.runtime?.peakServerRssMiB||0)>1536||!stage.metricsAvailable;
  await writeFile(resolve(evidence,'19c-performance.json'),JSON.stringify(results,null,2));
  if(server&&server.exitCode===null){server.kill();await new Promise(r=>server.once('exit',r));}server=null;
  await mongoose.disconnect();globalThis.__codewildMongo=null;
  if(unstable||!stage.protectedFixtureStateUnchanged){results.stoppedBeforeFurtherScaling=true;results.stopReason=!stage.protectedFixtureStateUnchanged?'Protected fixture state changed; investigate before further scaling':'Bounded diagnostic stop: unexpected response, p95 latency or server RSS limit exceeded';break;}
 }
 results.protectedFixtureStateUnchanged=stages.every(s=>s.protectedFixtureStateUnchanged);
 results.completed=true;results.errorFree=stages.every(s=>s.errors===0);results.maxActors=stages.at(-1)?.actors;
}catch(error){harnessFailure=error;results.harnessFailure={name:error.name,message:error.message};process.exitCode=1;}
finally{
 await writeFile(resolve(evidence,'19c-performance.json'),JSON.stringify(results,null,2));
 await writeFile(resolve(evidence,'19c-http-samples.json'),JSON.stringify(samples,null,2));
 await writeFile(resolve(evidence,'19c-server.log'),log);
 if(server&&server.exitCode===null){server.kill();await new Promise(r=>server.once('exit',r));}
 await mongoose.disconnect();await replica?.stop();
}
console.log(JSON.stringify({completed:results.completed,errorFree:results.errorFree,maxActors:results.maxActors,stopReason:results.stopReason,harnessFailure:results.harnessFailure}));
