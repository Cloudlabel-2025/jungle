import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { connect, models } from "../lib/db.js";
import { pilotFixture } from "./academy-fixture.mjs";
import { pinLegacyAcademy } from "./academy-legacy-fixture.mjs";
import {
  academyAction,
  academySnapshot,
  academySubmission,
} from "../lib/academy.js";
import { upgradeAcademyFoundations } from "../lib/academy-upgrade.js";
import { foundationReference } from "../lib/academy-foundation-project.js";
import { referencePuzzle } from "../lib/academy-puzzles.js";
import { buildAcademyMap } from "../lib/academy-map.js";
test(
  "a reviewed curriculum upgrade atomically archives old work, keeps source and balances, activates individual tasks and never double-credits",
  { skip: !process.env.TEST_MONGODB_URI, timeout: 120000 },
  async () => {
    const uri = new URL(process.env.TEST_MONGODB_URI);
    uri.pathname = `upgrade_${Date.now()}`;
    process.env.MONGODB_URI = uri.toString();
    await connect();
    try {
      const { gamers, teams } = await pilotFixture(1),
        teamId = teams[0].id,
        player = gamers[0];
      await pinLegacyAcademy(teamId);
      await academyAction(player, { action: "ENTER_LEVEL", level: 1, teamId });
      let work = await models.AcademyWork.findOne({
        userId: player._id,
      }).lean();
      const source = referencePuzzle(1, work.slot).lines.join("\n");
      await academyAction(player, {
        action: "SUBMIT",
        teamId,
        workId: work._id,
        version: work.version,
        source,
        evidence: {
          explanation:
            "I restored and verified the original camp before this reviewed curriculum upgrade.",
        },
      });
      const oldWorks = await models.AcademyWork.find({ teamId }).lean(),
        beforeUsers = await models.User.find({ teamId }).select("-effortLock")
          .sort({ _id: 1 })
          .lean(),
        project = await models.AcademyProject.findOne().lean();
      const db = mongoose.connection.db,
        preview = await upgradeAcademyFoundations(db, { teamId });
      assert.equal(preview.archivedTasks, 5);
      assert.equal(preview.newLevelOneTasks, 25);
      assert.equal(
        await db.collection("academycurriculumarchives").countDocuments(),
        0,
      );
      const session = await mongoose.connection.startSession();
      try {
        await assert.rejects(
          session.withTransaction(() =>
            upgradeAcademyFoundations(
              db,
              {
                teamId,
                apply: true,
                planToken: "stale-plan",
                actorId: "test-operator",
              },
              session,
            ),
          ),
          /changed/,
        );
        assert.equal(
          await db.collection("academycurriculumarchives").countDocuments(),
          0,
          "Rejected previews must not archive any work",
        );
        await session.withTransaction(() =>
          upgradeAcademyFoundations(
            db,
            {
              teamId,
              apply: true,
              planToken: preview.planToken,
              actorId: "test-operator",
            },
            session,
          ),
        );
      } finally {
        await session.endSession();
      }
      let snapshot = await academySnapshot(player);
      assert.equal(snapshot.works.length, 25);
      assert.equal(snapshot.archivedWorks.length, 1);
      assert.equal(
        snapshot.works.filter((w) => w.userId === player._id).length,
        5,
      );
      assert.equal(snapshot.levels[0].complete, false);
      assert.equal(snapshot.levels[1].unlocked, false);
      for (const old of oldWorks) {
        const saved = await models.AcademyWork.findById(old._id).lean();
        assert.ok(saved.archivedAt);
        for (const key of [
          "answers",
          "repairSource",
          "evidence",
          "state",
          "review",
          "seed",
          "gaps",
        ])
          assert.deepEqual(saved[key], old[key], key);
      }
      assert.deepEqual(
        await models.User.find({ teamId }).select("-effortLock").sort({ _id: 1 }).lean(),
        beforeUsers,
      );
      assert.deepEqual(await models.AcademyProject.findOne().lean(), project);
      assert.equal(
        (await academySubmission(player, teamId, work._id)).source,
        source,
      );
      await assert.rejects(
        academyAction(player, {
          action: "SAVE_REPAIR",
          teamId,
          workId: work._id,
          version: work.version + 1,
          source,
        }),
        (e) => e.status === 409 && /archived/.test(e.message),
      );
      assert.equal(
        (await upgradeAcademyFoundations(db, { teamId, apply: true }))
          .alreadyUpgraded,
        true,
      );
      const own = await models.AcademyWork.find({
        teamId,
        userId: player._id,
        archivedAt: { $exists: false },
      })
        .sort({ taskIndex: 1 })
        .lean();
      for (const next of own) {
        const result = await academyAction(player, {
          action: "SUBMIT",
          teamId,
          workId: next._id,
          version: next.version,
          files: foundationReference(next).files,
          evidence: {
            explanation:
              "I independently traced and repaired this new full-stack investigation after retaining my earlier work.",
          },
        });
        assert.equal(result.reward, null);
      }
      assert.deepEqual(
        await models.User.find({ teamId }).select("-effortLock").sort({ _id: 1 }).lean(),
        beforeUsers,
        "An already credited level must not pay again after an upgrade",
      );
      const all = await models.AcademyWork.find({ teamId }).lean(),
        enrollment = await models.AcademyEnrollment.findOne().lean();
      assert.equal(
        buildAcademyMap(player, enrollment, all)[0].acceptedTasks,
        5,
        "Archived accepted results do not affect the new map's counts",
      );
    } finally {
      await mongoose.disconnect();
    }
  },
);
