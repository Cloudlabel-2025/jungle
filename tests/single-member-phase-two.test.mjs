import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { randomUUID } from "node:crypto";
import { connect, models } from "../lib/db.js";
import {
  sprintRoleAssignments,
  sprintTaskOwners,
} from "../lib/role-rotation.js";
import { teamMembershipChange } from "../lib/team-membership.js";
import { pilotFixture, sprintConfig } from "./academy-fixture.mjs";
import { pilotAction, pilotSnapshot } from "../lib/pilot-engine.js";
import { fullStackTeamReady } from "../lib/characters.js";
import { projectRecipients, projectLevels } from "../lib/project-catalog.js";
import { fullStackLevel } from "../lib/full-stack-levels.js";
import { publishedTeamRoster } from "../lib/phase-two-roster.js";
import {
  generateRecoveryTeams,
  validateRecoveryTeams,
} from "../lib/recovery-rules.js";
import { programAction, programSnapshot } from "../lib/week-one-program.js";
import { blankProgram } from "../lib/week-one-program-rules.js";
import { projectAction } from "../lib/projects.js";
import { projectMissionProgress } from "../lib/mission-experience.js";

test(
  "a single qualified player can receive cohort approval, enter Phase 2 and receive all sprint tasks",
  { skip: !process.env.TEST_MONGODB_URI, timeout: 120000 },
  async () => {
    const uri = new URL(process.env.TEST_MONGODB_URI);
    uri.pathname = `single_phase_two_${Date.now()}`;
    process.env.MONGODB_URI = uri.toString();
    await connect();
    try {
      const { cc, mc, gamers } = await pilotFixture(1),
        player = gamers[0];
      await models.User.updateMany(
        { _id: { $in: gamers.slice(1).map((p) => p._id) } },
        { $set: { active: false } },
      );
      const program = blankProgram();
      program.progressionMode = "COMPLETION";
      program.flightLaunch = { openedAt: "2026-11-01T00:00:00Z" };
      await models.WeekOneProgram.updateOne(
        { _id: "alpha" },
        { $set: { data: program } },
      );
      await models.DayOneRecord.create({
        _id: "complete-one",
        cohortId: "alpha",
        userId: player._id,
        data: {
          levelOne: { automatic: { completed: true, stars: 2 } },
          submissions: [{ id: "saved" }],
        },
      });
      await models.WeekOneLevel.insertMany(
        [2, 3, 4, 5].map((day) => ({
          _id: `complete-${day}`,
          cohortId: "alpha",
          userId: player._id,
          day,
          data: { automatic: { completed: true, stars: 2 } },
        })),
      );
      const when = new Date("2026-11-07T07:00:00Z"),
        reason = "Approved all five submitted levels for this player";
      const view = (await programSnapshot(mc, when)).graduation;
      assert.equal(view.canApprove, true);
      await programAction(
        mc,
        "flight-approve-phase-two",
        { requestId: randomUUID(), digest: view.approvalDigest, reason },
        when,
      );
      const approved = await models.WeekOneProgram.findById("alpha").lean(),
        roster = publishedTeamRoster(approved.data);
      assert.equal(roster.teams.length, 1);
      assert.deepEqual(roster.teams[0].members, [player._id]);
      const config = sprintConfig(roster.teams, mc);
      const action = (a, body = {}) =>
        pilotAction(
          cc,
          a,
          { requestId: randomUUID(), ...body },
          new Date("2026-11-10T10:00:00Z"),
        );
      await action("draft", { config });
      await action("approve", { reason });
      await action("load", { reason });
      const tasks = await models.PilotTask.find().lean();
      assert.ok(tasks.length > 0);
      assert.ok(tasks.every((t) => t.userId === player._id));
      assert.equal(
        (await models.User.findById(player._id).lean()).teamRoleCodes.length,
        5,
      );
      // Existing loaded small crews can resume without reseeding or handing vacant seats to the MC.
      const activeSprint = await models.PilotSprint.findOne().lean();
      await models.PilotSprint.updateOne(
        { _id: activeSprint._id },
        { $set: { "data.roleRotationVersion": 1 } },
      );
      await models.PilotTask.updateMany(
        { sprintId: activeSprint._id },
        {
          $set: {
            userId: mc._id,
            "data.savedDraft": "Retain the pre-deployment implementation",
          },
        },
      );
      await action("kickoff", {
        teamId: roster.teams[0].id,
        evidence: "Resume the loaded solo crew safely",
      });
      const resumed = await models.PilotTask.find({
        sprintId: activeSprint._id,
      }).lean();
      assert.ok(
        resumed.every(
          (t) =>
            t.userId === player._id &&
            t.data.savedDraft === "Retain the pre-deployment implementation",
        ),
      );
      const started = await projectAction(player, "start", {
        levelId: "project_1",
      });
      const ownTasks = await models.Task.find({
        projectAttemptId: started.attemptId,
      }).lean();
      assert.equal(ownTasks.length, 25);
      assert.ok(ownTasks.every((t) => t.assigneeId === player._id));
      const submission = {
        submissionSummary:
          "Completed the full-stack feature and verified each layer",
        evidenceReferences: ["https://example.invalid/verified-feature"],
      };
      for (const task of ownTasks) {
        await projectAction(player, "task", {
          taskId: task._id,
          status: "Review",
          ...submission,
        });
        await projectAction(mc, "task", {
          taskId: task._id,
          action: "approve",
          feedback: "Verified the implementation and its supporting evidence",
          scores: {
            quality: 40,
            verification: 25,
            timeliness: 20,
            collaboration: 15,
          },
        });
      }
      await projectAction(player, "submit", {
        attemptId: started.attemptId,
        ...submission,
      });
      const attempt = await models.ProjectAttempt.findById(
        started.attemptId,
      ).lean();
      await projectAction(mc, "review", {
        attemptId: attempt._id,
        action: "approve",
        checks: attempt.definitionSnapshot.criteria.map(() => true),
        feedback: "All five integrated features meet their acceptance criteria",
      });
      const cleared = await models.ProjectAttempt.findById(attempt._id).lean();
      assert.equal(cleared.status, "CLEARED");
      assert.equal(cleared.rewards.length, 1);
      const progress = projectMissionProgress(
        attempt.definitionSnapshot,
        cleared,
        await models.Task.find({ projectAttemptId: attempt._id }).lean(),
        player._id,
      );
      assert.equal(progress.completed, progress.total);
    } finally {
      await mongoose.connection.dropDatabase();
      await mongoose.disconnect();
    }
  },
);
