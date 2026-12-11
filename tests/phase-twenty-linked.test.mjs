import test from 'node:test';
import { d05Status } from '../scripts/programme-decision-status.mjs';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import mongoose from 'mongoose';
import { connect, models } from '../lib/db.js';
import { dayOneAction } from '../lib/day-one.js';
import { weekOneAction, weekOneSnapshot } from '../lib/week-one.js';
import { programAction } from '../lib/week-one-program.js';
import { blankProgram } from '../lib/week-one-program-rules.js';
import { questAction, questSnapshot } from '../lib/question-quest.js';
import { pilotAction, pilotSnapshot } from '../lib/pilot-engine.js';
import { emptyRecovery } from '../lib/recovery-rules.js';
import { fixtureConfig } from './day-one-fixture.mjs';
import { fixtureRules } from './week-one-program-fixture.mjs';
import { sprintConfig } from './pilot-fixture.mjs';
import { DELIVERY_POLICY } from '../lib/scheduled-delivery-rules.js';
import { deliverySource } from '../lib/scheduled-delivery-store.js';

test('Phase 20 linked baseline → private Quest → published formal roster → loaded sprint → saved-source checkpoint', {skip:!process.env.TEST_MONGODB_URI,timeout:180000},async t=>{
 const uri=new URL(process.env.TEST_MONGODB_URI);uri.pathname=`/p19_phase20_linked_${Date.now()}`;process.env.MONGODB_URI=uri.toString();await connect();
 const config=fixtureConfig(),start=new Date(config.officialStart),at=minute=>new Date(+start+minute*60000),cohortId='p20-linked';
 const account=(id,role)=>({_id:id,name:`Synthetic ${id}`,email:`${id}@phase20.invalid`,role,cohortId,rewardVersion:2});
 const cc=account('p20-cc','CENTRE_COMMAND'),mc=account('p20-mc','MISSION_COMMANDER'),foreign=account('p20-unassigned','MISSION_COMMANDER');
 const players=Array.from({length:5},(_,i)=>account(`p20-g${i}`,'GAMER'));
 const reason='Synthetic local rehearsal observation, not actual learner assessment or provider verification.';
 const observations=[],negative=[];
 const inventory=async()=>JSON.stringify(await Promise.all(['Cohort','User','Team','WeekOneProgram','DayOneRecord','QuestWeek','QuestQuestion','PilotSprint','PilotTask','Task','Progress','ProjectAttempt'].map(name=>models[name].find().sort({_id:1}).lean())));
 const deny=async(label,work,pattern)=>{const before=await inventory();await assert.rejects(work,pattern);assert.equal(await inventory(),before,`${label} must preserve programme records`);negative.push(label);};
 const baseline=async(user,action,body={},minute=1)=>{const row=await models.DayOneRecord.findOne({cohortId,userId:body.userId||user._id}).lean();return dayOneAction(user,action,{version:row?.version??0,...body},at(minute));};
 const quest=(user,action,body={},when=at(20))=>questAction(user,action,{week:1,reason,...body},when);
 const row=()=>models.WeekOneProgram.findById(cohortId).lean();
 let canary;
 try{
  for(const model of Object.values(models))await model.init();
  await models.User.insertMany([cc,mc,foreign,...players]);
  await models.Cohort.create({_id:cohortId,name:'Disposable linked rehearsal',college:'Synthetic',startDate:config.day,currentWeek:1});
  await models.WeekOneProgram.create({_id:cohortId,version:1,data:{...blankProgram(),progressionMode:'SCHEDULED',scheduledDeliveryPolicy:DELIVERY_POLICY,groups:[{id:'temporary',name:'Temporary research group',members:players.map(p=>p._id)}]}});
  await models.Cohort.create({_id:'retained',name:'Retained completion cohort',college:'Synthetic canary',startDate:'2026-10-01',currentWeek:2});
  await models.WeekOneProgram.create({_id:'retained',version:7,data:{...blankProgram(),progressionMode:'COMPLETION'}});
  await models.Team.create({_id:'retained-team',cohortId:'retained',name:'Retained team',code:'RETAINED'});
  await models.User.create({...account('retained-player','GAMER'),cohortId:'retained',teamId:'retained-team',xp:120});
  await models.DayOneRecord.create({_id:'retained-baseline',cohortId:'retained',userId:'retained-player',version:7,data:{config:{...config,version:7,durationMinutes:45},deadline:'2026-11-01T04:15:00Z',submissions:[{id:'retained-revision',url:'https://example.invalid/retained'}],assessment:{total:24,max:33},ledger:[{amount:10,reason:'Historical fixture credit'}]}});
  await models.Task.create({_id:'retained-task',teamId:'retained-team',assigneeId:'retained-player',title:'Retained assignment',status:'In Progress',dueAt:new Date('2027-01-01T00:00:00Z')});
  await models.Progress.create({_id:'retained-progress',userId:'retained-player',moduleId:'module_1'});
  const retained=async()=>JSON.stringify(await Promise.all([models.Cohort.findById('retained').lean(),models.WeekOneProgram.findById('retained').lean(),models.User.findById('retained-player').lean(),models.Team.findById('retained-team').lean(),models.DayOneRecord.findById('retained-baseline').lean(),models.Task.findById('retained-task').lean(),models.Progress.findById('retained-progress').lean()]));
  canary=await retained();
  await t.test('CC releases baseline; the same players select/start/submit/verify and retain exact deadlines',async()=>{
   await deny('MC cannot release baseline',()=>baseline(mc,'release',{config,revision:0}),e=>e.status===403);
   await baseline(cc,'release',{config,revision:0},0);await programAction(cc,'publish-rules',fixtureRules,start);
   await weekOneAction(cc,'open',{day:1,revision:(await weekOneSnapshot(cc)).revision},start);
   for(const player of players){await baseline(player,'clock',{},0);await baseline(player,'genre',{genreId:'genre-1'});await baseline(player,'acknowledge');await baseline(player,'start',{},2);await baseline(player,'submit',{url:`https://example.invalid/phase20/${player._id}`},10);
    const record=await models.DayOneRecord.findOne({cohortId,userId:player._id}).lean();assert.equal(record.data.deadline,at(92).toISOString());
    await baseline(cc,'verify',{userId:player._id,revisionId:record.data.submissions.at(-1).id,status:'VERIFIED',reason},11);
   }
   observations.push({stage:'BASELINE',players:5,source:'real service transitions',rubricDisposition:`D05 ${d05Status}; existing 33-mark version retained`});assert.equal(await retained(),canary);
  });
  await t.test('private Quest uses those submitted baselines; MC judges, CC corrects, slots and privacy persist',async()=>{
   await quest(cc,'prepare',{groupMCs:{temporary:mc._id}});
   await deny('Quest blocked before baseline seal',()=>quest(players[0],'submit',{entryKind:'HELP',text:reason,requestId:'before-seal'}),e=>e.status===403);
   for(const player of players){const b=await models.DayOneRecord.findOne({cohortId,userId:player._id}).lean();await quest(player,'seal-baseline',{version:b.version});}
   let week=await questSnapshot(cc,{week:1},at(20));await quest(cc,'open',{version:week.version});
   const submitted=await quest(players[0],'submit',{entryKind:'COMPETITION',text:'Synthetic question with falsifiable evidence and a documented uncertainty.',requestId:'competition-1'});
   await deny('CC cannot perform initial MC judgement',()=>quest(cc,'judge',{id:submitted.id,version:0,grade:'GOOD',sincere:true}),e=>e.status===403);
   await quest(mc,'judge',{id:submitted.id,version:0,grade:'GOOD',sincere:true});await quest(cc,'correct',{id:submitted.id,version:1,grade:'STRONG',sincere:true});
   assert.equal((await questSnapshot(players[1],{week:1},at(20))).questions.length,0);
   assert.equal((await questSnapshot(players[0],{week:1},at(20))).questions[0].award.points,20);
   await deny('sealed baseline cannot be silently resubmitted',()=>baseline(players[0],'submit',{url:'https://example.invalid/forged-later'},21),/sealed/);
   observations.push({stage:'QUEST',baselineIds:players.map(p=>p._id),source:'same baseline revisions; real seal/open/submit/judge/correct services'});assert.equal(await retained(),canary);
  });
  await t.test('explicit Friday-results checkpoint feeds MC-reviewed and CC-published formal teams',async()=>{
   // Five days of learner assessments are not invented as an executed journey.
   // This explicit historical checkpoint permits testing the downstream handoff.
   const recovery=emptyRecovery();recovery.policy={version:'pack3a-v1.1'};recovery.fridayVersion=1;
   await models.WeekOneProgram.updateOne({_id:cohortId},{$set:{'data.locked':true,'data.recovery':recovery,'data.publications':[{version:1,results:players.map(p=>({userId:p._id,name:p.name,total:80,status:'CLEARED'}))}]}});
   const call=(user,action,body={})=>programAction(user,action,{reason,...body},new Date('2026-11-07T07:00:00Z'));
   await call(cc,'recovery-lock-eligible');await call(cc,'recovery-generate-teams');
   await deny('CC publication requires MC review',()=>call(cc,'recovery-lock-teams'),/review/i);
   await call(mc,'recovery-team-review');await call(cc,'recovery-lock-teams');await call(cc,'recovery-publish-teams');
   const published=(await row()).data.recovery.published;
   assert.equal(published.teams.length,1);assert.deepEqual([...published.teams[0].members].sort(),players.map(p=>p._id).sort());
   assert.equal((await models.Team.findById(published.teams[0].id).lean()).commanderId,mc._id);
   observations.push({stage:'TEAM_PUBLICATION',teamId:published.teams[0].id,checkpoint:'Seeded Friday publication only; readiness/recovery assessment mechanics tested in separate journeys'});assert.equal(await retained(),canary);
  });
  await t.test('published roster feeds the real sprint and Quest Week 2, then a frozen saved-source handoff',async()=>{
   const published=(await row()).data.recovery.published,teamId=published.teams[0].id;
   const teams=published.teams.map(team=>({id:team.id,members:team.members}));let now=new Date('2026-11-07T07:00:00Z');
   const call=(user,action,body={})=>pilotAction(user,action,{requestId:randomUUID(),reason,...body},now);
   await call(cc,'draft',{config:sprintConfig(teams,mc)});await call(cc,'approve');await call(cc,'load');
   const preview=await pilotSnapshot(cc,now);const sprintId=preview.sprint._id;
   const task=preview.tasks.find(task=>task.teamId===teamId&&task.data.code==='FE-01'),owner=players.find(p=>p._id===task.userId),deadline=task.data.dueAt;
   await deny('work cannot start during Saturday preview',()=>call(owner,'task',{taskId:task._id,next:'Working'}),/preview|Monday|kickoff|not active/i);
   now=new Date('2026-11-09T07:00:00Z');await call(mc,'kickoff',{teamId,evidence:reason});
   await quest(cc,'prepare',{sprintId,week:2},now);const week=await questSnapshot(cc,{week:2},now);
   await deny('Week 2 cannot open while Week 1 remains open',()=>quest(cc,'open',{week:2,version:week.version},now),/Close the existing Quest week/);
   const previousWeek=await questSnapshot(cc,{week:1},now);await quest(cc,'close',{week:1,version:previousWeek.version},now);
   await quest(cc,'open',{week:2,version:week.version},now);
   const view=await questSnapshot(owner,{week:2},now);assert.equal(view.groups[0].id,teamId);
   await call(owner,'task',{taskId:task._id,next:'Working'});
   await models.TeamLab.create({_id:JSON.stringify([cohortId,teamId]),cohortId,teamId,version:1,updatedAt:now,files:[{path:'src/App.jsx',content:'export const rehearsal = true;'}]});
   await models.TeamRepository.create({_id:teamId,cohortId,teamId,url:'https://github.com/synthetic-phase20/fixture',version:1,createdBy:cc._id,createdAt:now,updatedBy:cc._id,updatedAt:now});
   const current=(await pilotSnapshot(owner,now)).tasks.find(row=>row._id===task._id),commit='a'.repeat(40);
   const captured=await call(owner,'delivery-capture',{teamId,taskId:task._id,cardVersion:current.version,sourceVersion:1,commit,contributionUrl:`https://github.com/synthetic-phase20/fixture/commit/${commit}`,contribution:reason,tests:reason,runtimeEvidence:'https://example.invalid/phase20/runtime'});
   const source=await deliverySource(owner,captured.checkpoint.id);assert.equal(source.proof.status,'CLAIMED_AWAITING_INDEPENDENT_VERIFICATION');
   await models.TeamLab.updateOne({_id:JSON.stringify([cohortId,teamId])},{$set:{version:2,'files.0.content':'export const later = true;'}});
   assert.equal((await deliverySource(owner,captured.checkpoint.id)).files[0].content,'export const rehearsal = true;');
   await deny('unassigned MC cannot read the source handoff',()=>deliverySource(foreign,captured.checkpoint.id),e=>e.status===403);
   assert.equal((await pilotSnapshot(owner,now)).tasks.find(row=>row._id===task._id).data.dueAt,deadline);
   observations.push({stage:'SPRINT_SOURCE',sprintId,teamId,sourceCheckpointId:captured.checkpoint.id,gitStatus:source.proof.status,seeded:'TeamLab contents and repository claim; no real GitHub verification or student-code execution'});assert.equal(await retained(),canary);
  });
  const passed=observations.length===4;
  if(process.env.P20_EVIDENCE_DIRECTORY)await writeFile(`${process.env.P20_EVIDENCE_DIRECTORY}/linked-journey.json`,JSON.stringify({passed,syntheticOnly:true,observations,negativeCases:negative,retainedCompletionCanaryUnchanged:await retained()===canary,externalChecks:'BLOCKED',d05:d05Status,fullSixWeekContiguousAcceptance:false},null,2));
  assert.equal(passed,true,'Every linked stage must complete');
 }finally{await mongoose.connection.dropDatabase();await mongoose.disconnect();globalThis.__codewildMongo=null;}
});
