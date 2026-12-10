import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import {connect,models} from '../lib/db.js';
import {pilotFixture} from './academy-fixture.mjs';
import {academyAction,academyProject,academySnapshot,academySubmission,academyBuildReadiness} from '../lib/academy.js';
import {snapshot as workspaceSnapshot} from '../lib/snapshot.js';
import {markNotificationsRead} from '../lib/notification-store.js';
import {githubFixture} from './github-fixture.mjs';

test('staff-only team repository assignment, scope, concurrency, submission binding and immutable historical Git evidence',
 {skip:!process.env.TEST_MONGODB_URI,timeout:180000},async t=>{
 const uri=new URL(process.env.TEST_MONGODB_URI);uri.pathname=`/team_repository_${Date.now()}`;process.env.MONGODB_URI=uri.toString();await connect();
 try{
  const {cc,mc,otherMC,gamers,teams}=await pilotFixture(2),teamId=teams[0].id,second=teams[1].id,enrollmentId=`academy:${teamId}`;
  await assert.rejects(academyAction(cc,{teamId,action:'SET_TEAM_REPOSITORY',version:0,repository:{url:'https://github.com/college/crew-one'}}),/Connect GitHub/);
  assert.equal(await models.TeamRepository.countDocuments(),0,'no connection cannot assign or notify');
  const github=await githubFixture(t,[cc,mc]);
  const set=(actor,url,version=0,extra={},team=teamId)=>academyAction(actor,{teamId:team,action:'SET_TEAM_REPOSITORY',version,repository:{url,ownerEmail:'college-git@example.edu'},...extra});
  const root='https://github.com/college/crew-one';
  const link=(actor,version=2,team=teamId)=>academyAction(actor,{teamId:team,action:'USE_TEAM_REPOSITORY',version});
  const initial=await academySnapshot(gamers[0],teamId);
  await assert.rejects(set(gamers[0],root),e=>e.status===403);
  await assert.rejects(set(otherMC,root),e=>e.status===403);
  await assert.rejects(set(mc,'https://github.com/college/other',0,{},'other-team'),e=>e.status===403);
  for(const mode of ['unverified-email','read-only','not-found','timeout']){
   github.verified=mode!=='unverified-email';github.admin=mode!=='read-only';github.failure=mode==='not-found'?404:mode==='timeout'?503:0;
   await assert.rejects(set(cc,root));
   assert.equal(await models.TeamRepository.countDocuments(),0,'failed verification cannot assign or notify');
   assert.equal(await models.AcademyEvent.countDocuments({kind:'TEAM_REPOSITORY_ASSIGNED'}),0);
  }
  github.verified=true;github.admin=true;github.failure=0;
  await assert.rejects(academyAction(cc,{teamId,action:'SET_TEAM_REPOSITORY',version:0,repository:{url:root,ownerEmail:'wrong@example.edu'}}),e=>e.status===400);
  await set(cc,root);
  assert.equal((await models.TeamRepository.findById(teamId).lean()).verification.provider,'github');
  await assert.rejects(link(gamers[0],1),e=>e.status===409&&/prepare/.test(e.message));
  await assert.rejects(link(cc,1),e=>e.status===403);
  await assert.rejects(link(gamers[5],1),e=>e.status===403);
  assert.equal(await models.AcademyEnrollment.countDocuments(),0,'Staff can assign repositories before a team starts Phase 2');
  const student=await academySnapshot(gamers[0],teamId,initial.revision);assert.equal(student.teamRepository.url,root);assert.equal(student.teamRepository.ownerEmail,undefined);assert.notEqual(student.revision,initial.revision);
  const staff=await academySnapshot(mc,teamId);assert.equal(staff.teamRepository.ownerEmail,'college-git@example.edu');
  assert.equal((await academySnapshot(gamers[5],second)).teamRepository,null);
  await assert.rejects(academySnapshot(gamers[5],teamId),e=>e.status===403);
  await assert.rejects(set(cc,root,0,{},second),e=>e.status===409);
  await set(mc,'https://github.com/college/crew-two',0,{},second);
  const concurrent=await Promise.allSettled([set(cc,root,1),set(mc,root,1)]);
  assert.equal(concurrent.filter(r=>r.status==='fulfilled').length,1);assert.equal(concurrent.filter(r=>r.status==='rejected'&&r.reason.status===409).length,1);
  assert.equal((await models.TeamRepository.findById(teamId)).version,2);
  assert.equal(await models.AcademyEvent.countDocuments({teamId,kind:'TEAM_REPOSITORY_ASSIGNED'}),2);
  for(const level of [1,2]){
   await academyAction(gamers[0],{teamId,action:'ENTER_LEVEL',level});
   await models.AcademyWork.updateMany({enrollmentId,level},{$set:{state:'ACCEPTED',levelReview:{decision:'ACCEPT',stars:3}}});
  }
  await academyAction(gamers[0],{teamId,action:'ENTER_LEVEL',level:3});
  let snapshot=await academySnapshot(gamers[0],teamId),work=snapshot.works.find(w=>w.level===3&&w.userId===gamers[0]._id),project=await academyProject(gamers[0],teamId);
  const noticeId=`team-repository:${teamId}:2`;
  for(const player of gamers.slice(0,2)){
   const inbox=(await workspaceSnapshot(player)).notifications;
   const notice=inbox.items.find(item=>item.id===noticeId);
   assert.ok(notice,'every teammate sees the assigned URL in notifications');
   assert.equal(notice.repository.url,root);assert.equal(notice.repository.ownerEmail,undefined);assert.equal(notice.read,false);
  }
  assert.equal((await workspaceSnapshot(gamers[5])).notifications.items.some(item=>item.id===noticeId),false);
  await markNotificationsRead(gamers[0],[noticeId]);
  assert.equal((await workspaceSnapshot(gamers[0])).notifications.items.find(item=>item.id===noticeId).read,true);
  assert.equal((await workspaceSnapshot(gamers[1])).notifications.items.find(item=>item.id===noticeId).read,false,'each player has their own receipt');
  await assert.rejects(link(gamers[0],1),e=>e.status===409);
  await link(gamers[0]);await link(gamers[1]);
  assert.equal((await academyProject(gamers[0],teamId)).version,project.version+1,'repeat linking does not change project revision');
  assert.equal((await academySnapshot(gamers[0],teamId,snapshot.revision)).unchanged,undefined,'linking invalidates cached repository status');
  assert.equal(await models.AcademyEvent.countDocuments({teamId,kind:'TEAM_REPOSITORY_LINKED'}),1,'adding the shared URL is idempotent');
  assert.equal((await models.AcademyProject.findOne({teamId,repository:{$exists:true}}).lean()).repository.url,root);
  assert.equal((await academySnapshot(gamers[1],teamId)).teamRepository.projectLinked,true);
  project=await academyProject(gamers[0],teamId);
  let readiness=await academyBuildReadiness(gamers[0],teamId,work._id);
  assert.equal(readiness.checks.find(c=>c.id==='saved').passed,false);
  assert.equal(readiness.files,undefined,'readiness does not return source snapshots');
  await assert.rejects(academyBuildReadiness(gamers[5],teamId,work._id),e=>e.status===403);
  await models.AcademyProject.updateOne({teamId,repository:{$exists:true}},{$set:{files:{...project.files,'course-tests/onboarding.test.js':'old published checks'}}});
  readiness=await academyBuildReadiness(gamers[0],teamId,work._id);
  assert.equal(readiness.checks.find(c=>c.id==='course').passed,false);
  const savedSource=project.files['src/pages/Register.jsx'];
  project=await academyProject(gamers[0],teamId);
  assert.equal(project.files['src/pages/Register.jsx'],savedSource,'updating protected checks preserves player source');
  assert.equal((await academyBuildReadiness(gamers[0],teamId,work._id)).checks.find(c=>c.id==='course').passed,true);
  assert.equal(project.teamRepository.url,root);assert.equal(project.teamRepository.ownerEmail,undefined);
  const path=work.brief.fileAccess.prefixes[0]+'helper.js';await academyAction(gamers[0],{teamId,action:'SAVE_PROJECT',level:3,version:project.version,files:{...project.files,[path]:'export const ownContribution = true;'}});
  assert.ok((await academyBuildReadiness(gamers[0],teamId,work._id)).checks.every(c=>c.passed),'saving an assigned supporting file counts as a task contribution');
  const evidence={summary:'I built my assigned contribution and explained its behaviour and tradeoffs.',testEvidence:'I ran the published tests and checked success, ownership and error boundaries.',contributionUrl:root+'/pull/7'};
  const submit=proof=>academyAction(gamers[0],{teamId,action:'SUBMIT',workId:work._id,version:work.version,evidence:proof});
  await assert.rejects(submit({...evidence,repositoryUrl:'https://github.com/player/personal'}),e=>e.status===400);
  await assert.rejects(submit({...evidence,contributionUrl:'https://github.com/college/crew-two/pull/7'}),e=>e.status===400);
  await assert.rejects(submit({...evidence,contributionUrl:root}),e=>e.status===400);
  await submit(evidence);
  const stored=await models.AcademyWork.findById(work._id).lean();assert.equal(stored.state,'REVIEW');assert.equal(stored.evidence.repositoryUrl,root);assert.equal(stored.evidence.repositoryVersion,2);assert.equal(stored.evidence.contributionUrl,evidence.contributionUrl);
  const frozen=JSON.stringify(stored.evidence);
  await assert.rejects(set(cc,'https://github.com/college/crew-one-replacement',2),e=>e.status===400);
  await set(cc,'https://github.com/college/crew-one-replacement',2,{reason:'The college moved the repository to its managed account.'});
  const updated=(await workspaceSnapshot(gamers[0])).notifications.items.find(item=>item.id===`team-repository:${teamId}:3`);
  assert.equal(updated.read,false);assert.equal(updated.repository.projectLinked,false);
  assert.equal(updated.repository.url,'https://github.com/college/crew-one-replacement');
  await assert.rejects(link(gamers[0],2),e=>e.status===409);
  assert.equal(JSON.stringify((await models.AcademyWork.findById(work._id).lean()).evidence),frozen);
  const history=await models.AcademyEvent.findOne({workId:work._id,kind:'SUBMITTED'}).lean();assert.equal(history.details.evidence.repositoryUrl,root);
  const reviewed=await academySubmission(cc,teamId,work._id);assert.equal(reviewed.evidence.contributionUrl,evidence.contributionUrl);
  assert.equal((await academySnapshot(gamers[0],teamId)).teamRepository.version,3);
 }finally{await mongoose.connection.dropDatabase();await mongoose.disconnect();}
});
