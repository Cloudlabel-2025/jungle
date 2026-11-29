import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import {models,connect,transaction} from "../lib/db.js";
import {programAction} from "../lib/week-one-program.js";
import {blankProgram} from "../lib/week-one-program-rules.js";
import {flightLevelId} from "../lib/week-one-levels.js";
import {config,start,later,pack,evidenceFor} from "./week-one-levels.test.mjs";
import {closeCompletedFlightLevels} from "../lib/flight-progress-store.js";

test("draft writes are independent across players, missions share 30 minutes, and retries/legacy clocks remain safe",{skip:!process.env.TEST_MONGODB_URI},async()=>{
 const uri=new URL(process.env.TEST_MONGODB_URI);uri.pathname="/flight_write_"+Date.now();process.env.MONGODB_URI=uri.toString();await connect();
 try {
  for(const m of Object.values(models))await m.init();
  const players=["p","q","legacy"].map(id=>({_id:id,name:id,email:id+"@test.invalid",cohortId:"alpha",role:"GAMER",energy:3,hp:5}));
  await models.User.insertMany(players);await models.WeekOneProgram.create({_id:"alpha",data:{...blankProgram(),progressionMode:"COMPLETION"}});
  await models.WeekOneRelease.create({_id:"alpha",days:[{day:1,state:"PREPARED",content:config},...[2,3,4,5].map(day=>({day,state:"PREPARED",content:pack(day),contentVersion:1}))]});
  for(const p of players){
   await models.DayOneRecord.create({_id:"alpha:"+p._id,userId:p._id,cohortId:"alpha",data:{config,genreId:config.genres[0].id,submissions:[{url:"https://chatgpt.com/share/original"}],levelOne:{automatic:{completed:true,stars:3}}}});
   for(const day of [2,3,4])await models.WeekOneLevel.create({_id:flightLevelId("alpha",p._id,day),userId:p._id,cohortId:"alpha",day,data:{automatic:{completed:true,stars:3}}});
  }
  for(const p of players.slice(0,2))await programAction(p,"attempt-start",{day:5,activityId:"D5-F01"},start);
  const beforeProgram=await models.WeekOneProgram.findById("alpha").lean(),beforeRelease=await models.WeekOneRelease.findById("alpha").lean();
  const [p,q]=players;
  await Promise.all([p,q].map(async user=>{const attempt=await models.WeekOneAttempt.findById(`alpha:${user._id}:D5-F01`).lean();return programAction(user,"attempt-save",{attemptId:attempt._id,attemptVersion:attempt.version,answers:{frame:"My saved claim from the research."}},later(5));}));
  assert.equal((await models.WeekOneProgram.findById("alpha").lean()).version,beforeProgram.version,"drafts do not rewrite programme settings");
  assert.equal((await models.WeekOneRelease.findById("alpha").lean()).revision,beforeRelease.revision,"different players no longer queue on the cohort release lock");
  assert.equal(await models.WeekOneLearner.countDocuments(),0,"drafts do not create or rewrite reward ledgers");
  await programAction(p,"attempt-start",{day:5,activityId:"D5-Q01"},later(12));
  const first=await models.WeekOneAttempt.findById("alpha:p:D5-F01").lean(),second=await models.WeekOneAttempt.findById("alpha:p:D5-Q01").lean();
  assert.equal(first.data.deadline,later(30).toISOString());assert.equal(second.data.deadline,first.data.deadline);
  await programAction(p,"attempt-start",{day:5,activityId:"D5-F01"},later(20));assert.equal((await models.WeekOneAttempt.findById(first._id).lean()).data.deadline,first.data.deadline);
  await assert.rejects(programAction(q,"attempt-start",{day:5,activityId:"D5-Q01"},later(31)),/Retry Level/);
  await programAction(q,"level-retry",{day:5,attempt:1},later(31));await programAction(q,"attempt-start",{day:5,activityId:"D5-F01"},later(32));
  assert.equal((await models.WeekOneAttempt.findById("alpha:q:D5-F01").lean()).data.deadline,later(62).toISOString());
  const legacy=players[2],activity=pack(5).activities[0];
  await models.WeekOneAttempt.create({_id:"alpha:legacy:D5-F01",userId:legacy._id,cohortId:"alpha",day:5,activityId:activity.id,data:{activity:{...activity,durationMinutes:90},startedAt:start.toISOString(),deadline:later(90).toISOString(),submissions:[],draft:{},extensions:[]}});
  await programAction(legacy,"attempt-start",{day:5,activityId:"D5-Q01"},later(20));
  assert.equal((await models.WeekOneAttempt.findById("alpha:legacy:D5-F01").lean()).data.deadline,later(90).toISOString());
  assert.equal((await models.WeekOneAttempt.findById("alpha:legacy:D5-Q01").lean()).data.deadline,later(50).toISOString());
  // Old colleges may have complete missions without materialised level rows.
  // The small completion projection must still recognise their quiz answers.
  await models.WeekOneLevel.deleteMany({day:5});await models.WeekOneAttempt.deleteMany({day:5});
  for(const user of players)for(const a of pack(5).activities)await models.WeekOneAttempt.create({_id:`legacy:${user._id}:${a.id}`,cohortId:"alpha",userId:user._id,day:5,activityId:a.id,data:{activity:a,variant:a.variants?.[0],startedAt:start.toISOString(),deadline:later(90).toISOString(),submittedAt:later(20).toISOString(),submissions:[{complete:true,answers:evidenceFor(a,a.variants?.[0]),at:later(20).toISOString()}]}});
  await transaction(async session=>{const release=await models.WeekOneRelease.findById("alpha").session(session);assert.equal(await closeCompletedFlightLevels("alpha",release,{progressionMode:"COMPLETION"},session,later(35)),true);await release.save({session});});
  assert.ok((await models.WeekOneRelease.findById("alpha").lean()).days.every(d=>d.state==="CLOSED"),"metadata-only closure retains legacy quiz and level completion semantics");
 }finally{await mongoose.connection.dropDatabase();await mongoose.disconnect();}
});
