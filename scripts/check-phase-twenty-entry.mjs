// A real loopback HTTP journey; parent staff operations remain in its owned
// synthetic college context. No simulated clock or external provider calls.
import assert from 'node:assert/strict';
import { d05Status } from './programme-decision-status.mjs';
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';
import mongoose from 'mongoose';
import { createModels } from '../lib/db.js';
import { registryModels, closeCollegeConnections } from '../lib/college-registry.js';
import { runWithCollege } from '../lib/college-context.js';
import { hashPassword } from '../lib/password.js';
import { blankProgram } from '../lib/week-one-program-rules.js';
import { fixtureConfig } from '../tests/day-one-fixture.mjs';
import { fixtureRules } from '../tests/week-one-program-fixture.mjs';
import { dayOneAction } from '../lib/day-one.js';
import { weekOneAction, weekOneSnapshot } from '../lib/week-one.js';
import { programAction } from '../lib/week-one-program.js';
import { questAction, questSnapshot } from '../lib/question-quest.js';
import { localParts } from '../lib/day-one-rules.js';
import { disposableReplica, fixtureEnvironment, pause } from './phase-nineteen-fixtures.mjs';

const root=resolve(process.argv.find(value=>value.startsWith('--evidence='))?.slice(11)||'artifacts/phase-twenty'),replica=await disposableReplica(),base='http://127.0.0.1:3198';
const firstPassword='Phase20-initial-only!',newPassword='Phase20-permanent-only!';
let server,connection,log='',cookie='',checks=0,collegeId='';
const results={syntheticOnly:true,passed:false,steps:[],externalChecks:'BLOCKED',d05:d05Status};
const cookieOf=response=>response.headers.getSetCookie().map(value=>value.split(';')[0]).join('; ');
async function request(path,{body,status=200,session=cookie,omitCollegeHeader=false}={}){
 const response=await fetch(base+path,{method:body?'POST':'GET',headers:{...(session?{Cookie:session,...(!omitCollegeHeader?{'x-codewild-college':collegeId}:{})}:{}),...(body?{'Content-Type':'application/json',Origin:base}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(30000)});
 const text=await response.text();let data;try{data=JSON.parse(text);}catch{}
 assert.equal(response.status,status,`${path}: ${data?.error||'unexpected response'}`);checks++;
 if(session)assert.ok(response.headers.get('cache-control')?.includes('no-store'));
 return {response,data};
}
try{
 await mkdir(root,{recursive:true});const env=fixtureEnvironment(replica,`p19_phase20_entry_${Date.now()}`);
 Object.assign(process.env,env,{TENANCY_ENABLED:'true'});
 const {College}=await registryModels();await College.init();
 connection=await mongoose.createConnection(env.MONGODB_URI,{dbName:`p19_phase20_tenant_${Date.now()}`}).asPromise();
 const models=createModels(connection),college={_id:randomUUID(),name:'Phase 20 HTTP fixture',slug:'phase20-http',dbName:connection.name,connectionProfile:'DEFAULT',status:'ACTIVE',accessRevision:1};
 await College.create(college);collegeId=college._id;const context={college,connection,models};
 const cc={_id:'entry-cc',name:'Synthetic CC',email:'cc@entry.invalid',role:'CENTRE_COMMAND',cohortId:'entry'};
 const mc={...cc,_id:'entry-mc',name:'Synthetic MC',email:'mc@entry.invalid',role:'MISSION_COMMANDER'};
 const player={...cc,_id:'entry-gamer',name:'Synthetic Player',email:'player@entry.invalid',username:'entry-gamer',role:'GAMER'};
 await runWithCollege(context,async()=>{
  for(const model of Object.values(models))await model.init();
  const now=new Date(),local=localParts(now,'Asia/Kolkata'),startTime=localParts(new Date(+now-5*60000),'Asia/Kolkata').time;
  await models.User.insertMany([cc,mc,player]);await models.Credential.create({_id:player._id,passwordHash:await hashPassword(firstPassword),mustChangePassword:true});
  await models.Cohort.create({_id:'entry',name:'HTTP entry cohort',college:college.name,startDate:local.day,currentWeek:1,workingCalendar:{timeZone:'Asia/Kolkata',weekdays:[0,1,2,3,4,5,6]},attendanceHours:{startTime,endTime:'23:59'}});
  await models.WeekOneProgram.create({_id:'entry',version:1,data:{...blankProgram(),progressionMode:'SCHEDULED',groups:[{id:'entry-group',name:'Entry temporary group',members:[player._id]}]}});
  const config={...fixtureConfig(),day:local.day,availableAt:new Date(+now-300000).toISOString(),officialStart:new Date(+now-300000).toISOString(),clockCutoff:new Date(+now+1800000).toISOString(),closingCutoff:new Date(+now+3*3600000).toISOString(),revealAfter:new Date(+now+4*3600000).toISOString(),weekdays:[0,1,2,3,4,5,6]};
  await dayOneAction(cc,'release',{config,revision:0},now);await programAction(cc,'publish-rules',fixtureRules,now);
  await weekOneAction(cc,'open',{day:1,revision:(await weekOneSnapshot(cc)).revision},now);
 });
 server=spawn(process.execPath,['node_modules/next/dist/bin/next','start','--hostname','127.0.0.1','-p','3198'],{windowsHide:true,env:{...env,TENANCY_ENABLED:'true',APP_ORIGIN:base,NODE_OPTIONS:process.env.NODE_OPTIONS||'',P20_GUARD_DIRECTORY:process.env.P20_GUARD_DIRECTORY||''},stdio:['ignore','pipe','pipe']});
 server.stdout.on('data',b=>log+=b);server.stderr.on('data',b=>log+=b);
 let ready=false;for(let i=0;i<100;i++){try{if((await fetch(base+'/api/health')).ok){ready=true;break;}}catch{}await pause(100);}assert.ok(ready);
 await request('/api/state',{status:401});
 const login=await request('/api/auth/login',{body:{collegeId:college._id,identifier:player._id,password:firstPassword}});cookie=cookieOf(login.response);const oldCookie=cookie;
 assert.equal(login.data.user.mustChangePassword,true);
 const blocked=await request('/api/state',{status:403});assert.equal(blocked.data.code,'PASSWORD_CHANGE_REQUIRED');
 await request('/api/auth/password',{body:{newPassword,confirmPassword:newPassword},omitCollegeHeader:true,status:409});
 await request('/api/auth/password',{body:{newPassword:firstPassword,confirmPassword:firstPassword},status:400});
 const changed=await request('/api/auth/password',{body:{newPassword,confirmPassword:newPassword}});cookie=cookieOf(changed.response);assert.ok(cookie);assert.equal(changed.data.user.mustChangePassword,false);
 await request('/api/state',{session:oldCookie,status:401});
 results.steps.push('initial sign-in → forced password change → old-session revocation');
 await request('/api/story/flight-intro',{body:{}});
 await request('/api/attendance/clock-in',{body:{latenessReason:'Synthetic local check-in evidence.'}});
 await request('/api/day1/clock',{body:{}});
 const record=async()=>runWithCollege(context,()=>models.DayOneRecord.findOne({cohortId:'entry',userId:player._id}).lean());
 const action=async(name,body={})=>request(`/api/day1/${name}`,{body:{version:(await record()).version,...body}});
 await action('genre',{genreId:'genre-1'});await action('acknowledge');await action('start');const started=await record();
 const revision=started.version;await request('/api/day1/submit',{body:{version:revision,url:''},status:400});assert.deepEqual(await record(),started);
 await action('submit',{url:'https://example.invalid/phase20/http-research'});const submitted=await record();assert.equal(submitted.data.deadline,started.data.deadline);
 results.steps.push('welcome → attendance clock-in → baseline selection/ack/start → rejected blank submit → valid submitted revision');
 await runWithCollege(context,async()=>{
  await dayOneAction(cc,'verify',{userId:player._id,version:submitted.version,revisionId:submitted.data.submissions.at(-1).id,status:'VERIFIED',reason:'Synthetic local review; no authentic research verification claimed.'});
  await questAction(cc,'prepare',{week:1,groupMCs:{'entry-group':mc._id}});
 });
 const verified=await record();await request('/api/question-quest',{body:{action:'seal-baseline',version:verified.version}});
 await runWithCollege(context,async()=>{const state=await questSnapshot(cc,{week:1});await questAction(cc,'open',{week:1,version:state.version,reason:'Synthetic local Quest release.'});});
 await request('/api/question-quest',{body:{action:'submit',week:1,entryKind:'HELP',text:'Synthetic private help question after the real HTTP baseline handoff.',requestId:'p20-http-help'}});
 const quest=await request('/api/question-quest?week=1');assert.equal(quest.data.questions.length,1);assert.equal(quest.data.questions[0].gamerId,player._id);
 assert.equal((await record()).data.deadline,started.data.deadline);
 results.steps.push('same submitted baseline verified/sealed → CC opens Quest → same authenticated player submits and reads private help');
 await request('/api/auth/logout',{body:{}});cookie='';await request('/api/state',{status:401});
 results.passed=true;results.checks=checks;results.baselineDeadlinePreserved=true;results.accountVersion=(await models.User.findById(player._id).lean()).authVersion;
}catch(error){results.failure={name:error.name,message:error.message};process.exitCode=1;}
finally{
 if(server&&server.exitCode===null){server.kill();await new Promise(resolve=>server.once('exit',resolve));}
 await writeFile(resolve(root,'http-entry.json'),JSON.stringify(results,null,2));await writeFile(resolve(root,'http-entry-server.log'),log);
 await closeCollegeConnections();if(connection)await connection.close();await mongoose.disconnect();await replica.stop();
}
console.log(JSON.stringify(results));
