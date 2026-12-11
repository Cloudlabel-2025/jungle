import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { connect, models } from "../lib/db.js";
import { weekOneAction, weekOneSnapshot } from "../lib/week-one.js";
import { programAction, programSnapshot } from "../lib/week-one-program.js";
import { outcomeRows, readinessReviewDigest } from "../lib/week-one-outcomes.js";
import { blankProgram } from "../lib/week-one-program-rules.js";
import { initialDays } from "../lib/week-one-rules.js";
import { emptyRecovery, hash } from "../lib/recovery-rules.js";
import { fixtureConfig } from "./day-one-fixture.mjs";
import { fixtureRules } from "./week-one-program-fixture.mjs";
import { scheduledSprintAuthority } from "../lib/scheduled-sprint-authority.js";

test("scheduled authority rejects stale decisions and preserves completion/academy records", {
  skip: !process.env.TEST_MONGODB_URI, timeout: 120000,
}, async t => {
  const uri = new URL(process.env.TEST_MONGODB_URI);
  uri.pathname = `/programme_authority_${Date.now()}`;
  process.env.MONGODB_URI = uri.toString();
  await connect();
  for (const model of Object.values(models)) await model.init();
  const cohortId = "authority";
  const cc = { _id: "cc", name: "CC", email: "cc@authority.invalid", role: "CENTRE_COMMAND", cohortId };
  const mc = { ...cc, _id: "mc", email: "mc@authority.invalid", role: "MISSION_COMMANDER" };
  const gamers = Array.from({ length: 5 }, (_, i) => ({ ...cc, _id: `g${i}`,
    email: `g${i}@authority.invalid`, role: "GAMER", teamId: "saved-team" }));
  const config = fixtureConfig(), now = new Date(config.officialStart);
  const why = { reason: "Independent review of synthetic evidence in the disposable test cohort." };
  const call = (user, action, body = {}) => programAction(user, action, { ...why, ...body }, now);
  const data = async () => (await models.WeekOneProgram.findById(cohortId).lean()).data;
  const control = async (user, action, values = {}, at = now) => weekOneAction(user, action,
    { day: 1, revision: (await weekOneSnapshot(user)).revision, ...values }, at);
  try {
    await models.User.insertMany([cc, mc, ...gamers]);
    const p = blankProgram(); p.progressionMode = "SCHEDULED";
    p.rules = [{ ...fixtureRules, version: 1, publishedBy: cc._id, publishedAt: now.toISOString() }];
    await models.WeekOneProgram.create({ _id: cohortId, version: 0, data: p });
    const days = initialDays().map(day => ({ ...day, officialStart: config.officialStart,
      scheduledEnd: config.closingCutoff, content: { activities: [] } }));
    Object.assign(days[0], { state: "PREPARED", content: config, contentVersion: 1,
      officialStart: config.officialStart, scheduledEnd: config.closingCutoff });
    await models.WeekOneRelease.create({ _id: cohortId, revision: 0, days });

    await t.test("only current authorised CC can open, publish an agenda and close scheduled days", async () => {
      const before = await models.WeekOneRelease.findById(cohortId).lean();
      await assert.rejects(control(mc, "open"), e => e.status === 403);
      assert.deepEqual(await models.WeekOneRelease.findById(cohortId).lean(), before);
      await models.User.updateOne({ _id: cc._id }, { $set: { permissions: [] } });
      await assert.rejects(control(cc, "open"), e => e.status === 403);
      await models.User.updateOne({ _id: cc._id }, { $unset: { permissions: 1 } });
      await assert.rejects(control({ ...cc, cohortId: "outside" }, "open"), e => e.status === 403);
      await control(cc, "open");
      await assert.rejects(control(mc, "publish-agenda", { text: "Synthetic day agenda for evidence review." }), e => e.status === 403);
      await control(cc, "publish-agenda", { text: "Synthetic day agenda for evidence review." });
      await assert.rejects(control(mc, "close", {}, new Date(config.closingCutoff)), e => e.status === 403);
      await control(cc, "close", {}, new Date(config.closingCutoff));
      const events = await models.WeekOneEvent.find({ cohortId, kind: { $in: ["OPEN", "PUBLISH-AGENDA", "CLOSE"] } }).lean();
      assert.equal(events.length, 3);
      assert.ok(events.every(row => row.actorId === cc._id));
    });

    await t.test("publication rejects source changes with equal scores and revoked or impersonated MC signoff", async () => {
      const context = async () => ({ cohortId, p: await data(),
        release: await models.WeekOneRelease.findById(cohortId).lean() });
      const signoff = async (by = mc._id) => {
        const ctx = await context(); const rows = await outcomeRows(ctx);
        const digest = await readinessReviewDigest(ctx, rows);
        // Seed only the prior MC decision; the full Week 1 suite exercises obtaining it.
        await models.WeekOneProgram.updateOne({ _id: cohortId }, { $set: { "data.signoff": { by, digest, ...why } } });
        return digest;
      };
      await signoff();
      await models.DayOneRecord.create({ _id: "baseline", cohortId, userId: "g0", version: 1,
        data: { startedAt: now.toISOString(), submissions: [{ id: "replacement-source", at: now.toISOString() }] } });
      await assert.rejects(call(cc, "publish-results"), /current MC signoff/);
      await signoff();
      await models.User.updateOne({ _id: mc._id }, { $set: { active: false } });
      await assert.rejects(call(cc, "publish-results"), /Current authorised staff/);
      await models.User.updateOne({ _id: mc._id }, { $set: { active: true, cohortId: "outside" } });
      await assert.rejects(call(cc, "publish-results"), /Current authorised staff/);
      await models.User.updateOne({ _id: mc._id }, { $set: { cohortId, permissions: [] } });
      await assert.rejects(call(cc, "publish-results"), /Current authorised staff/);
      await models.User.updateOne({ _id: mc._id }, { $unset: { permissions: 1 } });
      await signoff(cc._id);
      await assert.rejects(call(cc, "publish-results"), /independent CC/);
      assert.equal((await data()).publications.length, 0);
    });

    await t.test("recovery requires MC then CC, current roster and unchanged reviewed teams before release", async () => {
      const r = emptyRecovery(); r.policy = { version: "pack3a-v1.1" }; r.fridayVersion = 1;
      r.configs = [{ version: 1, teamScoreBasis: "FRIDAY", exams: [] }];
      const submission = { answers: { response: "Synthetic recovery evidence" } };
      const person = { userId: "g0", name: "Gamer", fridayVersion: 1, configVersion: 1,
        choice: { value: "CONTINUE" }, attendance: { status: "ATTENDED" }, history: [], attempts: {} };
      for (const type of ["TECHNOLOGY", "FUN"]) person.attempts[type] = { status: "SUBMITTED", submission,
        assessment: { verified: true, genuine: true, score: 80, source: hash(submission) } };
      r.participants = [person];
      const pub = { version: 1, recognition: { awards: [], examples: [] }, teams: [], rescue: [],
        results: gamers.map((user, i) => ({ userId: user._id, name: user.name, total: i ? 80 : 50 })) };
      await models.WeekOneProgram.updateOne({ _id: cohortId }, { $set: { "data.recovery": r, "data.locked": true,
        "data.correction": null, "data.publications": [pub] } });
      await assert.rejects(call(cc, "recovery-approve-result", { userId: "g0" }), /current MC signoff/);
      await assert.rejects(call(cc, "recovery-signoff", { userId: "g0" }), e => e.status === 403);
      await call(mc, "recovery-signoff", { userId: "g0" });
      await assert.rejects(call(mc, "recovery-approve-result", { userId: "g0" }), e => e.status === 403);
      await call(cc, "recovery-approve-result", { userId: "g0" });
      await call(cc, "recovery-lock-eligible");
      assert.equal((await data()).recovery.eligible.rows.length, 5);
      await models.User.updateOne({ _id: "g4" }, { $set: { active: false } });
      await assert.rejects(call(cc, "recovery-generate-teams"), /active roster changed/);
      await models.User.updateOne({ _id: "g4" }, { $set: { active: true } });
      await call(cc, "recovery-generate-teams");
      // Preserve this already-assigned legacy cohort's publication contract.
      // New unassigned scheduled formation is covered by the Phase 7 suite.
      await models.WeekOneProgram.updateOne({ _id: cohortId }, { $unset: { "data.recovery.proposals.0.formationPolicy": 1 } });
      await assert.rejects(call(cc, "recovery-lock-teams"), /MC review/);
      await call(mc, "recovery-team-review");
      await call(cc, "recovery-lock-teams");
      await models.User.updateOne({ _id: mc._id }, { $set: { active: false } });
      await assert.rejects(call(cc, "recovery-publish-teams"), /Current authorised staff/);
      await models.User.updateOne({ _id: mc._id }, { $set: { active: true } });
      const proposal = (await data()).recovery.proposals.at(-1);
      await models.WeekOneProgram.updateOne({ _id: cohortId }, { $set: {
        "data.recovery.proposals.0.teams.0.members": [...proposal.teams[0].members].reverse() } });
      await assert.rejects(call(cc, "recovery-publish-teams"), /locked team evidence changed/);
      await models.WeekOneProgram.updateOne({ _id: cohortId }, { $set: { "data.recovery.proposals.0.teams": proposal.teams } });
      const assignments = await models.User.find({ role: "GAMER" }).sort({ _id: 1 }).lean();
      await call(cc, "recovery-publish-teams");
      assert.deepEqual(await models.User.find({ role: "GAMER" }).sort({ _id: 1 }).lean(), assignments);
      assert.ok((await data()).recovery.published);
    });

    await t.test("low readiness is held for recovery without automatic deactivation", async () => {
      const saved = await data();
      saved.recovery.published = undefined;
      saved.recovery.participants[0].decision = null;
      await models.WeekOneProgram.updateOne({ _id: cohortId }, { $set: { data: saved } });
      await call(cc, "recovery-lock-eligible");
      assert.ok(!(await data()).recovery.eligible.rows.some(row => row.userId === "g0"));
      assert.notEqual((await models.User.findById("g0").lean()).active, false);
    });

    await t.test("MC holds need a reason and next step, block eligibility, stay private and require CC resolution", async () => {
      const assignments = await models.User.find({ role: "GAMER" }).sort({ _id: 1 }).lean();
      const published = (await data()).publications;
      await assert.rejects(call(cc, "progression-hold", { userId: "g1", nextAction: "Review the supporting evidence with MC." }), e => e.status === 403);
      await assert.rejects(call(mc, "progression-hold", { userId: "g1", nextAction: "" }), /Next review/);
      await call(mc, "progression-hold", { userId: "g1", nextAction: "Review the supporting evidence with MC." });
      await call(cc, "recovery-lock-eligible");
      assert.ok(!(await data()).recovery.eligible.rows.some(row => row.userId === "g1"));
      const own = await programSnapshot(gamers[1], now), other = await programSnapshot(gamers[2], now);
      assert.equal(own.progressionHolds.length, 1);
      assert.equal(other.progressionHolds.length, 0);
      await assert.rejects(call(mc, "progression-resolve-hold", { userId: "g1" }), e => e.status === 403);
      await call(cc, "progression-resolve-hold", { userId: "g1" });
      await assert.rejects(call(cc, "recovery-generate-teams"), /active roster changed/);
      await call(cc, "recovery-lock-eligible");
      assert.ok((await data()).recovery.eligible.rows.some(row => row.userId === "g1"));
      assert.equal((await data()).progressionHolds[0].status, "RESOLVED");
      assert.deepEqual((await data()).publications, published);
      assert.deepEqual(await models.User.find({ role: "GAMER" }).sort({ _id: 1 }).lean(), assignments);
      assert.equal(await models.WeekOneEvent.countDocuments({ cohortId, kind: { $in: ["MC_PROGRESSION_HELD", "CC_PROGRESSION_HOLD_RESOLVED"] } }), 2);
    });

    await t.test("completion MC agenda authority and saved academy work remain unchanged", async () => {
      await models.WeekOneProgram.updateOne({ _id: cohortId }, { $set: { "data.progressionMode": "COMPLETION" } });
      await models.WeekOneRelease.updateOne({ _id: cohortId }, { $unset: { "days.0.agenda": 1 } });
      await models.AcademyEnrollment.create({ _id: "saved-enrollment", cohortId, teamId: "saved-team",
        curriculumVersion: "fullstack-team-v5", definition: { projectVersion: "alumni-onboarding-v1" } });
      await models.AcademyWork.create({ _id: "saved-work", cohortId, teamId: "saved-team", userId: "g0",
        originalUserId: "g0", enrollmentId: "saved-enrollment", level: 1, state: "ACCEPTED", version: 7,
        projectFiles: { "index.html": "preserve this source" } });
      const enrollment = await models.AcademyEnrollment.findById("saved-enrollment").lean();
      const work = await models.AcademyWork.findById("saved-work").lean();
      await control(mc, "publish-agenda", { text: "Existing completion programme MC briefing." });
      await assert.rejects(call(mc, "progression-hold", { userId: "g2", nextAction: "Preserve the existing completion review." }), /existing completion programme/);
      assert.equal((await weekOneSnapshot(mc)).days[0].agenda.publishedBy, mc._id);
      assert.deepEqual(await models.AcademyEnrollment.findById("saved-enrollment").lean(), enrollment);
      assert.deepEqual(await models.AcademyWork.findById("saved-work").lean(), work);
      await models.WeekOneProgram.updateOne({ _id: cohortId }, { $set: { "data.progressionMode": "SCHEDULED" } });
      assert.equal(await scheduledSprintAuthority({ cohortId, session: null, t: { teamId: "saved-team" } }), false,
        "an existing academy retains its authority even with an earlier scheduled entry configuration");
      assert.deepEqual(await models.AcademyWork.findById("saved-work").lean(), work);
    });
  } finally {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
});
