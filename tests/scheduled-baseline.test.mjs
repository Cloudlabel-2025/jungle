import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { connect, models } from "../lib/db.js";
import { dayOneAction, dayOneSnapshot } from "../lib/day-one.js";
import { weekOneAction, weekOneSnapshot } from "../lib/week-one.js";
import { programAction } from "../lib/week-one-program.js";
import { blankProgram } from "../lib/week-one-program-rules.js";
import { SCHEDULED_BASELINE_POLICY } from "../lib/day-one-policy.js";
import { fixtureConfig } from "./day-one-fixture.mjs";
import { fixtureRules } from "./week-one-program-fixture.mjs";

test("scheduled baseline: new policy, exact timer, private criteria and preserved older assignments/results", {
  skip: !process.env.TEST_MONGODB_URI, timeout: 120000,
}, async t => {
  const uri = new URL(process.env.TEST_MONGODB_URI); uri.pathname = `/scheduled_baseline_${Date.now()}`;
  process.env.MONGODB_URI = uri.toString(); await connect();
  for (const model of Object.values(models)) await model.init();
  const cohortId = "scheduled", cc = { _id: "cc", name: "CC", role: "CENTRE_COMMAND", cohortId, email: "cc@baseline.invalid" };
  const mc = { ...cc, _id: "mc", role: "MISSION_COMMANDER", email: "mc@baseline.invalid" };
  const players = Array.from({ length: 3 }, (_, i) => ({ ...cc, _id: `g${i}`, role: "GAMER", email: `g${i}@baseline.invalid` }));
  const pack = fixtureConfig(), start = new Date(pack.officialStart), at = m => new Date(+start + m * 60000);
  const call = (user, action, body = {}, minute = 0) => dayOneAction(user, action, body, at(minute));
  const why = "Synthetic authorised baseline review; preserve all prior work.";
  const record = userId => models.DayOneRecord.findOne({ cohortId, userId }).lean();
  try {
    await models.User.insertMany([cc, mc, ...players]);
    await models.Cohort.create({ _id: cohortId, name: "Scheduled baseline", college: "Fixture", startDate: pack.day, currentWeek: 1 });
    await models.WeekOneProgram.create({ _id: cohortId, version: 1, data: { ...blankProgram(), progressionMode: "SCHEDULED" } });
    const historical = { _id: `${cohortId}:g2`, cohortId, userId: "g2", version: 7,
      data: { config: { ...pack, version: 7, durationMinutes: 45 }, genreId: "genre-2", clockAt: start.toISOString(),
        acknowledgedAt: start.toISOString(), startedAt: start.toISOString(), deadline: at(45).toISOString(),
        extensions: [], submissions: [{ id: "saved-submission", url: "https://example.invalid/old-thread", at: at(5).toISOString() }],
        assessment: { total: 24, max: 33, approvedAt: at(10).toISOString() }, ledger: [] } };
    await models.DayOneRecord.create(historical);
    const old = await record("g2");
    await t.test("CC release enforces four approved questions and cannot be bypassed with client fields", async () => {
      await assert.rejects(call(mc, "release", { config: pack, revision: 0 }), e => e.status === 403);
      await assert.rejects(call(cc, "release", { config: { ...pack, selectionMode: "research-2026-11-12" }, revision: 0 }), /four CC-approved/);
      await call(cc, "release", { config: { ...pack, durationMinutes: 1 }, revision: 0 });
      const setup = await models.DayOneSetup.findById(cohortId).lean();
      assert.equal(setup.released.durationMinutes, 90);
      assert.equal(setup.released.genres.length, 4);
      assert.equal(setup.released.baselinePolicy, SCHEDULED_BASELINE_POLICY);
      assert.equal((await dayOneSnapshot(players[0], start)).config, null);
      await programAction(cc, "publish-rules", fixtureRules, start);
      await weekOneAction(cc, "open", { day: 1, revision: (await weekOneSnapshot(cc)).revision }, start);
      for (const player of players.slice(0, 2)) await call(player, "clock");
      await call(players[0], "genre", { genreId: "genre-1" });
      await call(players[0], "acknowledge");
      await assert.rejects(call(players[0], "genre", { genreId: "genre-2" }), /locked|already|once|acknowledge/i);
    });
    await t.test("90 minutes starts at Start, repeated starts retain the deadline, and expiry retains saved work", async () => {
      await call(players[0], "start", {}, 1);
      assert.equal((await record("g0")).data.deadline, at(91).toISOString());
      await call(players[0], "start", {}, 5);
      assert.equal((await record("g0")).data.deadline, at(91).toISOString());
      await call(players[0], "draft", { url: "https://example.invalid/saved-draft" }, 90);
      const beforeExpiry = await record("g0");
      await assert.rejects(call(players[0], "draft", { url: "https://example.invalid/too-late" }, 91), /timer has ended/);
      await assert.rejects(call(players[0], "submit", { url: "https://example.invalid/too-late" }, 91), /timer has ended/);
      assert.deepEqual(await record("g0"), beforeExpiry);
      await assert.rejects(call(mc, "extend", { userId: "g0", deadline: at(120).toISOString(), reason: why }, 92), e => e.status === 403);
      await call(cc, "extend", { userId: "g0", deadline: at(120).toISOString(), reason: why }, 92);
      await call(players[0], "draft", { url: "https://example.invalid/extended-draft" }, 100);
      assert.equal((await record("g0")).data.deadline, at(120).toISOString());
      await call(players[0], "submit", { url: "https://example.invalid/extended-submission" }, 101);
      const submitted = await record("g0");
      await call(cc, "verify", { userId: "g0", revisionId: submitted.data.submissions.at(-1).id, status: "VERIFIED", reason: why }, 102);
      await call(cc, "assessment", { userId: "g0", ai: Array(5).fill(3), human: Array(5).fill(3), notes: why }, 103);
      await call(cc, "approve", { userId: "g0" }, 104);
      assert.equal((await record("g0")).data.assessment.max, 33);
      const graded = await record("g0");
      await assert.rejects(call(cc, "review-link", { userId: "g0", revisionId: graded.data.submissions.at(-1).id }, 105), /without automatic flight scoring/);
      await assert.rejects(call(cc, "level-result", { userId: "g0", members: ["g0"], versions: { g0: graded.version },
        operation: "result", stars: 3, reason: why }, 105), /not flight stars/);
      assert.deepEqual(await record("g0"), graded);
    });
    await t.test("late starts need a full approved window and private CC criteria stay out of MC/player snapshots and audit events", async () => {
      await call(players[1], "genre", { genreId: "genre-3" }); await call(players[1], "acknowledge");
      await assert.rejects(call(players[1], "start", {}, 450), /full 90-minute/);
      assert.equal((await record("g1")).data.startedAt, undefined);
      for (const user of [players[0], mc]) {
        const view = await dayOneSnapshot(user, at(100));
        assert.equal(view.config.rubric, undefined);
        assert.equal(view.config.markingInstructions, undefined);
        assert.ok(!JSON.stringify(view.events).includes('"rubric"'));
        assert.equal(view.records.find(row => row.userId === "g0").config.rubric, undefined);
      }
      const command = await dayOneSnapshot(cc, at(100));
      assert.equal(command.records.find(row => row.userId === "g0").config.rubric.length, 5);
      assert.deepEqual(await record("g2"), old);
      const oldView = (await dayOneSnapshot(players[2], at(100))).records[0];
      assert.equal(oldView.deadline, at(45).toISOString());
      assert.equal(oldView.config.genres[1].question, old.data.config.genres[1].question);
      assert.equal(oldView.config.durationMinutes, 45);
    });
  } finally { await mongoose.connection.dropDatabase(); await mongoose.disconnect(); }
});
