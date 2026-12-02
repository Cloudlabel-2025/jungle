import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { connect, models } from "../lib/db.js";
import { pilotFixture } from "./academy-fixture.mjs";
import { pinLegacyAcademy } from "./academy-legacy-fixture.mjs";
import {
  academyAction,
  academySnapshot,
  academyFoundationProject,
} from "../lib/academy.js";
import { individualTask } from "../lib/academy-individual-project.js";
import { upgradeIndividualFoundations } from "../lib/academy-individual-upgrade.js";
import { foundationReference } from "../lib/academy-foundation-project.js";
import { referencePuzzle } from "../lib/academy-puzzles.js";
import { teamFoundationVersion as learningVersion } from "../lib/academy-foundation.js";

test(
  "private assignments, saves and reviewed upgrade preserve completed work and balances",
  { skip: !process.env.TEST_MONGODB_URI, timeout: 120000 },
  async () => {
    const uri = new URL(process.env.TEST_MONGODB_URI);
    uri.pathname = `individual_${Date.now()}`;
    process.env.MONGODB_URI = uri.toString();
    await connect();
    try {
      const { gamers, teams } = await pilotFixture(2),
        teamId = teams[0].id;
      await academyAction(gamers[0], {
        teamId,
        action: "ENTER_LEVEL",
        level: 1,
      });
      const works = await models.AcademyWork.find({ teamId }).lean();
      assert.equal(works.length, 25);
      assert.equal(new Set(works.map((w) => w.assignmentId)).size, 25);
      assert.ok(works.every((w) => w.assignmentVersion === learningVersion));
      const initialBuild = await academyFoundationProject(gamers[0], teamId, 1);
      assert.equal(initialBuild.version, 0);
      assert.deepEqual(initialBuild.contributions, {});
      await assert.rejects(
        academyFoundationProject(gamers[5], teamId, 1),
        (error) => error.status === 403,
      );
      const first = works.find(
          (w) => w.userId === gamers[0]._id && w.taskIndex === 0,
        ),
        other = works.find(
          (w) => w.userId === gamers[1]._id && w.taskIndex === 0,
        );
      const act = (player, action, work, extra = {}) =>
        academyAction(player, {
          teamId,
          action,
          workId: work._id,
          version: work.version,
          ...extra,
        });
      await assert.rejects(
        act(gamers[1], "SAVE_REPAIR", first, {
          files: foundationReference(first).files,
        }),
        (error) => error.status === 403,
      );
      const saved = await act(gamers[0], "SAVE_REPAIR", first, {
        files: foundationReference(first).files,
      });
      assert.deepEqual(
        await models.AcademyWork.findById(other._id).lean(),
        other,
      );
      assert.deepEqual(
        await academyFoundationProject(gamers[1], teamId, 1),
        initialBuild,
        "Saving a private checkpoint must not publish it",
      );
      await assert.rejects(
        act(gamers[0], "RESTORE_DEFAULTS", saved.work),
        (error) => error.status === 409,
      );
      const [accepted] = await Promise.all([
        act(gamers[0], "SUBMIT", saved.work, {
          files: foundationReference(first).files,
          evidence: {
            explanation:
              "I investigated the assigned behaviour and verified its boundary contract.",
          },
        }),
        act(gamers[1], "SUBMIT", other, {
          files: foundationReference(other).files,
          evidence: {
            explanation:
              "I repaired my own contract and verified the expected behaviour.",
          },
        }),
      ]);
      assert.equal(accepted.work.state, "ACCEPTED");
      const build = await academyFoundationProject(gamers[0], teamId, 1);
      assert.equal(
        build.version,
        2,
        "Concurrent contributions survive transaction retries",
      );
      assert.equal(Object.keys(build.contributions).length, 2);
      for (const row of [first, other])
        assert.equal(
          build.files[individualTask(row).file],
          foundationReference(row).files[individualTask(row).file],
        );
      const unchanged = await academyFoundationProject(gamers[0], teamId, 1, 2);
      assert.equal(unchanged.unchanged, true);
      assert.equal(unchanged.files, undefined);
      assert.equal(
        (await models.AcademyProject.findById(`academy:${teamId}`).lean())
          .version,
        0,
        "The later project studio is not overwritten",
      );
      await assert.rejects(
        act(gamers[0], "RESTORE_DEFAULTS", accepted.work),
        (error) => error.status === 409,
      );
      const legacyTeam = teams[1].id,
        player = gamers[5];
      await pinLegacyAcademy(legacyTeam);
      await academyAction(player, {
        teamId: legacyTeam,
        action: "ENTER_LEVEL",
        level: 1,
      });
      const old = await models.AcademyWork.findOne({
        teamId: legacyTeam,
        userId: player._id,
      }).lean();
      await academyAction(player, {
        teamId: legacyTeam,
        action: "SUBMIT",
        workId: old._id,
        version: old.version,
        source: referencePuzzle(1, old.slot).lines.join("\n"),
        evidence: {
          explanation:
            "This accepted work must stay completed during a reviewed upgrade.",
        },
      });
      const done = await models.AcademyWork.findById(old._id).lean(),
        users = await models.User.find({ teamId: legacyTeam })
          .sort({ _id: 1 })
          .lean();
      const db = mongoose.connection.db,
        preview = await upgradeIndividualFoundations(db, {
          teamId: legacyTeam,
        });
      assert.equal(preview.retainedCompletedTasks, 1);
      assert.equal(preview.newTasks, 24);
      const session = await mongoose.connection.startSession();
      try {
        await assert.rejects(
          session.withTransaction(() =>
            upgradeIndividualFoundations(
              db,
              { teamId: legacyTeam, apply: true, planToken: "stale" },
              session,
            ),
          ),
          /changed/,
        );
        await session.withTransaction(() =>
          upgradeIndividualFoundations(
            db,
            { teamId: legacyTeam, apply: true, planToken: preview.planToken },
            session,
          ),
        );
      } finally {
        await session.endSession();
      }
      const retained = await models.AcademyWork.findById(old._id).lean();
      for (const field of [
        "state",
        "repairSource",
        "evidence",
        "review",
        "version",
      ])
        assert.deepEqual(retained[field], done[field]);
      assert.deepEqual(
        await models.User.find({ teamId: legacyTeam }).sort({ _id: 1 }).lean(),
        users,
      );
      assert.equal(
        await models.AcademyWork.countDocuments({
          teamId: legacyTeam,
          archivedAt: { $exists: true },
        }),
        4,
      );
      const snapshot = await academySnapshot(player);
      assert.equal(snapshot.curriculumVersion, learningVersion);
      assert.ok(
        snapshot.works.some(
          (w) => w.taskIndex === 1 && w.userId === player._id && w.canWork,
        ),
        "Accepted legacy work unlocks the next task without redo",
      );
      assert.equal(
        (await upgradeIndividualFoundations(db, { teamId: legacyTeam }))
          .alreadyUpgraded,
        true,
      );
    } finally {
      await mongoose.disconnect();
    }
  },
);
