// Continuous synthetic service rehearsal. Assessments are simulated MC/CC
// observations, never evidence of actual student work or hosted acceptance.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { models } from '../lib/db.js';
import mongoose from 'mongoose';
import { backupDatabase } from '../lib/college-admin.js';
import { programAction } from '../lib/week-one-program.js';
import { pilotAction, pilotSnapshot } from '../lib/pilot-engine.js';
import { questAction, questSnapshot } from '../lib/question-quest.js';
import { working } from '../lib/pilot-calendar.js';
import { sprintConfig } from './pilot-fixture.mjs';
import { recoveryFixture } from './recovery-fixture.mjs';
import { assessmentRequirements, regressionCriteria } from '../lib/scheduled-delivery-rules.js';
import partA from '../lib/pilot-manifests.json' with {type:'json'};
import partB from '../lib/pilot-part-b.json' with {type:'json'};
export async function continueSixWeekProgramme({cc,mc,gamers,cohortId='alpha'}) {
 assert.equal(process.env.P20_LOCAL_ONLY,'true');
 const reason='Synthetic workflow observation in an owned disposable database; no actual student, GitHub or hosted verification is claimed.';
 const evidence='https://example.invalid/continuous-rehearsal';
 let now=new Date('2026-11-06T12:00:00Z'),sprintId,teamId;
 const milestones=[],sourceChecks=[];
 const p=(user,action,body={})=>programAction(user,action,{reason,...body},now);
 const call=async(user,action,body={})=>pilotAction(user,action,{reason,requestId:randomUUID(),...(teamId?{teamId}:{}),...(action==='task'&&body.taskId?{cardVersion:(await models.PilotTask.findById(body.taskId).lean()).version}:{}),...body},now);
 const snapshot=()=>pilotSnapshot(cc,now);
 const allActors=[cc,mc,...gamers];
 const actor=id=>{const user=allActors.find(row=>row._id===id);assert.ok(user,`known assigned reviewer ${id}`);return user;};
 const programme=()=>models.WeekOneProgram.findById(cohortId).lean();
 const questWeek=async(week,groups,sprint)=>{
  const q=(user,action,body={})=>questAction(user,action,{week,reason,...body},now);
  await q(cc,'prepare',week===1?{groupMCs:Object.fromEntries(groups.map(group=>[group.id,mc._id]))}:{sprintId:sprint});
  if(week===1)for(const player of gamers){const row=await models.DayOneRecord.findOne({cohortId,userId:player._id}).lean();await q(player,'seal-baseline',{version:row.version});}
  let view=await questSnapshot(cc,{week},now);await q(cc,'open',{version:view.version});
  for(const player of gamers.filter(player=>groups.some(group=>group.members.includes(player._id)))) {
   const result=await q(player,'submit',{entryKind:'COMPETITION',text:`Synthetic evidence question for week ${week}: which independent verification changes the conclusion for ${player._id}?`,requestId:`continuous-${week}-${player._id}`});
   await q(mc,'judge',{id:result.id,version:0,grade:'STRONG',sincere:true});
  }
  view=await questSnapshot(cc,{week},now);await q(cc,'close',{version:view.version});
  view=await questSnapshot(cc,{week},now);await q(cc,'review-results',{version:view.version});
  view=await questSnapshot(cc,{week},now);await q(cc,'finalize',{version:view.version});
  milestones.push({stage:'QUEST_FINALIZED',week,source:'Actual baseline seals, prepared roster, private submissions, MC judgement and CC review/finalization'});await save();
 };
 const save=async()=>writeFile(`${process.env.P20_EVIDENCE_DIRECTORY}/continuous-six-week.json`,JSON.stringify({passed:false,syntheticOnly:true,milestones,sourceChecks,externalChecks:'BLOCKED',hostedHumanAcceptance:false},null,2));
 try {
  if(process.env.P20_SAVE_FOUNDATION==='true')await backupDatabase(mongoose.connection,`${process.env.P20_EVIDENCE_DIRECTORY}/foundation-checkpoint`);
  const baseline=await models.DayOneRecord.find({cohortId}).sort({_id:1}).lean();
  assert.equal(baseline.length,25);assert.ok(baseline.every(row=>row.data.assessment.max===33));
  const publication=(await programme()).data.publications.at(-1);
  assert.equal(publication.results.length,25);
  milestones.push({stage:'FOUNDATION',source:'Actual five-day release, submissions, assessment import/review, showcase, MC signoff and CC publication in the calling test',players:25,publicationVersion:publication.version});await save();
  await questWeek(1,(await programme()).data.groups);
  await p(mc,'recovery-save-config',{config:recoveryFixture()});await p(cc,'recovery-approve-config');await p(cc,'recovery-invite');
  await p(cc,'recovery-lock-eligible');await p(cc,'recovery-generate-teams');await p(mc,'recovery-team-review');
  const proposed=(await programme()).data.recovery.proposals.at(-1).teams;
  for(const team of proposed.filter(row=>row.members.length<5))await p(cc,'recovery-team-policy',{teamId:team.id,supportPlan:reason,reference:reason});
  await p(cc,'recovery-lock-teams');await p(cc,'recovery-publish-teams');
  const teams=(await programme()).data.recovery.published.teams;
  const selected=teams.find(row=>row.members.length===5);assert.ok(selected);teamId=selected.id;
  const mainTeamId=teamId;
  milestones.push({stage:'FORMAL_TEAM',teamId,members:selected.members,source:'Actual MC-reviewed, CC-published formation from earned Friday results'});await save();
  const repositories=new Map(teams.map((team,index)=>[team.id,`https://github.com/continuous-local/fixture-${index+1}`]));
  for(const team of teams){await models.TeamRepository.create({_id:team.id,cohortId,teamId:team.id,url:repositories.get(team.id),version:1,createdBy:cc._id,createdAt:now,updatedBy:cc._id,updatedAt:now});
  // Synthetic source is an input. No prerequisite task, review, gate or key is seeded.
  await models.TeamLab.create({_id:JSON.stringify([cohortId,team.id]),cohortId,teamId:team.id,version:1,updatedAt:now,files:[{path:'src/rehearsal.js',content:'export const synthetic = true;'}]});}
  const extras=[1,2,3].map(i=>({...mc,_id:`continuous-assessor-${i}`,username:`continuous-assessor-${i}`,email:`continuous-assessor-${i}@example.invalid`}));
  await models.User.insertMany(extras);allActors.push(...extras);
  const assessors=[mc,cc,...extras];
  const frozen=[];
  for(let number=1;number<=5;number++) {
   const monday=new Date(Date.parse('2026-11-09T04:30:00Z')+(number-1)*7*86400000),friday=new Date(+monday+4*86400000);
   now=new Date(+monday-2*86400000+3*3600000);
   const template=structuredClone([...partA.sprints,...partB.sprints].find(row=>row.number===number));
   const config={...sprintConfig(teams,mc,Math.min(number,2)),number,template,contentApproval:reason,
    kickoffStart:monday.toISOString(),kickoffEnd:new Date(+monday+2*3600000).toISOString(),dueAt:new Date(+friday+7*3600000).toISOString(),
    resources:Object.fromEntries(template.tasks.map(task=>[task.id,{author:'CURRICULUM',url:evidence,version:'SYNTHETIC-1',approval:reason}]))};
   for(const team of config.teams)team.owners=Object.fromEntries(template.tasks.map(task=>[task.id,team.members['ABCDE'.indexOf(task.owner)%team.members.length]]));
   await call(cc,'draft',{config});await call(cc,'approve');await call(cc,'load');
   let state=await snapshot();sprintId=state.sprint._id;
   const deadlines=Object.fromEntries(state.tasks.map(task=>[task._id,task.data.dueAt]));
   now=new Date(+monday+2*3600000);for(const team of teams)await call(mc,'kickoff',{teamId:team.id,evidence:reason});
   const teamClocks=new Map(teams.map(team=>[team.id,new Date(now)]));
   const cards=()=>models.PilotTask.find({sprintId}).sort({'data.code':1,teamId:1}).lean();
   const current=id=>models.PilotTask.findById(id).lean();
   const commit=String(number).repeat(40);
   const pending=new Set((await cards()).map(task=>task._id));
   let rounds=0;
   while(pending.size) {
    assert.ok(rounds++<50,'dependency graph must make progress');
    const all=await cards(),accepted=new Set(all.filter(task=>task.state==='Accepted').map(task=>JSON.stringify([task.teamId,task.data.code])));
    const available=all.filter(task=>pending.has(task._id)&&task.data.depends.every(code=>accepted.has(JSON.stringify([task.teamId,code])))&&(task.data.releaseGates||[]).every(code=>accepted.has(JSON.stringify([task.teamId,code]))));
    const scheduledStart=task=>number===4&&task.data.uat?.day?+monday+({Monday:0,Tuesday:1,Wednesday:2,Thursday:3,Friday:4}[task.data.uat.day])*86400000+2*3600000:0;
    // A dependency-free Friday session must not advance the virtual clock past
    // Monday's remaining feature work. Run ready current work first; advance to
    // the next booked session only when no current ready card remains.
    const currentWork=available.filter(task=>scheduledStart(task)<=+teamClocks.get(task.teamId));
    const nextSession=Math.min(...available.map(scheduledStart));
    const ready=currentWork.length?currentWork:available.filter(task=>scheduledStart(task)===nextSession);
    assert.ok(ready.length,`no executable card in sprint ${number}: ${[...pending].join(',')}`);
    for(const task of ready) {
     teamId=task.teamId;
     now=new Date(teamClocks.get(teamId));
     const owner=actor(task.userId);
     if(number===4&&task.data.uat?.day) {
      const offset={Monday:0,Tuesday:1,Wednesday:2,Thursday:3,Friday:4}[task.data.uat.day];
      assert.notEqual(offset,undefined);const start=new Date(+monday+offset*86400000+2*3600000);if(now<start)now=start;
     }
     for(const code of task.data.depends)await call(mc,'handover',{fromId:all.find(row=>row.teamId===task.teamId&&row.data.code===code)._id,toId:task._id,evidence:reason});
     const transit=await models.PilotHandover.find({sprintId,'data.to':task._id,state:'TRANSIT'}).lean();
     for(const handover of transit){if(now<new Date(handover.data.readyAt))now=new Date(handover.data.readyAt);await call(owner,'receive',{handoverId:handover._id});}
     // A transit ending exactly at lunch is not a valid protected-session
     // start. Advance the fixture clock through the saved calendar's break.
     if(number===4&&task.data.uat)while(!working(now,config.calendar))now=new Date(+now+60000);
     for(const code of task.data.releaseGates||[])await call(cc,'gate',{code,decision:'PASS',evidence});
     await call(owner,'task',{taskId:task._id,next:'Working'});
     await call(owner,'task',{taskId:task._id,evidence,summary:reason});
     for(let stage=0;stage<5;stage++) {
      await call(owner,'task',{taskId:task._id,stage,complete:true,note:reason});
      if([0,1,3].includes(stage)) {const review=await models.PilotReview.findOne({sprintId,'data.taskId':task._id,'data.kind':'STAGE','data.index':stage,state:'PENDING'}).lean();assert.ok(review);await call(actor(review.data.reviewerId),'review',{reviewId:review._id,decision:'OK'});}
     }
     const card=await current(task._id);
     const captured=await call(owner,'delivery-capture',{taskId:task._id,cardVersion:card.version,sourceVersion:1,commit,contributionUrl:`${repositories.get(teamId)}/commit/${commit}`,contribution:reason,tests:reason,runtimeEvidence:evidence});
     await call(owner,'task',{taskId:task._id,next:'In Review'});
     const review=await models.PilotReview.findOne({sprintId,'data.taskId':task._id,'data.kind':'FINAL',state:'PENDING'}).lean();assert.ok(review);
     await call(mc,'review',{reviewId:review._id,decision:'OK',sourceVerified:true,runtimeVerified:true,runtimeEvidence:evidence});
     assert.equal((await current(task._id)).state,'Accepted');sourceChecks.push({sprint:number,teamId,code:task.data.code,checkpointId:captured.checkpoint.id});pending.delete(task._id);teamClocks.set(teamId,new Date(now));
     if(sourceChecks.length%20===0)await save();
    }
   }
   now=new Date(+friday+3.5*3600000);
   await questWeek(number+1,teams,sprintId);
   if(number===5)await call(cc,'final-friday-plan',{policyVersion:'continuous-synthetic',startAt:friday.toISOString(),assessorIds:assessors.map(user=>user._id)});
   for(const team of teams){teamId=team.id;
   const players=gamers.filter(player=>team.members.includes(player._id));
   for(const kind of assessmentRequirements(number)) {
    const result=await call(mc,'assessment-record',{kind,commit,target:evidence,evidence,findings:reason,environment:'ISOLATED_STAGING',sharedReleaseUnchanged:true,
     checks:regressionCriteria.map(row=>({id:row.id,outcome:'PASS',evidence,observed:reason})),baseline:evidence,rollback:evidence,rollbackVerified:true,reproduction:evidence,incident:reason,protectedWindow:true,fictionalAccounts:true,privacyVerified:true});
    await call(cc,'assessment-verify',{kind,evidenceId:result.assessment.id,decision:'PASS'});
   }
   if(number===5) {
    const exported=(await call(mc,'final-friday-export',{commit,sanitised:true,sourceArtifactLink:evidence,deployedTestUrl:evidence})).export;
    const payload={schema_version:partB.finalFriday.advisoryOutput.schema_version,run_metadata:{export_id:exported.export_id,source_snapshots:[{team_id:'T01',commit_sha:commit}]},
     gamer_question_sets:exported.individual_gamer_dossiers.map(row=>({gamer_id:row.gamer_id,team_id:'T01',questions:structuredClone(partB.finalFriday.advisoryOutput.gamer_question_sets[0].questions)})),team_reviews:[],provisional_assessments:[]};
    const imported=await call(mc,'final-friday-import',{payload});await call(mc,'final-question-review',{advisoryId:imported.advisoryId,questionVersion:1,questionSets:payload.gamer_question_sets});
    const questionVersion=(await models.PilotEvent.findById(imported.advisoryId).lean()).data.version;
    await call(cc,'final-question-approve',{advisoryId:imported.advisoryId,questionVersion});
    const demos=(await cards()).filter(task=>task.teamId===teamId&&task.data.technicalRole==='Business persona').sort((a,b)=>a.data.code.localeCompare(b.data.code));
    for(let i=0;i<demos.length;i++)await call(assessors[i],'final-demo-witness',{taskId:demos[i]._id,decision:'PASS',defenceMinutes:5,observedAt:new Date(+friday+(((teams.indexOf(team)+i)%5)*15+5)*60000).toISOString(),evidence,advisoryId:imported.advisoryId,questionVersion});
    for(const player of players)await call(cc,'final-profile',{userId:player._id,rubricVersion:'Existing final rubric',criteria:partB.finalFriday.passport.page1.criterion_scores.map(row=>({criterion_id:row.criterion_id,approved_score:row.max_score,evidence_refs:[evidence]}))});
    await call(cc,'core-results',{results:players.map(player=>({userId:player._id,score:100,evidence}))});
   }
   for(let index=1;index<=7;index++)await call(cc,'gate',{index,decision:'PASS',evidence});
   await call(cc,'accept',{decision:'ACCEPTED'});
   }
   if(number===5) {
    teamId=mainTeamId;const players=gamers.filter(player=>selected.members.includes(player._id));
    const generated=await call(cc,'final-report-generate',{userId:players[0]._id,course:'Synthetic continuous programme',projectId:'Alumni Connect',commit,sanitised:true,sourceArtifactLink:evidence,deployedTestUrl:evidence});
    const pair={userId:players[0]._id,passportId:generated.files.find(row=>row.kind==='PASSPORT').id,certificateId:generated.files.find(row=>row.kind==='CERTIFICATE').id,passportPages:2,certificateWordingVerified:true,evidenceVerified:true};
    await call(mc,'final-report-review',pair);await call(cc,'final-report-issue',{userId:players[0]._id});
    milestones.push({stage:'FINAL_DOCUMENTS_ISSUED',...pair});
    if(process.env.P20_DOCUMENT_JOURNEY==='true'){
     const {finalDocumentJourney}=await import('./local-final-document-journey.mjs');
     await finalDocumentJourney({owner:players[0],peer:players[1],cc,mc,unassigned:extras[0],...pair});
    }
   }
   await call(cc,'close');
   assert.deepEqual(Object.fromEntries((await cards()).map(task=>[task._id,task.data.dueAt])),deadlines);
   for(const old of frozen)assert.deepEqual(await models.PilotSprint.findById(old._id).lean(),old,'a later sprint preserves closed sprint history');
   frozen.push(await models.PilotSprint.findById(sprintId).lean());
   milestones.push({stage:'SPRINT_CLOSED',number,sprintId,acceptedCards:(await cards()).filter(task=>task.state==='Accepted').length,source:'Actual task transitions, five stages, assigned reviews, source capture, handovers, seven CC gates and acceptance; no seeded prerequisites'});await save();
  }
  assert.equal(milestones.filter(row=>row.stage==='SPRINT_CLOSED').length,5);
  assert.equal(milestones.filter(row=>row.stage==='QUEST_FINALIZED').length,6);
  for(const original of baseline){const saved=await models.DayOneRecord.findById(original._id).lean();assert.deepEqual(saved.data.assessment,original.data.assessment);assert.equal(saved.data.deadline,original.data.deadline);}
  await writeFile(`${process.env.P20_EVIDENCE_DIRECTORY}/continuous-six-week.json`,JSON.stringify({passed:true,syntheticOnly:true,milestones,sourceChecks,externalChecks:'BLOCKED',hostedHumanAcceptance:false,actualStudentCodeVerified:false,clock:'Explicit compressed service clocks for parallel teams',foundationAndFiveSprintsContiguous:process.env.P20_CONTINUOUS==='true'},null,2));
 }catch(error){await save();throw error;}
}
