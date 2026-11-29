import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { randomUUID } from "node:crypto";
import { models } from "../lib/db.js";
import {
  graduationRows,
  graduationProjection,
} from "../lib/flight-graduation.js";
import { programAction, programSnapshot } from "../lib/week-one-program.js";
import { playerStage, completeCrashArrival } from "../lib/player-stage.js";
import { phaseTwoRoster, releasedToPhaseTwo } from "../lib/phase-two-roster.js";
import { pilotAction, pilotSnapshot } from "../lib/pilot-engine.js";
import { pilotFixture, sprintConfig } from "./pilot-fixture.mjs";
import { blankProgram } from "../lib/week-one-program-rules.js";

const reason =
  "Cohort summary and exceptions checked against all five automatic level results.";
function records(roster) {
  return {
    roster,
    originals: roster.map((u) => ({
      userId: u._id,
      data: {
        levelOne: { automatic: { completed: true, stars: 2 } },
        submissions: [{ id: `${u._id}-d1` }],
      },
    })),
    levels: roster.flatMap((u) =>
      [2, 3, 4, 5].map((day) => ({
        userId: u._id,
        day,
        data: { automatic: { completed: true, stars: 2 } },
      })),
    ),
    attempts: [],
  };
}
test("completion release uses five completed levels, preserves stars and invalidates stale reviews", () => {
  const source = records([
    { _id: "one", name: "One" },
    { _id: "two", name: "Two" },
    { _id: "three", name: "Three" },
  ]);
  let rows = graduationRows(source);
  assert.ok(rows.every((r) => r.status === "READY" && r.totalStars === 10));
  const state = {
    reviews: [
      {
        id: "review",
        by: "mc",
        name: "MC",
        rows: Object.fromEntries(rows.map((r) => [r.userId, r.digest])),
      },
    ],
    holds: {},
  };
  rows = graduationRows({ ...source, state });
  assert.ok(rows.every((r) => r.status === "REVIEWED"));
  const p = { progressionMode: "COMPLETION", flightGraduation: state };
  assert.equal(
    graduationProjection(p, rows, { role: "CENTRE_COMMAND" }).canPublish,
    true,
  );
  const before = structuredClone(source);
  source.originals[0].data.submissions.push({ id: "revised-evidence" });
  source.levels.find(
    (r) => r.userId === "two" && r.day === 4,
  ).data.replayPending = true;
  state.holds.three = { reason: "Evidence needs another check." };
  rows = graduationRows({ ...source, state });
  assert.deepEqual(
    rows.map((r) => r.status),
    ["READY", "INCOMPLETE", "HELD"],
  );
  assert.equal(
    graduationProjection(p, rows, { role: "CENTRE_COMMAND" }).canPublish,
    false,
  );
  assert.equal(
    source.originals[0].data.levelOne.automatic.stars,
    before.originals[0].data.levelOne.automatic.stars,
  );
  source.levels[0].data.override = { completed: false, stars: 0 };
  assert.equal(graduationRows({ ...source, state })[0].completedLevels, 4);
});

test(
  "15-player cohort: one MC review, CC publication and release, private results, arrival and jungle sprint",
  { skip: !process.env.TEST_MONGODB_URI, timeout: 180000 },
  async () => {
    const uri = new URL(process.env.TEST_MONGODB_URI);
    uri.pathname = `/graduation_${Date.now()}`;
    process.env.MONGODB_URI = uri.toString();
    try {
      const { cc, mc, gamers, cohortId } = await pilotFixture(3);
      const p = blankProgram();
      p.progressionMode = "COMPLETION";
      p.flightLaunch = { openedAt: "2026-11-01T00:00:00Z" };
      await models.WeekOneProgram.updateOne(
        { _id: cohortId },
        { $set: { data: p } },
      );
      const source = records(gamers);
      await models.DayOneRecord.insertMany(
        source.originals.map((r) => ({
          ...r,
          _id: `${cohortId}:${r.userId}`,
          cohortId,
        })),
      );
      await models.WeekOneLevel.insertMany(
        source.levels.map((r) => ({
          ...r,
          _id: `${cohortId}:${r.userId}:${r.day}`,
          cohortId,
        })),
      );
      await models.FlightOpening.insertMany(
        gamers.map((u) => ({
          _id: JSON.stringify([cohortId, u._id]),
          cohortId,
          userId: u._id,
          completedAt: new Date(),
        })),
      );
      const now = new Date("2026-11-07T07:00:00Z");
      const action = (u, a, b = {}) =>
        programAction(u, a, { reason, ...b }, now);
      const flow = async (u) => (await programSnapshot(u, now)).graduation;
      let f = await flow(mc);
      assert.equal(f.counts.total, 15);
      assert.equal(f.counts.ready, 15);
      assert.equal(f.canReview, true);
      assert.equal((await playerStage(gamers[0])).stage, "FLIGHT");
      await assert.rejects(
        action(cc, "flight-review-cohort", {
          digest: f.reviewDigest,
          reviewed: true,
        }),
        (e) => e.status === 403,
      );
      await assert.rejects(
        action(mc, "flight-publish-results", { digest: f.publishDigest }),
        (e) => e.status === 403,
      );
      await assert.rejects(
        action(mc, "flight-review-cohort", { digest: "old", reviewed: true }),
        (e) => e.status === 409,
      );
      await assert.rejects(
        action({ ...mc, _id: "other-college" }, "flight-review-cohort", {
          digest: f.reviewDigest,
          reviewed: true,
        }),
        (e) => e.status === 403,
      );
      await assert.rejects(
        action(mc, "flight-hold", { userId: "other-college", hold: true }),
        (e) => e.status === 404,
      );
      await action(mc, "flight-review-cohort", {
        digest: f.reviewDigest,
        reviewed: true,
      });
      f = await flow(cc);
      assert.equal(f.counts.reviewed, 15);
      assert.equal(f.canPublish, true);
      await action(cc, "flight-publish-results", { digest: f.publishDigest });
      f = await flow(cc);
      assert.equal(f.publication.teams.length, 3);
      assert.ok(f.publication.teams.every((t) => t.members.length === 5));
      assert.equal(f.canRelease, true);
      assert.equal(
        f.canPublish,
        false,
        "current published results need release rather than another publication",
      );
      assert.equal(
        (await playerStage(gamers[0])).stage,
        "FLIGHT",
        "publication alone cannot release a player",
      );
      const own = await flow(gamers[0]);
      assert.equal(own.own.status, "PUBLISHED");
      assert.equal(own.rows, undefined);
      // A changed effective result invalidates the review and publication atomically.
      await models.WeekOneLevel.updateOne(
        { userId: gamers[0]._id, day: 4 },
        { $set: { "data.override": { completed: true, stars: 3 } } },
      );
      assert.equal((await flow(cc)).canRelease, false);
      assert.equal(
        (await flow(gamers[0])).own.status,
        "PENDING",
        "players do not see an outdated publication as current",
      );
      await assert.rejects(
        action(cc, "flight-release-phase-two", {
          publicationId: f.publication.id,
        }),
        (e) => e.status === 409,
      );
      assert.equal(await models.Team.countDocuments({ _id: /^wild-/ }), 0);
      let review = await flow(mc);
      assert.equal(review.counts.ready, 1);
      await action(mc, "flight-review-cohort", {
        digest: review.reviewDigest,
        reviewed: true,
      });
      f = await flow(cc);
      await action(cc, "flight-publish-results", { digest: f.publishDigest });
      f = await flow(cc);
      const result = await action(cc, "flight-release-phase-two", {
        publicationId: f.publication.id,
      });
      assert.ok(result.releaseId);
      assert.equal(
        (
          await action(cc, "flight-release-phase-two", {
            publicationId: f.publication.id,
          })
        ).alreadyReleased,
        true,
      );
      const saved = (await models.WeekOneProgram.findById(cohortId).lean())
        .data;
      assert.equal(Boolean(saved.locked), false);
      assert.equal(
        saved.publications.length,
        0,
        "legacy scores and publications are untouched",
      );
      assert.equal(phaseTwoRoster(saved).teams.length, 3);
      assert.equal(await models.Team.countDocuments({ _id: /^wild-/ }), 3);
      assert.ok(gamers.every((u) => releasedToPhaseTwo(saved, u._id)));
      assert.equal((await playerStage(gamers[0])).stage, "CRASH");
      let player = await models.User.findById(gamers[0]._id).lean();
      assert.equal(player.teamRoleCode, undefined);
      await completeCrashArrival(player, {});
      player = await models.User.findById(player._id).lean();
      assert.ok(player.teamRoleCode);
      assert.equal((await playerStage(player)).stage, "EXPEDITION");
      assert.equal(
        (await playerStage(player)).characterSelectionRequired,
        true,
      );
      assert.equal((await flow(gamers[0])).own.status, "RELEASED");
      assert.equal(
        (
          await models.WeekOneLevel.findOne({
            userId: gamers[0]._id,
            day: 4,
          }).lean()
        ).data.override.stars,
        3,
      );
      assert.equal(
        await models.LevelOneReward.countDocuments(),
        0,
        "release never grants or changes game rewards",
      );
      const teams = phaseTwoRoster(saved).teams;
      await pilotAction(
        cc,
        "draft",
        { requestId: randomUUID(), reason, config: sprintConfig(teams, mc) },
        now,
      );
      await pilotAction(
        cc,
        "approve",
        { requestId: randomUUID(), reason },
        now,
      );
      await pilotAction(cc, "load", { requestId: randomUUID(), reason }, now);
      assert.equal(
        (await pilotSnapshot(cc, now)).tasks.length,
        60,
        "new approved roster supports jungle coding without legacy recovery forms",
      );
      // Later completions form a new batch without moving already released players.
      const late = gamers.slice(0, 3).map((u, i) => ({
        ...u,
        _id: `late-${i}`,
        name: `Late ${i}`,
        email: `late-${i}@test.invalid`,
        teamId: undefined,
      }));
      await models.User.insertMany(late);
      const extra = records(late);
      extra.levels.find(
        (r) => r.userId === late[0]._id && r.day === 5,
      ).data.automatic.completed = false;
      await models.DayOneRecord.insertMany(
        extra.originals.map((r) => ({
          ...r,
          _id: `${cohortId}:${r.userId}`,
          cohortId,
        })),
      );
      await models.WeekOneLevel.insertMany(
        extra.levels.map((r) => ({
          ...r,
          _id: `${cohortId}:${r.userId}:${r.day}`,
          cohortId,
        })),
      );
      await action(mc, "flight-hold", { userId: late[1]._id, hold: true });
      review = await flow(mc);
      assert.equal(review.counts.needsAttention, 2);
      assert.equal(review.counts.ready, 1);
      await action(mc, "flight-review-cohort", {
        digest: review.reviewDigest,
        reviewed: true,
      });
      f = await flow(cc);
      assert.equal(f.counts.reviewed, 1);
      assert.equal(f.canPublish, false);
      await assert.rejects(
        action(cc, "flight-publish-results", { digest: f.publishDigest }),
        (e) => e.status === 409,
      );
      assert.equal((await playerStage(late[0])).stage, "FLIGHT");
      await models.WeekOneLevel.updateOne(
        { userId: late[0]._id, day: 5 },
        { $set: { "data.automatic.completed": true } },
      );
      await action(mc, "flight-hold", { userId: late[1]._id, hold: false });
      review = await flow(mc);
      await action(mc, "flight-review-cohort", {
        digest: review.reviewDigest,
        reviewed: true,
      });
      f = await flow(cc);
      assert.equal(f.counts.reviewed, 3);
      await action(cc, "flight-publish-results", { digest: f.publishDigest });
      f = await flow(cc);
      await action(cc, "flight-release-phase-two", {
        publicationId: f.publication.id,
      });
      const later = (await models.WeekOneProgram.findById(cohortId).lean())
        .data;
      assert.deepEqual(
        later.flightGraduation.releases[0],
        saved.flightGraduation.releases[0],
      );
      assert.equal(phaseTwoRoster(later).teams.length, 4);
      assert.equal((await flow(cc)).counts.released, 18);
      await assert.rejects(
        action(mc, "flight-hold", { userId: gamers[0]._id, hold: true }),
        (e) => e.status === 409,
      );
      // Either staff role can review, publish and release a new batch in one request.
      const batch = gamers
        .slice(0, 5)
        .map((u, i) => ({
          ...u,
          _id: `batch-${i}`,
          email: `batch-${i}@test.invalid`,
          teamId: undefined,
        }));
      await models.User.insertMany(batch);
      const completed = records(batch);
      completed.levels.find(
        (r) => r.userId === batch[4]._id && r.day === 5,
      ).data.automatic.completed = false;
      await models.DayOneRecord.insertMany(
        completed.originals.map((r) => ({
          ...r,
          _id: `${cohortId}:${r.userId}`,
          cohortId,
        })),
      );
      await models.WeekOneLevel.insertMany(
        completed.levels.map((r) => ({
          ...r,
          _id: `${cohortId}:${r.userId}:${r.day}`,
          cohortId,
        })),
      );
      await action(mc, "flight-hold", { userId: batch[3]._id, hold: true });
      f = await flow(mc);
      assert.equal(f.eligibleCount, 3);
      assert.equal(f.canApprove, true);
      const requestId = randomUUID(),
        approval = { requestId, digest: f.approvalDigest };
      await assert.rejects(
        action(batch[0], "flight-approve-phase-two", approval),
        (e) => e.status === 403,
      );
      await assert.rejects(
        action(
          { ...mc, _id: "other-college" },
          "flight-approve-phase-two",
          approval,
        ),
        (e) => e.status === 403,
      );
      await assert.rejects(
        action(mc, "flight-approve-phase-two", {
          ...approval,
          digest: "stale",
        }),
        (e) => e.status === 409,
      );
      const approved = await action(mc, "flight-approve-phase-two", approval);
      assert.equal(approved.count, 3);
      assert.ok(approved.releaseId);
      const teamCount = await models.Team.countDocuments({ _id: /^wild-/ });
      assert.equal(
        (await action(mc, "flight-approve-phase-two", approval))
          .alreadyReleased,
        true,
      );
      assert.equal(
        await models.Team.countDocuments({ _id: /^wild-/ }),
        teamCount,
      );
      assert.equal((await flow(mc)).counts.needsAttention, 2);
      assert.equal((await playerStage(batch[3])).stage, "FLIGHT");
      assert.equal((await playerStage(batch[4])).stage, "FLIGHT");
      const firstCrews = phaseTwoRoster(
        (await models.WeekOneProgram.findById(cohortId).lean()).data,
      ).teams;
      await action(mc, "flight-hold", { userId: batch[3]._id, hold: false });
      f = await flow(cc);
      assert.equal(f.canApprove, false);
      await assert.rejects(
        action(cc, "flight-approve-phase-two", {
          requestId: randomUUID(),
          digest: f.approvalDigest,
        }),
        (e) => e.status === 409,
      );
      await models.WeekOneLevel.updateOne(
        { userId: batch[4]._id, day: 5 },
        { $set: { "data.automatic.completed": true } },
      );
      const last = {
        ...batch[0],
        _id: "batch-last",
        email: "batch-last@test.invalid",
      };
      await models.User.create(last);
      const lastRecords = records([last]);
      await models.DayOneRecord.create({
        ...lastRecords.originals[0],
        _id: `${cohortId}:${last._id}`,
        cohortId,
      });
      await models.WeekOneLevel.insertMany(
        lastRecords.levels.map((r) => ({
          ...r,
          _id: `${cohortId}:${r.userId}:${r.day}`,
          cohortId,
        })),
      );
      f = await flow(cc);
      assert.equal(f.eligibleCount, 3);
      assert.equal(f.canApprove, true);
      const beforeFailure = (
        await models.WeekOneProgram.findById(cohortId).lean()
      ).data.flightGraduation;
      await models.User.updateMany(
        { role: "MISSION_COMMANDER" },
        { $set: { active: false } },
      );
      const ccApproval = { requestId: randomUUID(), digest: f.approvalDigest };
      await assert.rejects(
        action(cc, "flight-approve-phase-two", ccApproval),
        (e) => e.status === 409,
      );
      const failed = (await models.WeekOneProgram.findById(cohortId).lean())
        .data.flightGraduation;
      assert.equal(
        failed.reviews.length,
        beforeFailure.reviews.length,
        "failed crew allocation rolls back the review too",
      );
      assert.equal(
        failed.publications.length,
        beforeFailure.publications.length,
      );
      assert.equal(
        await models.Team.countDocuments({ _id: /^wild-/ }),
        teamCount,
      );
      await models.User.updateMany(
        { role: "MISSION_COMMANDER" },
        { $set: { active: true } },
      );
      await models.User.updateOne(
        { _id: cc._id },
        { $set: { permissions: [] } },
      );
      await assert.rejects(
        action(cc, "flight-approve-phase-two", ccApproval),
        (e) => e.status === 403,
      );
      await models.User.updateOne(
        { _id: cc._id },
        { $unset: { permissions: 1 } },
      );
      const ccResult = await action(cc, "flight-approve-phase-two", ccApproval);
      assert.equal(ccResult.count, 3);
      f = await flow(cc);
      assert.equal(f.counts.released, 24);
      assert.equal(f.canApprove, false);
      const afterCC = (await models.WeekOneProgram.findById(cohortId).lean())
        .data;
      assert.deepEqual(
        phaseTwoRoster(afterCC).teams.slice(0, firstCrews.length),
        firstCrews,
      );
      assert.equal(
        afterCC.flightGraduation.reviews.at(-1).role,
        "CENTRE_COMMAND",
      );
      assert.equal(afterCC.flightGraduation.publications.at(-1).by, cc._id);
      assert.equal(afterCC.flightGraduation.releases.at(-1).by, cc._id);
      assert.equal((await flow(last)).own.status, "RELEASED");
    } finally {
      await mongoose.connection.dropDatabase();
      await mongoose.disconnect();
    }
  },
);
