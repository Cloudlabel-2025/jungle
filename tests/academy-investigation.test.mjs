import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { connect,models } from "../lib/db.js";
import { academyAction,academySnapshot,academyHistory } from "../lib/academy.js";
import { referencePuzzle,chooseGaps,publicInvestigation,checkInvestigation } from "../lib/academy-puzzles.js";
import { pilotFixture } from "./academy-fixture.mjs";
import { pinLegacyAcademy } from "./academy-legacy-fixture.mjs";
import {approveFixtureLevel} from "./academy-review-fixture.mjs";

test("investigation provides a continuous damaged file without revealing missing positions and preserves old saved answers",()=>{
  for(let slot=0;slot<5;slot++){
    const work={level:1,slot,gaps:chooseGaps(1,slot,"investigation-seed"),answers:{}};
    const ref=referencePuzzle(1,slot),puzzle=publicInvestigation(work);
    assert.equal(puzzle.mode,"INVESTIGATE");assert.equal(puzzle.gaps,undefined);assert.equal(puzzle.lines,undefined);
    assert.equal(puzzle.source,ref.lines.filter((_,i)=>!work.gaps.includes(i)).join("\n"));
    assert.equal(checkInvestigation(work,puzzle.source).passed,false);
    assert.equal(checkInvestigation(work,ref.lines.join("\n")).passed,true);
    work.answers[work.gaps[0]]=ref.lines[work.gaps[0]];
    assert.ok(publicInvestigation(work).source.includes(ref.lines[work.gaps[0]]));
    work.repairSource="saved partial file";assert.equal(publicInvestigation(work).source,"saved partial file");
  }
});

test("full-file investigation saves, checks and submits through the existing grading and reward flow without exposing gaps",{skip:!process.env.TEST_MONGODB_URI,timeout:120000},async()=>{
  const uri=new URL(process.env.TEST_MONGODB_URI);uri.pathname=`investigation_${Date.now()}`;process.env.MONGODB_URI=uri.toString();await connect();
  try{
    const {gamers,teams,mc}=await pilotFixture(1),player=gamers[0],teamId=teams[0].id;
    const act=(who,action,body={})=>academyAction(who,{action,teamId,...body});
    await pinLegacyAcademy(teamId);
    await act(player,"ENTER_LEVEL",{level:1});
    let snapshot=await academySnapshot(player),work=snapshot.works.find(w=>w.userId===player._id);
    assert.equal(work.answers,undefined);assert.equal(work.puzzle.gaps,undefined);assert.equal(work.puzzle.lines,undefined);
    assert.equal(snapshot.works.find(w=>w.userId===gamers[1]._id).puzzle,undefined);
    const stored=await models.AcademyWork.findById(work._id).lean(),ref=referencePuzzle(1,stored.slot),source=ref.lines.join("\n");
    await assert.rejects(act(gamers[1],"SAVE_REPAIR",{workId:work._id,version:work.version,source}),e=>e.status===403);
    await assert.rejects(act(player,"SUBMIT",{workId:work._id,version:work.version,source:work.puzzle.source,evidence:{explanation:"This is an incomplete investigation which must not pass the checks."}}),e=>e.status===409);
    await assert.rejects(act(player,"SAVE_REPAIR",{workId:work._id,version:work.version,source:"x".repeat(16001)}),e=>e.status===400);
    const oldAnswers=Object.fromEntries(stored.gaps.map((line,index)=>[line,index===0?ref.lines[line]:""]));
    const migrated=await act(player,"SAVE_REPAIR",{workId:work._id,version:work.version,answers:oldAnswers});
    assert.equal(migrated.work.puzzle.source.split("\n").length,ref.lines.length-1);assert.equal(migrated.work.puzzle.gaps,undefined);
    let response=await act(player,"SAVE_REPAIR",{workId:work._id,version:migrated.work.version,source:"<section>Saved draft</section>"});
    assert.equal(response.work.puzzle.source,"<section>Saved draft</section>");
    response=await act(player,"RUN_REPAIR",{workId:work._id,version:response.work.version,source});
    assert.equal(response.result.passed,true);assert.equal(response.work.puzzle.gaps,undefined);
    const equivalentSource=source.replace('<input ','<input\n name="response" ').replace(' required>',' required />');
    response=await act(player,"SAVE_REPAIR",{workId:work._id,version:response.work.version,source:equivalentSource,evidence:{explanation:"I inspected the screen, restored its missing HTML structure and checked the accessible controls."}});
    assert.equal(response.work.result.passed,true,"Saving an explanation and equivalent HTML must preserve a passing result");
    const complete=await act(player,"SUBMIT",{workId:work._id,version:response.work.version,source:equivalentSource,evidence:{explanation:"I inspected the screen, restored its missing HTML structure and checked the accessible controls."}});
    assert.equal(complete.work.state,"ACCEPTED");assert.equal(complete.work.stars,null);assert.equal(complete.reward,null);
    assert.deepEqual((await approveFixtureLevel(mc,teamId,1,3,0,player._id))[0].reward,{xp:900,trophies:180});
    const history=await academyHistory(player,teamId,work._id);
    const submitted=history.events.find(e=>e.kind==="SUBMITTED");assert.equal(submitted.details.source,equivalentSource);assert.equal(submitted.details.answers,undefined);
    const after=await models.AcademyWork.findById(work._id).lean();assert.deepEqual(after.gaps,stored.gaps);assert.equal(after.seed,stored.seed);assert.equal(after.repairSource,equivalentSource);
    snapshot=await academySnapshot(player);
    await act(player,"RETRY_LEVEL",{level:1,version:snapshot.enrollmentVersion});
    snapshot=await academySnapshot(player);const retry=snapshot.works.find(w=>w.userId===player._id&&w.retryAttempt===1);
    assert.notEqual(retry.puzzle.source,source);assert.equal(retry.puzzle.gaps,undefined);
    assert.equal((await models.AcademyWork.findById(work._id).lean()).repairSource,equivalentSource);
  }finally{await mongoose.disconnect();}
});
