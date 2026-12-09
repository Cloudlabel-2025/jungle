import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { missingFoundationTasks } from "../lib/academy-workload.js";
import { assignmentRole, teamFoundationVersion, foundationPrerequisite } from "../lib/academy-foundation.js";
import { individualTask } from "../lib/academy-individual-project.js";
import { academyLevelResult, ACADEMY_TEAM_SCORE_VERSION } from "../lib/academy-results.js";
import { taskRequirementsVersion } from "../lib/academy-task-requirements.js";
import { models, connect } from "../lib/db.js";
import { pilotFixture } from "./academy-fixture.mjs";
import { academyAction, academySnapshot } from "../lib/academy.js";
import { upgradeIndividualFoundations } from "../lib/academy-individual-upgrade.js";
import {approveFixtureLevel} from "./academy-review-fixture.mjs";
import {defaultAvatar} from "../lib/avatar.js";

test("a former player's accepted contribution stays credited but cannot be opened as another player's personal work", {skip:!process.env.TEST_MONGODB_URI,timeout:120000},async()=>{
  const uri=new URL(process.env.TEST_MONGODB_URI);uri.pathname=`academy_retained_${Date.now()}`;
  process.env.MONGODB_URI=uri.toString();await connect();
  try{
    const {gamers,teams,cc}=await pilotFixture(1),teamId=teams[0].id;
    const avatar={...defaultAvatar(),hairColor:"#473521"};
    await models.User.updateOne({_id:gamers[0]._id},{$set:{avatar}});
    await academyAction(gamers[0],{teamId,action:"ENTER_LEVEL",level:1});
    const former=gamers[4],work=await models.AcademyWork.findOne({teamId,level:1,userId:former._id}).lean();
    await models.AcademyWork.updateOne({_id:work._id},{$set:{state:"ACCEPTED",evidence:{explanation:"Preserve this former teammate's completed contribution."},review:{decision:"ACCEPT",stars:3}}});
    await models.User.updateOne({_id:former._id},{$set:{active:false},$unset:{teamId:1}});
    const player=await academySnapshot(gamers[0],teamId),row=player.works.find(w=>w._id===work._id);
    assert.equal((await academySnapshot(gamers[0],teamId,player.revision)).unchanged,true);
    const oldRevision=player.revision.replace(`${ACADEMY_TEAM_SCORE_VERSION}:`,"");
    assert.equal((await academySnapshot(gamers[0],teamId,oldRevision)).levels[0].maxStarPoints,75);
    const staleInstructions=player.revision.replace(`${taskRequirementsVersion}:`,"");
    const refreshed=await academySnapshot(gamers[0],teamId,staleInstructions);
    assert.equal(refreshed.revision,player.revision);
    assert.ok(refreshed.works.find(w=>w.userId===gamers[0]._id).puzzle.requirements.length);
    const publicMember=player.members.find(p=>p._id===gamers[0]._id);
    assert.equal(publicMember.avatar.hairColor,"#473521");
    assert.equal(publicMember.email,undefined);
    assert.equal(publicMember.passwordHash,undefined);
    assert.equal(row.state,"ACCEPTED");
    assert.equal(row.userId,former._id);
    assert.equal(row.canWork,false);
    assert.equal(row.evidence,undefined);
    assert.equal(row.puzzle,undefined);
    assert.ok(player.formerContributors.some(p=>p.id===former._id&&p.completed===1));
    const staff=await academySnapshot(cc,teamId);
    assert.match(staff.works.find(w=>w._id===work._id).evidence.explanation,/Preserve/);
  }finally{await mongoose.connection.dropDatabase();await mongoose.disconnect();globalThis.__codewildMongo=null;}
});

test("missing curriculum seats keep all 25 unique tasks balanced among 1–5 players", () => {
  for (let count = 1; count <= 5; count++) for (const level of [1, 2]) {
    const members = Array.from({length: count}, (_, i) => `p${i}`);
    const existing = members.flatMap((userId, slot) => Array.from({length: 5}, (_, taskIndex) => ({
      userId, originalUserId: userId, slot, taskIndex, level, core: true, state: "WORKING"
    })));
    const extra = missingFoundationTasks("academy:crew", level, members, existing)
      .map(w => ({...w, level, core: true, state: "WORKING"}));
    const all = [...existing, ...extra];
    const loads = members.map(id => all.filter(w => w.userId === id).length);
    assert.equal(all.length, 25);
    assert.equal(Math.max(...loads) - Math.min(...loads) <= 1, true);
    if (count === 3) assert.deepEqual(loads, [9, 8, 8]);
    assert.equal(new Set(all.map(w => individualTask({...w, enrollmentId: "academy:crew", assignmentVersion: teamFoundationVersion, missionRole: assignmentRole({...w, enrollmentId: "academy:crew", assignmentVersion: teamFoundationVersion})}).id)).size, 25);
    assert.deepEqual(missingFoundationTasks("academy:crew", level, members, all), []);
    const accepted = all.map(w => ({...w, expectedCoreTasks: 25, state: "ACCEPTED"}));
    assert.equal(academyLevelResult(accepted.slice(0, 24), level).complete, false);
    assert.equal(academyLevelResult(accepted, level).complete, true);
    for (const work of extra) assert.equal(foundationPrerequisite({...work, kind: "FOUNDATION"}, accepted), true);
  }
});

test("three-player level entry fills missing seats once and preserves saved progress", {skip: !process.env.TEST_MONGODB_URI, timeout: 120000}, async () => {
  const uri = new URL(process.env.TEST_MONGODB_URI); uri.pathname = `/academy_workload_${Date.now()}`;
  process.env.MONGODB_URI = uri.toString(); await connect();
  try {
    const {gamers, teams, cc} = await pilotFixture(1); const teamId = teams[0].id;
    await models.User.updateMany({_id: {$in: gamers.slice(3).map(p => p._id)}}, {$set: {active: false}, $unset: {teamId: 1}});
    await academyAction(gamers[0], {teamId, action: "ENTER_LEVEL", level: 1});
    let rows = await models.AcademyWork.find({teamId, level: 1}).lean();
    assert.equal(rows.length, 25);
    assert.deepEqual(gamers.slice(0, 3).map(p => rows.filter(w => w.userId === p._id).length), [9, 8, 8]);
    assert.ok(rows.every(w => w.expectedCoreTasks === 25));
    const saved = rows.find(w => w.slot === 0 && w.taskIndex === 0);
    await models.AcademyWork.updateOne({_id: saved._id}, {$set: {state: "ACCEPTED", projectFiles: {"saved.js": "preserve"}}});
    // Simulate a previously started 15-task crew before this fix.
    await models.AcademyWork.deleteMany({teamId, level: 1, slot: {$gte: 3}});
    await academyAction(gamers[0], {teamId, action: "ENTER_LEVEL", level: 1});
    rows = await models.AcademyWork.find({teamId, level: 1}).lean();
    assert.equal(rows.length, 25);
    assert.deepEqual(gamers.slice(0, 3).map(p => rows.filter(w => w.userId === p._id).length), [9, 8, 8]);
    assert.equal(rows.find(w => w._id === saved._id).state, "ACCEPTED");
    assert.deepEqual(rows.find(w => w._id === saved._id).projectFiles, {"saved.js": "preserve"});
    await academyAction(gamers[0], {teamId, action: "ENTER_LEVEL", level: 1});
    assert.equal(await models.AcademyWork.countDocuments({teamId, level: 1}), 25);
    await models.AcademyWork.updateMany({teamId, level: 1, slot: {$lt: 3}}, {$set: {state: "ACCEPTED"}});
    await assert.rejects(academyAction(gamers[0], {teamId, action: "ENTER_LEVEL", level: 2}), /Complete the previous level/);
    await models.AcademyWork.updateMany({teamId, level: 1}, {$set: {state: "ACCEPTED",evidence:{explanation:"Synthetic fixture verified the completed task and documented its repaired behaviour."}}});
    await approveFixtureLevel(cc,teamId,1);
    await academyAction(gamers[0], {teamId, action: "ENTER_LEVEL", level: 2});
    assert.equal(await models.AcademyWork.countDocuments({teamId, level: 2}), 25);
    const request = {teamId, restartLevelOne: true};
    const preview = await upgradeIndividualFoundations(mongoose.connection.db, request);
    assert.equal(preview.newTasks, 25);
    const session = await mongoose.connection.startSession();
    try {
      await session.withTransaction(() => upgradeIndividualFoundations(mongoose.connection.db, {...request, apply: true, planToken: preview.planToken}, session));
    } finally { await session.endSession(); }
    rows = await models.AcademyWork.find({teamId, level: 1, archivedAt: {$exists: false}}).lean();
    assert.equal(rows.length, 25);
    assert.deepEqual(gamers.slice(0, 3).map(p => rows.filter(w => w.userId === p._id).length), [9, 8, 8]);
  } finally { await mongoose.connection.dropDatabase(); await mongoose.disconnect(); globalThis.__codewildMongo = null; }
});
