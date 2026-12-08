import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { models, connect } from "../lib/db.js";
import { pilotFixture } from "./academy-fixture.mjs";
import { academyAction, academySnapshot } from "../lib/academy.js";
import { academyReward } from "../lib/academy-rewards.js";
import { experienceLevel } from "../lib/rewards.js";
import { scopedAcademyMap } from "../lib/academy-map-store.js";
import { foundationReference } from "../lib/academy-foundation-project.js";
import { academyLevelResult } from "../lib/academy-results.js";
import { academyReviewFeedback } from "../lib/academy-review-feedback.js";
const explanation =
  "I traced the input, repaired the behaviour and verified the result against the task requirements.";

test("review feedback is optional and accepts short notes while rejecting malformed input", () => {
  for (const input of [undefined, "", "   "])
    assert.equal(academyReviewFeedback(input), "");
  assert.equal(academyReviewFeedback(" Good "), "Good");
  for (const input of [null, {}, 3, "x".repeat(4001)])
    assert.throws(
      () => academyReviewFeedback(input),
      (error) => error.status === 400,
    );
});

test("overall approval includes active catch-up assignments but ignores voluntary retries", () => {
  const core = Array.from({ length: 5 }, (_, i) => ({
    _id: String(i),
    core: true,
    level: 1,
    state: "ACCEPTED",
    staffApprovalRequired: true,
    levelReview: { decision: "ACCEPT", stars: 2 },
  }));
  const extra = {
    _id: "catchup",
    level: 1,
    state: "WORKING",
    staffApprovalRequired: true,
  };
  assert.equal(academyLevelResult([...core, extra], 1).complete, false);
  assert.equal(
    academyLevelResult([...core, { ...extra, retryAttempt: 1 }], 1).complete,
    true,
  );
  assert.equal(
    academyLevelResult(
      [
        ...core,
        {
          ...extra,
          state: "ACCEPTED",
          levelReview: { decision: "ACCEPT", stars: 1 },
        },
      ],
      1,
    ).complete,
    true,
  );
});

test(
  "staff review gates the team, awards individual stars and rank XP once, and permits corrections",
  { skip: !process.env.TEST_MONGODB_URI, timeout: 120000 },
  async () => {
    const uri = new URL(process.env.TEST_MONGODB_URI);
    uri.pathname = `/staff_level_${Date.now()}`;
    process.env.MONGODB_URI = uri.toString();
    await connect();
    try {
      const { gamers, cc, mc, otherMC, teams } = await pilotFixture(1),
        teamId = teams[0].id;
      const players = gamers.slice(0, 3);
      await models.User.updateMany(
        { _id: { $in: gamers.slice(3).map((p) => p._id) } },
        { $set: { active: false }, $unset: { teamId: 1 } },
      );
      await models.User.updateMany(
        { _id: { $in: players.map((p) => p._id) } },
        { $set: { xp: 80, trophies: 0 } },
      );
      await academyAction(players[0], {
        teamId,
        action: "ENTER_LEVEL",
        level: 1,
      });
      await models.AcademyWork.updateMany(
        { teamId, level: 1 },
        {
          $set: {
            state: "ACCEPTED",
            review: {
              decision: "ACCEPT",
              stars: 3,
              by: "AUTOMATIC_CODE_CHECKS",
            },
            evidence: { explanation },
            result: {
              passed: true,
              checks: [{ label: "Behaviour", passed: true }],
            },
          },
        },
      );
      const request = async (player, stars = 2, extra = {}) => {
        const snap = await academySnapshot(cc, teamId);
        return {
          teamId,
          action: "REVIEW_LEVEL",
          level: 1,
          userId: player._id,
          version: snap.enrollmentVersion,
          decision: "ACCEPT",
          stars,
          reason:
            "I verified the saved code and the player's learning explanation.",
          checks: snap.works
            .filter(
              (w) =>
                w.level === 1 && w.userId === player._id && !w.retryAttempt,
            )
            .map((w) => w._id),
          workVersions: Object.fromEntries(
            snap.works
              .filter(
                (w) =>
                  w.level === 1 && w.userId === player._id && !w.retryAttempt,
              )
              .map((w) => [w._id, w.version || 0]),
          ),
          ...extra,
        };
      };
      let snap = await academySnapshot(players[0], teamId);
      assert.equal(snap.levels[0].approvalPending, true);
      assert.equal(snap.levels[1].unlocked, false);
      assert.equal(
        (await scopedAcademyMap(players[0], teamId)).levels[1].canOpen,
        false,
      );
      assert.equal((await models.User.findById(players[0]._id)).xp, 80);
      await assert.rejects(
        academyAction(players[0], await request(players[0])),
        (e) => e.status === 403,
      );
      await assert.rejects(
        academyAction(otherMC, await request(players[0])),
        (e) => e.status === 403,
      );
      await assert.rejects(
        academyAction(cc, await request(players[0], 2, { checks: [] })),
        /Verify every task/,
      );
      await assert.rejects(
        academyAction(cc, await request(players[0], 0)),
        /Choose 1, 2 or 3/,
      );
      // Return a completed task for correction. The player can save and resubmit it.
      const correction = snap.works.find(
        (w) => w.userId === players[0]._id && w.taskIndex === 0,
      );
      await academyAction(
        mc,
        await request(players[0], 2, {
          decision: "RETURN",
          reason: undefined,
          workIds: [correction._id],
        }),
      );
      let stored = await models.AcademyWork.findById(correction._id).lean();
      assert.equal(stored.state, "WORKING");
      assert.equal(stored.review.decision, "RETURN");
      assert.equal(stored.updatedAt.getTime(), stored.review.at.getTime());
      assert.equal(stored.review.reason, "");
      await assert.rejects(
        academyAction(cc, await request(players[0])),
        /All assigned tasks/,
      );
      const submitted = await academyAction(players[0], {
        teamId,
        action: "SUBMIT",
        workId: stored._id,
        version: stored.version,
        files: foundationReference(stored).files,
        evidence: { explanation },
      });
      assert.equal(submitted.work.state, "ACCEPTED");
      assert.equal(submitted.reward, null);
      assert.equal(submitted.work.stars, null);
      await models.AcademyWork.updateOne(
        { _id: stored._id },
        {
          $set: {
            "evidence.explanation":
              "A newer draft explanation that was not submitted.",
          },
        },
      );
      const staffNote = (await academySnapshot(cc, teamId)).works.find(
        (w) => w._id === stored._id,
      );
      assert.equal(staffNote.submittedUnderstanding.explanation, explanation);
      assert.equal(
        staffNote.evidence.explanation,
        "A newer draft explanation that was not submitted.",
      );
      const playerNote = (await academySnapshot(players[0], teamId)).works.find(
        (w) => w._id === stored._id,
      );
      assert.equal(
        playerNote.submittedUnderstanding,
        undefined,
        "submission review metadata stays in the staff view",
      );
      await models.AcademyWork.updateOne(
        { _id: stored._id },
        { $set: { "evidence.explanation": explanation } },
      );
      await assert.rejects(
        academyAction(players[0], {
          teamId,
          action: "RETRY_LEVEL",
          level: 1,
          version: (await academySnapshot(players[0], teamId))
            .enrollmentVersion,
        }),
        /CC\/MC approval/,
      );
      // Changing this player's work invalidates the review; unrelated crew saves do not.
      const stale = await request(players[0]);
      await models.AcademyWork.updateOne(
        { _id: correction._id },
        { $inc: { version: 1 } },
      );
      await assert.rejects(academyAction(cc, stale), /level changed/);
      for (let i = 0; i < players.length; i++) {
        const player = players[i],
          stars = i + 1;
        const body = await request(player, stars, {
          reason: [undefined, "", "Good"][i],
        });
        let result;
        if (i === 0) {
          await models.AcademyEnrollment.updateOne(
            { _id: `academy:${teamId}` },
            { $inc: { version: 1 } },
          );
          const outcomes = await Promise.allSettled([
            academyAction(cc, body),
            academyAction(mc, body),
          ]);
          assert.equal(
            outcomes.filter((r) => r.status === "fulfilled").length,
            1,
          );
          result = outcomes.find((r) => r.status === "fulfilled").value;
        } else result = await academyAction(i === 1 ? mc : cc, body);
        assert.deepEqual(result.reward, academyReward(stars, 1));
        assert.equal(result.review.reason, ["", "", "Good"][i]);
        const account = await models.User.findById(player._id).lean();
        assert.equal(account.xp, 80 + result.reward.xp);
        assert.equal(account.trophies, result.reward.trophies);
        assert.ok(experienceLevel(account.xp) > experienceLevel(80));
        if (i < 2)
          await assert.rejects(
            academyAction(player, { teamId, action: "ENTER_LEVEL", level: 2 }),
            /CC\/MC approval/,
          );
      }
      const paid = await models.User.findById(players[0]._id).lean();
      await assert.rejects(
        academyAction(cc, await request(players[0], 3)),
        /already approved/,
      );
      assert.equal((await models.User.findById(players[0]._id)).xp, paid.xp);
      assert.equal(
        await models.AcademyEvent.countDocuments({ kind: "LEVEL_REWARD" }),
        3,
      );
      snap = await academySnapshot(players[0], teamId);
      assert.equal(snap.levels[1].unlocked, true);
      assert.equal(snap.rewardReceipts.length, 1);
      assert.equal(snap.rewardReceipts[0].details.xp, academyReward(1, 1).xp);
      assert.ok(
        snap.rewardReceipts.every(
          (row) => row.details.userId === players[0]._id,
        ),
      );
      await academyAction(players[0], {
        teamId,
        action: "ENTER_LEVEL",
        level: 2,
      });
      assert.equal(
        await models.AcademyWork.countDocuments({
          teamId,
          level: 2,
          staffApprovalRequired: true,
        }),
        25,
      );
      // A retry keeps original clearance, but cannot earn new rewards until staff grades it.
      snap = await academySnapshot(players[0], teamId);
      await academyAction(players[0], {
        teamId,
        action: "RETRY_LEVEL",
        level: 1,
        version: snap.enrollmentVersion,
      });
      const retries = await models.AcademyWork.find({
        teamId,
        userId: players[0]._id,
        retryAttempt: 1,
      }).lean();
      assert.ok(
        retries.every((w) => w.staffApprovalRequired && !w.levelReview),
      );
    } finally {
      await mongoose.connection.dropDatabase();
      await mongoose.disconnect();
      globalThis.__codewildMongo = null;
    }
  },
);

test(
  "rollout preserves cleared historical levels and marks unfinished levels for staff review",
  { skip: !process.env.TEST_MONGODB_URI, timeout: 120000 },
  async () => {
    const uri = new URL(process.env.TEST_MONGODB_URI);
    uri.pathname = `/review_rollout_${Date.now()}`;
    process.env.MONGODB_URI = uri.toString();
    await connect();
    try {
      const { gamers, teams } = await pilotFixture(1),
        teamId = teams[0].id;
      await academyAction(gamers[0], {
        teamId,
        action: "ENTER_LEVEL",
        level: 1,
      });
      await models.AcademyEnrollment.updateOne(
        { _id: `academy:${teamId}` },
        { $unset: { staffReviewPolicy: 1, staffReviewExemptLevels: 1 } },
      );
      await models.AcademyWork.updateMany(
        { teamId },
        {
          $set: { state: "ACCEPTED", review: { stars: 3 } },
          $unset: { staffApprovalRequired: 1 },
        },
      );
      const before = (await models.User.findById(gamers[0]._id)).xp;
      const snap = await academySnapshot(gamers[0], teamId);
      assert.equal(snap.levels[0].complete, true);
      assert.equal(snap.levels[1].unlocked, true);
      await academyAction(gamers[0], {
        teamId,
        action: "ENTER_LEVEL",
        level: 2,
      });
      assert.equal(
        await models.AcademyWork.countDocuments({
          teamId,
          level: 2,
          staffApprovalRequired: true,
        }),
        25,
      );
      assert.equal((await models.User.findById(gamers[0]._id)).xp, before);
    } finally {
      await mongoose.connection.dropDatabase();
      await mongoose.disconnect();
      globalThis.__codewildMongo = null;
    }
  },
);
