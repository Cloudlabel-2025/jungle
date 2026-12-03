import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import {rankAcademyTeammates,planAcademyHandoff} from "../lib/academy-handoff.js";
import {models,connect} from "../lib/db.js";
import {pilotFixture} from "./academy-fixture.mjs";
import {teamMembershipChange} from "../lib/team-membership.js";
import {foundationPrerequisite} from "../lib/academy-foundation.js";
import {monitorPulse} from "../lib/player-monitor.js";
import {publicTeamHandoffNotice} from "../lib/team-handoff-notices.js";

const members=["fast","slow","quality","new"].map(_id=>({_id,name:_id}));
const accepted=(userId,stars)=>({_id:`done-${userId}`,userId,level:1,kind:"FOUNDATION",state:"ACCEPTED",review:{stars}});
const pending=index=>({_id:`pending-${index}`,originalUserId:"departed",userId:"departed",level:1,taskIndex:index,kind:"FOUNDATION",state:"WORKING",projectFiles:{"saved.js":"preserved"}});
test("handoff ranks quality before speed and divides pending tasks best-to-least without losing task order",()=>{
 const works=[accepted("fast",3),accepted("slow",3),accepted("quality",2),...Array.from({length:6},(_,i)=>pending(i))];
 const times=[{workId:"done-fast",userId:"fast",activeMs:1000},{workId:"done-slow",userId:"slow",activeMs:5000},{workId:"done-quality",userId:"quality",activeMs:100}];
 const before=JSON.stringify(works);
 assert.deepEqual(rankAcademyTeammates(members,works,times,1).map(p=>p.userId),["fast","slow","quality","new"]);
 assert.deepEqual(planAcademyHandoff(members,works,times).moves.map(m=>m.to),["fast","slow","quality","new","fast","slow"]);
 assert.equal(JSON.stringify(works),before);
 assert.equal(foundationPrerequisite({...pending(1),userId:"slow"},[{...pending(0),userId:"fast",state:"ACCEPTED"}]),true);
});
test("task timing counts bounded active pulses, excludes idle gaps and freezes completed work",{skip:!process.env.TEST_MONGODB_URI,timeout:120000},async()=>{
 const uri=new URL(process.env.TEST_MONGODB_URI);uri.pathname=`/academy_time_${Date.now()}`;process.env.MONGODB_URI=uri.toString();await connect();
 try {
  const {gamers}=await pilotFixture(1);const player=gamers[0];
  await models.AcademyWork.create({_id:"timed-work",cohortId:"alpha",teamId:player.teamId,enrollmentId:"time-enrollment",userId:player._id,originalUserId:player._id,level:1,kind:"FOUNDATION",state:"WORKING"});
  const pulse={visible:true,active:true,page:"CODE_LAB",workId:"timed-work"};
  await monitorPulse(player,pulse);const id=`timed-work:${player._id}`;
  assert.equal((await models.AcademyTaskTime.findById(id)).activeMs,0);
  await models.AcademyTaskTime.updateOne({_id:id},{$set:{lastPulseAt:new Date(Date.now()-10000),running:true}});
  await monitorPulse(player,pulse);
  const counted=(await models.AcademyTaskTime.findById(id)).activeMs;assert.ok(counted>=10000&&counted<15000);
  await models.AcademyTaskTime.updateOne({_id:id},{$set:{lastPulseAt:new Date(Date.now()-120000),running:true}});
  await monitorPulse(player,pulse);assert.equal((await models.AcademyTaskTime.findById(id)).activeMs,counted);
  await monitorPulse(player,{...pulse,visible:false});assert.equal((await models.AcademyTaskTime.findById(id)).running,false);
  await models.AcademyWork.updateOne({_id:"timed-work"},{$set:{state:"ACCEPTED"}});
  await monitorPulse(player,pulse);assert.equal((await models.AcademyTaskTime.findById(id)).activeMs,counted);
 } finally {await mongoose.connection.dropDatabase();await mongoose.disconnect();globalThis.__codewildMongo=null;}
});
test("handoff preserves submitted, accepted and archived work, pauses empty crews and has deterministic missing-history ties",()=>{
 const rows=[pending(0),{...pending(1),state:"REVIEW"},{...pending(2),state:"ACCEPTED"},{...pending(3),archivedAt:new Date()}];
 assert.deepEqual(planAcademyHandoff([],rows).moves.map(m=>({id:m.id,to:m.to})),[{id:"pending-0",to:null}]);
 assert.deepEqual(rankAcademyTeammates(members,[],[],1).map(m=>m.userId),["fast","new","quality","slow"]);
 const rows2=[accepted("fast",3),accepted("slow",3)];
 assert.equal(rankAcademyTeammates(members.slice(0,2),rows2,[{workId:"done-slow",userId:"slow",activeMs:5000}],1)[0].userId,"slow");
});
test("membership handoff atomically transfers foundation files, invalidates stale previews, and leaves accepted work intact",{skip:!process.env.TEST_MONGODB_URI,timeout:120000},async()=>{
 const uri=new URL(process.env.TEST_MONGODB_URI);uri.pathname=`/academy_handoff_${Date.now()}`;process.env.MONGODB_URI=uri.toString();await connect();
 try {
  const {gamers,cc,teams}=await pilotFixture(1);const [departed,fast,slow]=gamers;
  const base={enrollmentId:"handoff-enrollment",teamId:teams[0].id,cohortId:"alpha",core:true,kind:"FOUNDATION",level:1,originalUserId:departed._id};
  await models.AcademyEnrollment.create({_id:base.enrollmentId,teamId:base.teamId,cohortId:"alpha",curriculumVersion:"fullstack-team-v5",definition:{},roster:gamers.map(g=>g._id)});
  const records=[{...base,...accepted(fast._id,3)},{...base,...accepted(slow._id,3)},...Array.from({length:5},(_,i)=>({...base,...pending(i),userId:departed._id,originalUserId:departed._id,version:0})),{...base,_id:"submitted",userId:departed._id,state:"REVIEW"}];
  await models.AcademyWork.insertMany(records);
  await models.AcademyTaskTime.insertMany([{_id:"fast-time",cohortId:"alpha",teamId:base.teamId,workId:`done-${fast._id}`,userId:fast._id,activeMs:1000},{_id:"slow-time",cohortId:"alpha",teamId:base.teamId,workId:`done-${slow._id}`,userId:slow._id,activeMs:5000}]);
  const request={teamId:base.teamId,cohortId:"alpha",userId:departed._id,action:"DISCONTINUE",reason:"Player suspended for this fixture",preview:true};
  const preview=await teamMembershipChange(cc,request);
  assert.equal(await models.TeamMembershipEvent.countDocuments({action:"DISCONTINUE"}),0,"Previews must not send team briefings");
  assert.notEqual((await models.User.findById(departed._id)).active,false,"Preview must not disable the account");
  assert.equal(preview.moves.filter(m=>m.kind==="ACADEMY").length,5);
  assert.equal(preview.moves[0].to,fast._id);
  await models.AcademyWork.updateOne({_id:"pending-0"},{$inc:{version:1}});
  await assert.rejects(teamMembershipChange(cc,{...request,preview:false,token:preview.token}),/changed/);
  assert.notEqual((await models.User.findById(departed._id)).active,false,"A stale preview must not disable the account");
  const fresh=await teamMembershipChange(cc,request);
  await teamMembershipChange(cc,{...request,preview:false,token:fresh.token});
  const disabled=await models.User.findById(departed._id).lean();
  assert.equal(disabled.active,false);
  assert.ok(disabled.authVersion>1,"Discontinuation invalidates pre-existing sign-in sessions");
  const moved=await models.AcademyWork.findById("pending-0").lean();
  assert.equal(moved.userId,fast._id);assert.equal(moved.originalUserId,departed._id);assert.equal(moved.projectFiles["saved.js"],"preserved");assert.equal(moved.version,2);
  assert.equal(moved.ownershipHistory[0].ranking.rank,1);
  assert.equal((await models.AcademyWork.findById("submitted")).userId,departed._id);
  assert.equal(await models.AcademyEvent.countDocuments({kind:"PERFORMANCE_HANDOFF"}),5);
  assert.equal((await models.AcademyEnrollment.findById(base.enrollmentId)).version,1);
  const event=await models.TeamMembershipEvent.findOne({action:"DISCONTINUE"}).lean();
  assert.equal(event.details.teamNotice.tasks.length,5);
  assert.equal(event.details.teamNotice.recipientIds.includes(departed._id),false);
  assert.deepEqual(event.details.teamNotice.recipientIds,gamers.slice(1).map(p=>p._id));
  const notice=publicTeamHandoffNotice(event,fast);
  assert.equal(notice.ownCount,2);assert.match(notice.message,/pending tasks have been reassigned/);
  assert.equal(JSON.stringify(notice).includes(request.reason),false,"Private staff reasons must stay private");
 } finally {await mongoose.connection.dropDatabase();await mongoose.disconnect();globalThis.__codewildMongo=null;}
});
