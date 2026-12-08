import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { connect, models } from "../lib/db.js";
import { academyAction, academySnapshot } from "../lib/academy.js";
import { foundationReference } from "../lib/academy-foundation-project.js";
import { foundationProjectId } from "../lib/academy-team-foundation.js";
import { teamFoundationVersion } from "../lib/academy-foundation.js";
import { upgradeIndividualFoundations } from "../lib/academy-individual-upgrade.js";
import { pilotFixture } from "./academy-fixture.mjs";

test(
  "an explicit foundation restart archives accepted work and shared builds, starts everyone at task one, locks level two and preserves balances",
  {
    skip: !process.env.TEST_MONGODB_URI,
    timeout: 120000,
  },
  async () => {
    const uri = new URL(process.env.TEST_MONGODB_URI);
    uri.pathname = `foundation_restart_${Date.now()}`;
    process.env.MONGODB_URI = uri.toString();
    await connect();
    try {
      const { gamers, teams } = await pilotFixture(1),
        teamId = teams[0].id,
        enrollmentId = `academy:${teamId}`;
      const submit = async (work) =>
        academyAction(
          gamers.find((player) => player._id === work.userId),
          {
            teamId,
            action: "SUBMIT",
            workId: work._id,
            version: work.version,
            files: foundationReference(work).files,
            evidence: {
              explanation:
                "I traced the assigned contract and verified the repaired behaviour against its expected output.",
            },
          },
        );
      await academyAction(gamers[0], {
        teamId,
        action: "ENTER_LEVEL",
        level: 1,
      });
      for (const work of await models.AcademyWork.find({
        teamId,
        level: 1,
        userId: gamers[0]._id,
      })
        .sort({ taskIndex: 1 })
        .lean())
        await submit(work);
      // Model the remaining completed crew, including historical completions that
      // predate reward receipts, so the restart must prevent duplicate payouts.
      await models.AcademyWork.updateMany(
        { teamId, level: 1 },
        {
          $set: { state: "ACCEPTED", staffApprovalRequired: false, review: { decision: "ACCEPT", stars: 3 } },
        },
      );
      await academyAction(gamers[0], {
        teamId,
        action: "ENTER_LEVEL",
        level: 2,
      });
      for (const userId of [gamers[0]._id, gamers[1]._id])
        await submit(
          await models.AcademyWork.findOne({
            teamId,
            level: 2,
            taskIndex: 0,
            userId,
          }).lean(),
        );
      const usersBefore = await models.User.find({ teamId }).select("-effortLock")
        .sort({ _id: 1 })
        .lean();
      const phaseOneBefore = await models.WeekOneProgram.find({}).lean();
      const originals = await models.AcademyWork.find({ teamId }).lean();
      const studioBefore =
        await models.AcademyProject.findById(enrollmentId).lean();
      const db = mongoose.connection.db;
      const plan = await upgradeIndividualFoundations(db, {
        teamId,
        restartLevelOne: true,
      });
      assert.equal(plan.newTasks, 25);
      assert.equal(plan.retainedCompletedTasks, 0);
      assert.equal(plan.archivedCompletedTasks, 27);
      assert.equal(plan.archivedUnfinishedTasks, 23);
      const session = await mongoose.connection.startSession();
      let result;
      try {
        await assert.rejects(
          session.withTransaction(() =>
            upgradeIndividualFoundations(
              db,
              {
                teamId,
                restartLevelOne: true,
                apply: true,
                planToken: "stale",
              },
              session,
            ),
          ),
          /changed/,
        );
        await session.withTransaction(async () => {
          result = await upgradeIndividualFoundations(
            db,
            {
              teamId,
              restartLevelOne: true,
              apply: true,
              planToken: plan.planToken,
            },
            session,
          );
        });
        const active = await models.AcademyWork.find({
          teamId,
          archivedAt: { $exists: false },
        }).lean();
        assert.equal(active.length, 25);
        assert.equal(new Set(active.map((work) => work.assignmentId)).size, 25);
        assert.ok(
          active.every(
            (work) =>
              work.state === "WORKING" &&
              work.level === 1 &&
              work.assignmentVersion === teamFoundationVersion,
          ),
        );
        assert.ok(
          active.every(
            (work) => !originals.some((old) => old._id === work._id),
          ),
        );
        for (const old of originals) {
          const archived = await models.AcademyWork.findById(old._id).lean();
          assert.ok(archived.archivedAt);
          for (const field of ["state", "projectFiles", "evidence", "review"])
            assert.deepEqual(archived[field], old[field]);
        }
        for (const player of gamers) {
          const snapshot = await academySnapshot(player);
          assert.equal(snapshot.levels[0].complete, false);
          assert.equal(snapshot.levels[1].unlocked, false);
          assert.equal(
            snapshot.works.filter(
              (work) => work.userId === player._id && work.canWork,
            ).length,
            1,
          );
          assert.ok(
            snapshot.works.some(
              (work) =>
                work.userId === player._id &&
                work.taskIndex === 0 &&
                work.canWork,
            ),
          );
        }
        for (const level of [1, 2])
          assert.equal(
            await models.AcademyProject.findById(
              foundationProjectId(enrollmentId, level),
            ).lean(),
            null,
          );
        assert.deepEqual(
          await models.AcademyProject.findById(enrollmentId).lean(),
          studioBefore,
        );
        const archive = await db
          .collection("academycurriculumarchives")
          .findOne({ _id: result.archiveId });
        assert.equal(archive.sharedProjects.length, 2);
        assert.equal(archive.workIds.length, 50);
        assert.deepEqual(
          await models.User.find({ teamId }).select("-effortLock").sort({ _id: 1 }).lean(),
          usersBefore,
        );
        assert.deepEqual(
          await models.WeekOneProgram.find({}).lean(),
          phaseOneBefore,
        );
        for (const work of active
          .filter((work) => work.userId === gamers[0]._id)
          .sort((a, b) => a.taskIndex - b.taskIndex))
          await submit(work);
        assert.deepEqual(
          await models.User.find({ teamId }).select("-effortLock").sort({ _id: 1 }).lean(),
          usersBefore,
          "Re-completing the base level cannot duplicate an earlier reward",
        );
        await assert.rejects(
          session.withTransaction(() =>
            upgradeIndividualFoundations(
              db,
              {
                teamId,
                restartLevelOne: true,
                apply: true,
                planToken: plan.planToken,
              },
              session,
            ),
          ),
          /changed/,
        );
      } finally {
        await session.endSession();
      }
    } finally {
      await mongoose.disconnect();
    }
  },
);
