import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { randomUUID } from "node:crypto";
import { models } from "../lib/db.js";
import { pilotFixture, sprintConfig } from "./pilot-fixture.mjs";
import { pilotAction, pilotSnapshot } from "../lib/pilot-engine.js";
import { syncExpeditionRole } from "../lib/player-stage.js";
import { SCHEDULED_TEAM_POLICY } from "../lib/scheduled-team-rules.js";
import { teamMembershipChange } from "../lib/team-membership.js";

test("scheduled teams: preview, support quotas, persistent unserved TL and independent replacement", {
  skip: !process.env.TEST_MONGODB_URI, timeout: 120000,
}, async t => {
  const uri = new URL(process.env.TEST_MONGODB_URI); uri.pathname = `/scheduled_teams_${Date.now()}`;
  process.env.MONGODB_URI = uri.toString();
  try {
    const { cc, mc, otherMC, gamers, teams, cohortId } = await pilotFixture(2);
    const small = [{ ...teams[0], members: teams[0].members.slice(0, 3) }, { ...teams[1], members: teams[1].members.slice(0, 4) }];
    const programme = await models.WeekOneProgram.findById(cohortId);
    programme.data.recovery.published.teams = small;
    programme.markModified("data"); await programme.save();
    const prior = { _id: "historical-sprint", cohortId, state: "CLOSED", createdAt: new Date("2026-11-13T12:00:00Z"), version: 1,
      data: { number: 1, teams: small.map(row => ({ teamId: row.id, members: row.members, leaderId: row.members[0], kickoff: { at: "2026-11-09T07:00:00Z" } })),
        acceptances: small.map(row => ({ teamId: row.id, decision: "ACCEPTED", key: "Key 1" })), gates: [] } };
    await models.PilotSprint.create(prior);
    const oldHistory = await models.PilotSprint.findById(prior._id).lean();
    let now = new Date("2026-11-13T07:00:00Z");
    const reason = "Synthetic scheduled team support and authority verification.";
    const call = (user, action, body = {}) => pilotAction(user, action, { requestId: randomUUID(), reason, ...body }, now);
    const snapshot = user => pilotSnapshot(user, now);
    let sprintId;
    await t.test("small teams need CC support approval; Saturday preview cannot mutate roles or start player work", async () => {
      await call(cc, "draft", { config: sprintConfig(small, mc, 2) });
      await assert.rejects(call(cc, "approve"), /support plan/);
      for (const team of small) {
        await assert.rejects(call(mc, "team-policy-approve", { teamId: team.id, supportPlan: reason }), e => e.status === 403);
        await call(cc, "team-policy-approve", { teamId: team.id, supportPlan: reason });
      }
      await call(cc, "approve");
      await assert.rejects(call(cc, "load"), /Saturday preview/);
      const assignments = await models.User.find({ cohortId }).sort({ _id: 1 }).lean();
      now = new Date("2026-11-14T07:00:00Z"); await call(cc, "load");
      const snap = await snapshot(cc); sprintId = snap.sprint._id;
      assert.ok(snap.teams.every(team => team.teamPolicy === SCHEDULED_TEAM_POLICY && !team.leaderId && !team.kickoff));
      await syncExpeditionRole(await models.User.findById(gamers[0]._id).lean(), { flight: false });
      assert.deepEqual(await models.User.find({ cohortId }).sort({ _id: 1 }).lean(), assignments);
      await assert.rejects(call(gamers[0], "daily", { teamId: small[0].id, sod: reason }), /read-only preview/);
      await assert.rejects(call(mc, "kickoff", { teamId: small[0].id, evidence: reason }), /scheduled end/);
      assert.equal(await models.PilotDaily.countDocuments({ state: "SHARED_SUPPORT" }), 0);
    });
    await t.test("Monday selects only unserved leaders and retries cannot reroll; old records and deadlines stay intact", async () => {
      now = new Date("2026-11-16T07:00:00Z");
      for (const team of small) {
        await call(mc, "kickoff", { teamId: team.id, evidence: reason });
        const before = (await snapshot(cc)).teams.find(row => row.teamId === team.id);
        assert.notEqual(before.leaderId, team.members[0]);
        await call(mc, "kickoff", { teamId: team.id, evidence: reason });
        const after = (await snapshot(cc)).teams.find(row => row.teamId === team.id);
        assert.deepEqual(after.leadershipHistory, before.leadershipHistory);
        const users = await models.User.find({ _id: { $in: team.members } }).lean();
        assert.equal(users.filter(user => user.teamRoleCodes?.includes("TEAM_LEAD")).length, 1);
        assert.equal(users.find(user => user.teamRoleCodes?.includes("TEAM_LEAD"))._id, before.leaderId);
      }
      assert.deepEqual(await models.PilotSprint.findById(prior._id).lean(), oldHistory);
    });
    await t.test("daily shared credits are atomic, reset without carry-over and never change personal marks or balances", async () => {
      const before = await models.User.find({ cohortId }).sort({ _id: 1 }).lean();
      const body = { teamId: small[0].id, evidence: reason };
      await assert.rejects(call(otherMC, "support-use", body), e => e.status === 403);
      const results = await Promise.allSettled([call(mc, "support-use", body), call(mc, "support-use", body), call(cc, "support-use", body)]);
      assert.equal(results.filter(row => row.status === "fulfilled").length, 2);
      const requestId = randomUUID(), single = { requestId, reason, evidence: reason, teamId: small[1].id };
      await pilotAction(mc, "support-use", single, now); await pilotAction(mc, "support-use", single, now);
      await assert.rejects(call(mc, "support-use", { teamId: small[1].id, evidence: reason }), /allowance is used/);
      assert.equal((await snapshot(gamers[0])).support.find(row => row.teamId === small[0].id).remaining, 0);
      now = new Date("2026-11-17T07:00:00Z");
      assert.equal((await snapshot(mc)).support.find(row => row.teamId === small[0].id).remaining, 2);
      await call(mc, "support-use", body);
      assert.deepEqual(await models.User.find({ cohortId }).sort({ _id: 1 }).lean(), before);
      assert.equal(await models.PilotLedger.countDocuments({}), 0);
    });
    await t.test("MC recommends and CC decides replacements; prior TL loses access and pending reviews retain their deadlines", async () => {
      const team = (await snapshot(cc)).teams.find(row => row.teamId === small[0].id);
      const oldLeader = gamers.find(user => user._id === team.leaderId), candidate = team.members.find(id => id !== team.leaderId);
      const task = await models.PilotTask.findOne({ sprintId, teamId: team.teamId, userId: candidate }).lean();
      const dueAt = "2026-11-17T12:00:00Z";
      await models.PilotReview.create({ _id: "pending-peer-review", cohortId, sprintId, teamId: team.teamId, userId: candidate,
        state: "PENDING", createdAt: now, data: { taskId: task._id, kind: "STAGE", index: 0, reviewerId: oldLeader._id, dueAt } });
      const tasksBefore = await models.PilotTask.find({ sprintId }).sort({ _id: 1 }).lean();
      await call(mc, "leader-replacement-request", { teamId: team.teamId, candidateId: candidate });
      const request = (await snapshot(cc)).teams.find(row => row.teamId === team.teamId).replacementRequests.at(-1);
      await assert.rejects(call(mc, "leader-replacement-approve", { teamId: team.teamId, replacementId: request.id, approve: true }), e => e.status === 403);
      await call(cc, "leader-replacement-approve", { teamId: team.teamId, replacementId: request.id, approve: true });
      const current = (await snapshot(cc)).teams.find(row => row.teamId === team.teamId);
      assert.equal(current.leaderId, candidate); assert.equal(current.leadershipHistory.length, 2);
      assert.ok(!(await models.User.findById(oldLeader._id).lean()).teamRoleCodes.includes("TEAM_LEAD"));
      const routed = await models.PilotReview.findById("pending-peer-review").lean();
      assert.equal(routed.data.reviewerId, mc._id); assert.equal(routed.data.dueAt, dueAt);
      await assert.rejects(call(oldLeader, "review", { reviewId: routed._id, decision: "OK" }), e => e.status === 403);
      assert.deepEqual(await models.PilotTask.find({ sprintId }).sort({ _id: 1 }).lean(), tasksBefore);
      assert.deepEqual(await models.PilotSprint.findById(prior._id).lean(), oldHistory);
    });
    await t.test("scheduled roster amendments require CC and never select a replacement TL implicitly", async () => {
      const team = (await snapshot(cc)).teams.find(row => row.teamId === small[0].id);
      const body = { teamId: team.teamId, userId: team.leaderId, action: "DISCONTINUE", reason, preview: true };
      await assert.rejects(teamMembershipChange(cc, body, now), /TL replacement/);
      body.userId = team.members.find(id => id !== team.leaderId);
      const mcPreview = await teamMembershipChange(mc, body, now);
      await assert.rejects(teamMembershipChange(mc, { ...body, preview: false, token: mcPreview.token }, now), e => e.status === 403);
      const preview = await teamMembershipChange(cc, body, now);
      await teamMembershipChange(cc, { ...body, preview: false, token: preview.token }, now);
      const after = (await snapshot(cc)).teams.find(row => row.teamId === team.teamId);
      assert.equal(after.leaderId, team.leaderId);
      assert.deepEqual(after.leadershipHistory, team.leadershipHistory);
      await assert.rejects(call(mc, "support-use", { teamId: team.teamId, evidence: reason }), /support plan/);
      await call(cc, "team-policy-approve", { teamId: team.teamId, supportPlan: reason, reference: reason, dailyCredits: 1 });
      const roles = await models.User.find({ teamId: team.teamId, role: "GAMER", active: { $ne: false } }).lean();
      assert.equal(roles.filter(user => user.teamRoleCodes?.includes("TEAM_LEAD")).length, 1);
      assert.deepEqual(await models.PilotSprint.findById(prior._id).lean(), oldHistory);
    });
  } finally { await mongoose.connection.dropDatabase(); await mongoose.disconnect(); }
});
