import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { connect, models } from "../lib/db.js";
import { academyAction, academySnapshot } from "../lib/academy.js";
import { playerStage } from "../lib/player-stage.js";
import { referencePuzzle } from "../lib/academy-puzzles.js";
import { pilotFixture } from "./academy-fixture.mjs";
import { pinLegacyAcademy } from "./academy-legacy-fixture.mjs";

test("approved player starts Level 1 while released teammates await arrival; personal and approval gates stay enforced",{skip:!process.env.TEST_MONGODB_URI,timeout:120000},async()=>{
  const uri=new URL(process.env.TEST_MONGODB_URI);uri.pathname=`academy_arrival_${Date.now()}`;process.env.MONGODB_URI=uri.toString();await connect();
  try {
    const {gamers,teams,cohortId}=await pilotFixture(2),now=new Date();
    await models.WeekOneProgram.updateOne({_id:cohortId},{$set:{data:{flightGraduation:{policy:"FIVE_LEVEL_COMPLETION",entries:Object.fromEntries(gamers.slice(0,9).map(user=>[user._id,{teamId:user.teamId,releasedAt:now.toISOString()}])),releases:[{teams:teams.map(team=>({id:team.id,members:team.members}))}]}}}});
    await models.FlightOpening.insertMany(gamers.map(user=>({_id:JSON.stringify([cohortId,user._id]),userId:user._id,cohortId,completedAt:now})));
    await models.CrashArrival.insertMany([gamers[0],gamers[5]].map(user=>({_id:JSON.stringify([cohortId,user._id]),userId:user._id,cohortId,completedAt:now})));
    assert.equal((await playerStage(gamers[0])).flight,false);
    assert.equal((await playerStage(gamers[1])).crashReady,true);
    await assert.rejects(academySnapshot(gamers[1]),error=>error.status===403);
    await assert.rejects(academyAction(gamers[1],{action:"ENTER_LEVEL",level:1}),error=>error.status===403);
    await pinLegacyAcademy(teams[0].id);
    const before=JSON.stringify(await models.User.find({role:"GAMER"}).select("-effortLock").sort({_id:1}).lean());
    await academyAction(gamers[0],{action:"ENTER_LEVEL",level:1});
    const works=await models.AcademyWork.find({teamId:teams[0].id,level:1}).sort({slot:1}).lean();
    assert.equal(works.length,5);assert.equal(new Set(works.map(work=>work.userId)).size,5);
    assert.equal(await models.CrashArrival.countDocuments(),2);
    assert.equal((await playerStage(gamers[1])).crashReady,true);
    await assert.rejects(academySnapshot(gamers[1]),error=>error.status===403);
    assert.equal(JSON.stringify(await models.User.find({role:"GAMER"}).select("-effortLock").sort({_id:1}).lean()),before);
    const work=works.find(row=>row.userId===gamers[0]._id),puzzle=referencePuzzle(1,work.slot);
    const answers=Object.fromEntries(work.gaps.map(line=>[line,puzzle.lines[line]]));
    await academyAction(gamers[0],{action:"SAVE_REPAIR",workId:work._id,version:work.version,answers,evidence:{explanation:"Saved evidence remains intact when teammates have not watched their arrival yet."}});
    await academyAction(gamers[0],{action:"ENTER_LEVEL",level:1});
    const resumed=(await academySnapshot(gamers[0])).works.find(row=>row._id===work._id);
    assert.equal(resumed.puzzle.mode,"INVESTIGATE");assert.equal(resumed.puzzle.source,puzzle.lines.join("\n"));assert.equal(resumed.puzzle.gaps,undefined);
    assert.equal(await models.AcademyWork.countDocuments({teamId:teams[0].id,level:1}),5);
    // A genuinely unapproved teammate must still block enrollment; this is not
    // a blanket bypass of Phase 1 or an automatic arrival for another player.
    assert.equal((await playerStage(gamers[9])).crashReady,false);
    assert.equal((await playerStage(gamers[9])).flight,true);
    await assert.rejects(academyAction(gamers[5],{action:"ENTER_LEVEL",level:1}),error=>error.status===403);
    assert.equal(await models.AcademyEnrollment.countDocuments({teamId:teams[1].id}),0);
    assert.equal(await models.AcademyWork.countDocuments({teamId:teams[1].id}),0);
  }finally{await mongoose.disconnect();}
});
