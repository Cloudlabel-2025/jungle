import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { academyRetryCancellationPlan } from "../lib/academy-retry-cancellation.js";
import { preferredAcademyWork } from "../lib/academy-navigation.js";
import {
  teamFoundationVersion,
  foundationPrerequisite,
} from "../lib/academy-foundation.js";
import { models, connect } from "../lib/db.js";
import { academyAction, academySnapshot } from "../lib/academy.js";
import { pilotFixture } from "./academy-fixture.mjs";

const originalTasks = () =>
  Array.from({ length: 5 }, (_, i) => ({
    _id: `original-${i}`,
    enrollmentId: "crew",
    level: 1,
    userId: "player",
    originalUserId: "player",
    kind: "FOUNDATION",
    assignmentVersion: teamFoundationVersion,
    taskIndex: i,
    slot: 0,
    state: "ACCEPTED",
    core: true,
  }));
test("cancelling a partial retry resumes required Task 6 and cannot touch original results or an approved retry", () => {
  const originals = originalTasks(),
    inherited = {
      ...originals[0],
      _id: "inherited",
      originalUserId: "departed",
      slot: 2,
      taskIndex: 3,
      state: "WORKING",
      ownershipHistory: [{ at: "2026-12-08" }],
    };
  const copies = originals.map((w, i) => ({
    ...w,
    _id: `${w._id}:retry:1`,
    core: false,
    retryAttempt: 1,
    retryOf: w._id,
    state: i < 3 ? "ACCEPTED" : "WORKING",
    staffApprovalRequired: true,
  }));
  const works = [...copies, ...originals, inherited],
    before = JSON.stringify(works);
  const plan = academyRetryCancellationPlan(works, {
    userId: "player",
    level: 1,
    attempt: 1,
  });
  assert.equal(plan.rows.length, 5);
  assert.equal(plan.workId, "inherited");
  assert.equal(plan.resumeTaskNumber, 6);
  assert.equal(foundationPrerequisite(inherited, works), true);
  assert.equal(JSON.stringify(works), before);
  assert.equal(preferredAcademyWork(works, 1, "player")._id, "inherited");
  assert.throws(
    () =>
      academyRetryCancellationPlan(works, {
        userId: "player",
        level: 1,
        attempt: 1,
        paidAttempts: [1],
      }),
    /approved retry/,
  );
  assert.throws(
    () =>
      academyRetryCancellationPlan(works, {
        userId: "another-player",
        level: 1,
        attempt: 1,
      }),
    /already quit/,
  );
  assert.throws(
    () =>
      academyRetryCancellationPlan(
        copies.map((w) => ({
          ...w,
          state: "ACCEPTED",
          levelReview: { decision: "ACCEPT" },
        })),
        { userId: "player", level: 1, attempt: 1 },
      ),
    /approved retry/,
  );
  const finished = academyRetryCancellationPlan([...copies, ...originals], {
    userId: "player",
    level: 1,
    attempt: 1,
  });
  assert.equal(finished.resumeTaskNumber, null);
});

test(
  "late transferred task stays pending through cancellation, five accepted originals and their code remain protected",
  { skip: !process.env.TEST_MONGODB_URI, timeout: 120000 },
  async () => {
    const uri = new URL(process.env.TEST_MONGODB_URI);
    uri.pathname = `/retry_handoff_${Date.now()}`;
    process.env.MONGODB_URI = uri.toString();
    await connect();
    try {
      const { gamers, teams } = await pilotFixture(1),
        player = gamers[0],
        departed = gamers[1],
        teamId = teams[0].id,
        enrollmentId = `academy:${teamId}`;
      await academyAction(player, { teamId, action: "ENTER_LEVEL", level: 1 });
      await models.AcademyWork.updateMany(
        { enrollmentId, userId: player._id },
        {
          $set: {
            state: "ACCEPTED",
            levelReview: { decision: "ACCEPT", stars: 2 },
            evidence: {
              explanation:
                "The five original tasks were completed and reviewed before the retry.",
            },
          },
        },
      );
      await models.User.updateOne(
        { _id: player._id },
        { $set: { hp: 5, energy: 3, xp: 180, trophies: 36 } },
      );
      let snapshot = await academySnapshot(player, teamId);
      const started = await academyAction(player, {
        teamId,
        action: "RETRY_LEVEL",
        level: 1,
        version: snapshot.enrollmentVersion,
      });
      const retries = await models.AcademyWork.find({
        enrollmentId,
        userId: player._id,
        retryAttempt: started.attempt,
      }).lean();
      await models.AcademyWork.updateMany(
        { _id: { $in: retries.slice(0, 3).map((w) => w._id) } },
        { $set: { state: "ACCEPTED" } },
      );
      const transfer = await models.AcademyWork.findOne({
        enrollmentId,
        userId: departed._id,
        taskIndex: 3,
      }).lean();
      await models.AcademyWork.updateOne(
        { _id: transfer._id },
        {
          $set: { userId: player._id },
          $push: {
            ownershipHistory: {
              from: departed._id,
              to: player._id,
              at: new Date(),
            },
          },
        },
      );
      const originalState = await models.AcademyWork.find({
        enrollmentId,
        userId: player._id,
        retryAttempt: { $in: [null, 0] },
      })
        .sort({ _id: 1 })
        .lean();
      const balance = await models.User.findById(player._id)
        .select("hp energy xp trophies")
        .lean();
      const cancelled = await academyAction(player, {
        teamId,
        action: "CANCEL_RETRY",
        level: 1,
        attempt: started.attempt,
      });
      assert.equal(cancelled.workId, transfer._id);
      assert.equal(cancelled.resumeTaskNumber, 6);
      assert.equal(cancelled.discardedWorks.length, 5);
      assert.deepEqual(
        await models.AcademyWork.find({
          enrollmentId,
          userId: player._id,
          retryAttempt: { $in: [null, 0] },
        })
          .sort({ _id: 1 })
          .lean(),
        originalState,
      );
      assert.deepEqual(
        await models.User.findById(player._id)
          .select("hp energy xp trophies")
          .lean(),
        balance,
      );
      snapshot = await academySnapshot(player, teamId);
      const own = snapshot.works.filter((w) => w.userId === player._id);
      assert.equal(own.length, 6);
      assert.equal(own.filter((w) => w.state === "ACCEPTED").length, 5);
      const next = own.find((w) => w._id === cancelled.workId);
      assert.equal(next.taskNumber, 6);
      assert.equal(next.locked, false);
      assert.equal(next.canWork, true);
      assert.equal(
        preferredAcademyWork(snapshot.works, 1, player._id)._id,
        next._id,
      );
      await assert.rejects(
        academyAction(player, {
          teamId,
          action: "SAVE_REPAIR",
          workId: retries[0]._id,
          version: retries[0].version,
          files: {},
        }),
        /archived/,
      );
      await assert.rejects(
        academyAction(player, {
          teamId,
          action: "CANCEL_RETRY",
          level: 1,
          attempt: started.attempt,
        }),
        /already quit/,
      );
    } finally {
      await mongoose.connection.dropDatabase();
      await mongoose.disconnect();
      globalThis.__codewildMongo = null;
    }
  },
);
