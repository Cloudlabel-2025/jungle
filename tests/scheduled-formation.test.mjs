import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { connect, models } from "../lib/db.js";
import { programAction } from "../lib/week-one-program.js";
import { blankProgram } from "../lib/week-one-program-rules.js";
import { emptyRecovery } from "../lib/recovery-rules.js";

test("scheduled formation: 1/2-player exceptions are separate CC decisions and existing rosters cannot be moved", {
  skip: !process.env.TEST_MONGODB_URI, timeout: 120000,
}, async () => {
  const uri = new URL(process.env.TEST_MONGODB_URI); uri.pathname = `/scheduled_formation_${Date.now()}`;
  process.env.MONGODB_URI = uri.toString(); await connect(); for (const model of Object.values(models)) await model.init();
  const cohortId = "formation", cc = { _id: "cc", name: "CC", role: "CENTRE_COMMAND", cohortId, email: "cc@formation.invalid" };
  const mc = { ...cc, _id: "mc", role: "MISSION_COMMANDER", email: "mc@formation.invalid" };
  const players = [0, 1].map(i => ({ ...cc, _id: `g${i}`, email: `g${i}@formation.invalid`, role: "GAMER" }));
  const reason = "Synthetic approved team formation and support evidence.";
  const call = (user, action, body = {}) => programAction(user, action, { reason, ...body }, new Date("2026-11-07T07:00:00Z"));
  const data = async () => (await models.WeekOneProgram.findById(cohortId).lean()).data;
  try {
    await models.User.insertMany([cc, mc, ...players]);
    const r = emptyRecovery(); r.policy = { version: "pack3a-v1.1" }; r.fridayVersion = 1;
    const p = { ...blankProgram(), progressionMode: "SCHEDULED", locked: true, recovery: r,
      groups: [{ id: "temporary-week-one", members: players.map(player => player._id) }],
      publications: [{ version: 1, results: players.map(player => ({ userId: player._id, name: player.name, total: 80 })) }] };
    await models.WeekOneProgram.create({ _id: cohortId, version: 1, data: p });
    const prepare = async () => {
      await call(cc, "recovery-lock-eligible"); await call(cc, "recovery-generate-teams"); await call(mc, "recovery-team-review");
      return (await data()).recovery.proposals.at(-1).teams[0].id;
    };
    const teamId = await prepare();
    assert.equal((await data()).recovery.proposals.at(-1).teams[0].credits, 0, "no unapproved 1/2-player allowance");
    await assert.rejects(call(cc, "recovery-lock-teams"), /1\/2-player exception/);
    await assert.rejects(call(mc, "recovery-team-policy", { teamId, supportPlan: reason, reference: reason, dailyCredits: 1 }), e => e.status === 403);
    await assert.rejects(call(cc, "recovery-team-policy", { teamId, supportPlan: reason }), /exception/);
    await call(cc, "recovery-team-policy", { teamId, supportPlan: reason, reference: reason, dailyCredits: 1 });
    await call(cc, "recovery-team-policy", { teamId, supportPlan: "Renewed support plan with retained original approval evidence.", reference: reason, dailyCredits: 1 });
    assert.equal((await data()).recovery.proposals.at(-1).formationApprovalHistory[0].approval.supportPlan, reason);
    await call(cc, "recovery-lock-teams"); await call(cc, "recovery-publish-teams");
    const published = (await data()).recovery.published;
    assert.equal(published.teams[0].credits, 1);
    assert.ok(published.teams[0].formationApproval.exception);
    const crew = await models.Team.findById(published.teams[0].id).lean();
    assert.equal(crew.commanderId, mc._id);
    const assigned = await models.User.find({ role: "GAMER", cohortId }).sort({ _id: 1 }).lean();
    assert.ok(assigned.every(user => user.teamId === crew._id));
    assert.deepEqual((await data()).groups, p.groups, "temporary group history remains separate");
    await call(cc, "recovery-amend-roster");
    const nextId = await prepare();
    await call(cc, "recovery-team-policy", { teamId: nextId, supportPlan: reason, reference: reason, dailyCredits: 1 });
    await call(cc, "recovery-lock-teams");
    await assert.rejects(call(cc, "recovery-publish-teams"), /Existing team assignments are preserved/);
    assert.deepEqual(await models.User.find({ role: "GAMER", cohortId }).sort({ _id: 1 }).lean(), assigned);
    assert.equal(await models.Team.countDocuments({ cohortId }), 1);
    assert.deepEqual((await data()).recovery.publicationHistory[0], published);
  } finally { await mongoose.connection.dropDatabase(); await mongoose.disconnect(); }
});
