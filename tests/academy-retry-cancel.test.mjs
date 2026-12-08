import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { models, connect } from "../lib/db.js";
import { pilotFixture } from "./academy-fixture.mjs";
import { academyAction, academySnapshot } from "../lib/academy.js";
import { foundationFiles } from "../lib/academy-foundation-project.js";
import { approveFixtureLevel } from "./academy-review-fixture.mjs";

test(
  "retry charges once, quits without refunds, rejects stale saves and preserves accepted results",
  { skip: !process.env.TEST_MONGODB_URI, timeout: 120000 },
  async () => {
    const uri = new URL(process.env.TEST_MONGODB_URI);
    uri.pathname = `/retry_cancel_${Date.now()}`;
    process.env.MONGODB_URI = uri.toString();
    await connect();
    try {
      const { gamers, cc, teams } = await pilotFixture(1),
        player = gamers[0],
        teamId = teams[0].id;
      const act = (who, body) => academyAction(who, { teamId, ...body });
      await act(player, { action: "ENTER_LEVEL", level: 1 });
      await models.AcademyWork.updateMany(
        { teamId, level: 1 },
        {
          $set: {
            state: "ACCEPTED",
            levelReview: {
              decision: "ACCEPT",
              stars: 2,
              by: cc._id,
              reason: "Previously approved result.",
            },
          },
        },
      );
      await models.User.updateOne(
        { _id: player._id },
        { $set: { xp: 80, trophies: 12, hp: 5, energy: 1 } },
      );
      const original = JSON.stringify(
        await models.AcademyWork.find({ teamId, core: true })
          .sort({ _id: 1 })
          .lean(),
      );
      let snap = await academySnapshot(player, teamId);
      const request = {
        action: "RETRY_LEVEL",
        level: 1,
        version: snap.enrollmentVersion,
      };
      const concurrent = await Promise.allSettled([
        act(player, request),
        act(player, request),
      ]);
      assert.equal(
        concurrent.filter((r) => r.status === "fulfilled").length,
        1,
      );
      const started = concurrent.find((r) => r.status === "fulfilled").value;
      assert.equal(started.energySpent, 1);
      assert.deepEqual(started.balance, { hp: 4, energy: 3 });
      assert.equal(started.lifeChange, -1);
      assert.equal(
        await models.Energy.countDocuments({ userId: player._id }),
        1,
      );
      const first = await models.AcademyWork.findById(started.workId).lean();
      const save = {
        action: "SAVE_REPAIR",
        workId: first._id,
        version: first.version,
        files: foundationFiles(first),
      };
      await assert.rejects(
        act(gamers[1], {
          action: "CANCEL_RETRY",
          level: 1,
          attempt: 1,
          userId: player._id,
        }),
        (e) => e.status === 403,
      );
      await assert.rejects(
        act(cc, { action: "CANCEL_RETRY", level: 1, attempt: 1 }),
        (e) => e.status === 403,
      );
      // Quit remains available after clock-out, including a save racing the quit.
      await models.Attendance.updateOne(
        { userId: player._id },
        { $set: { sessionState: "OUT" } },
      );
      const outcomes = await Promise.allSettled([
        act(player, save),
        act(player, { action: "CANCEL_RETRY", level: 1, attempt: 1 }),
      ]);
      assert.equal(outcomes[1].status, "fulfilled");
      const stopped = outcomes[1].value;
      assert.equal(stopped.discardedWorks.length, 5);
      assert.equal(
        await models.AcademyWork.countDocuments({
          teamId,
          userId: player._id,
          retryAttempt: 1,
          retryCancelledAt: { $exists: true },
        }),
        5,
      );
      assert.equal(
        JSON.stringify(
          await models.AcademyWork.find({ teamId, core: true })
            .sort({ _id: 1 })
            .lean(),
        ),
        original,
      );
      await models.Attendance.updateOne(
        { userId: player._id },
        { $set: { sessionState: "ACTIVE" } },
      );
      for (const action of ["SAVE_REPAIR", "SUBMIT", "RESTORE_DEFAULTS"])
        await assert.rejects(act(player, { ...save, action }), /archived/);
      const balance = await models.User.findById(player._id).lean();
      assert.equal(balance.hp, 4);
      assert.equal(balance.energy, 3);
      assert.equal(balance.xp, 80);
      assert.equal(balance.trophies, 12);
      assert.equal(
        await models.Energy.countDocuments({ userId: player._id }),
        1,
      );
      snap = await academySnapshot(player, teamId);
      assert.equal(
        snap.works.some((w) => w.retryAttempt === 1),
        false,
      );
      assert.equal(snap.levels[1].unlocked, true);
      assert.deepEqual(
        snap.rewards.find((r) => r.userId === player._id).cancelledAttempts,
        [1],
      );
      await models.Attendance.updateOne(
        { userId: player._id },
        { $set: { sessionState: "ACTIVE" } },
      );
      const next = await act(player, {
        action: "RETRY_LEVEL",
        level: 1,
        version: snap.enrollmentVersion,
      });
      assert.equal(next.attempt, 2);
      assert.equal(next.balance.energy, 2);
      await assert.rejects(
        act(player, { action: "CANCEL_RETRY", level: 1, attempt: 1 }),
        /already quit/,
      );
      assert.equal(
        await models.AcademyWork.countDocuments({
          teamId,
          userId: player._id,
          retryAttempt: 2,
          archivedAt: { $exists: false },
        }),
        5,
      );
      // Submitted-but-ungraded retries block another charge and may still be quit.
      await models.AcademyWork.updateMany(
        { teamId, userId: player._id, retryAttempt: 2 },
        {
          $set: {
            state: "ACCEPTED",
            evidence: {
              explanation:
                "I traced the request, repaired the task and verified the final response contract.",
            },
          },
        },
      );
      snap = await academySnapshot(player, teamId);
      await assert.rejects(
        act(player, {
          action: "RETRY_LEVEL",
          level: 1,
          version: snap.enrollmentVersion,
        }),
        /existing retry/,
      );
      await act(player, { action: "CANCEL_RETRY", level: 1, attempt: 2 });
      snap = await academySnapshot(player, teamId);
      const third = await act(player, {
        action: "RETRY_LEVEL",
        level: 1,
        version: snap.enrollmentVersion,
      });
      assert.equal(third.attempt, 3);
      assert.equal(third.balance.energy, 1);
      await models.AcademyWork.updateMany(
        { teamId, userId: player._id, retryAttempt: 3 },
        {
          $set: {
            state: "ACCEPTED",
            evidence: {
              explanation:
                "I traced the request, repaired the task and verified the final response contract.",
            },
          },
        },
      );
      await approveFixtureLevel(cc, teamId, 1, 3, 3, player._id);
      await assert.rejects(
        act(player, { action: "CANCEL_RETRY", level: 1, attempt: 3 }),
        /approved retry/,
      );
      assert.equal(
        await models.Energy.countDocuments({ userId: player._id }),
        3,
      );
      const before = await models.User.findById(player._id).lean();
      await models.User.updateOne({ _id: player._id }, { $set: { energy: 0 } });
      snap = await academySnapshot(player, teamId);
      await assert.rejects(
        act(player, {
          action: "RETRY_LEVEL",
          level: 1,
          version: snap.enrollmentVersion,
        }),
        /needs 1 energy/,
      );
      assert.equal((await models.User.findById(player._id)).xp, before.xp);
    } finally {
      await mongoose.connection.dropDatabase();
      await mongoose.disconnect();
      globalThis.__codewildMongo = null;
    }
  },
);
