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
import { pilotFixture, sprintConfig } from "./pilot-fixture.mjs";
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

test("one to five active members cover every responsibility and retain all curriculum tasks", () => {
  for (let size = 1; size <= 5; size++) {
    const members = Array.from({ length: size }, (_, i) => `p${i}`);
    for (let sprint = 1; sprint <= 5; sprint++) {
      const assignments = sprintRoleAssignments(members, sprint),
        codes = assignments.flatMap((a) => a.roleCodes);
      assert.equal(codes.length, 5);
      assert.equal(new Set(codes).size, 5);
      const counts = assignments.map((a) => a.roleCodes.length);
      assert.ok(Math.max(...counts) - Math.min(...counts) <= 1);
      assert.ok(assignments.every((a) => a.roleCodes.includes(a.code)));
    }
    const owners = sprintTaskOwners(
      "ABCDE".split("").map((owner) => ({ id: owner, owner })),
      members,
      "mc",
    );
    assert.ok(Object.values(owners).every((id) => members.includes(id)));
    const players = members.map((_id) => ({ _id, teamId: "t", role: "GAMER" }));
    assert.ok(fullStackTeamReady(players, "t"));
    assert.equal(
      projectRecipients(fullStackLevel(projectLevels[0]), players).length,
      25,
    );
    const rows = members.map((userId) => ({ userId, score: 70 }));
    const teams = generateRecoveryTeams(rows, "seed");
    assert.equal(
      validateRecoveryTeams(teams, rows).flatMap((t) => t.members).length,
      size,
    );
  }
  assert.equal(fullStackTeamReady([], "t"), false);
});

test(
  "discontinuation preserves games and evidence, reallocates open work, removes stale roster gates, and can be restored",
  { skip: !process.env.TEST_MONGODB_URI, timeout: 120000 },
  async () => {
    const uri = new URL(process.env.TEST_MONGODB_URI);
    uri.pathname = `flexible_membership_${Date.now()}`;
    process.env.MONGODB_URI = uri.toString();
    await connect();
    try {
      const { cc, mc, otherMC, gamers, teams } = await pilotFixture(1),
        teamId = teams[0].id,
        person = gamers[0];
      // Exercise the existing completion roster contract; new scheduled rules
      // have their own preview/activation and formation acceptance suite.
      await models.WeekOneProgram.updateOne({ _id: "alpha" }, { $set: { "data.progressionMode": "COMPLETION" } });
      const now = new Date("2026-11-10T10:00:00Z");
      let clock = 0;
      const act = (action, body = {}) =>
        pilotAction(
          cc,
          action,
          { ...body, requestId: randomUUID() },
          new Date(+now + ++clock * 1000),
        );
      await act("draft", { config: sprintConfig(teams, mc) });
      await act("approve", { reason: "Approve the test sprint package" });
      await act("load", { reason: "Release the test sprint package" });
      const sprint = await models.PilotSprint.findOne().lean();
      const work = await models.PilotTask.findOne({
        userId: person._id,
      }).lean();
      await models.PilotTask.updateOne(
        { _id: work._id },
        {
          $set: {
            state: "Working",
            "data.savedDraft": "Existing implementation",
            "data.evidence": ["https://example.invalid/existing"],
            "data.stages.0.state": "Complete",
          },
        },
      );
      const submitted = await models.PilotTask.findOne({
        _id: { $ne: work._id },
        userId: person._id,
      }).lean();
      await models.PilotTask.updateOne(
        { _id: submitted._id },
        {
          $set: {
            state: "In Review",
            "data.evidence": ["https://example.invalid/submitted"],
          },
        },
      );
      const sealed = JSON.stringify(
        await models.PilotTask.findById(submitted._id).lean(),
      );
      await models.WeekOneLevel.create({
        _id: "personal",
        cohortId: "alpha",
        userId: person._id,
        day: 4,
        version: 8,
        data: {
          attempt: "in-progress",
          deadline: "2026-11-10T15:00:00Z",
          answers: { saved: "Keep my answer" },
        },
      });
      await models.ProjectAttempt.create({
        _id: "project",
        teamId,
        levelId: "project_1",
        status: "ACTIVE",
        dueAt: now,
        startedAt: now,
      });
      await models.Task.create({
        _id: "project-task",
        teamId,
        projectAttemptId: "project",
        assigneeId: person._id,
        title: "Existing task",
        status: "In Progress",
        dueAt: now,
        submissionSummary: "Existing notes",
        evidenceReferences: ["https://example.invalid/saved"],
      });
      const attempt = JSON.stringify(
          await models.ProjectAttempt.findById("project").lean(),
        ),
        personal = JSON.stringify(
          await models.WeekOneLevel.findById("personal").lean(),
        );
      const originalProgramme =
        await models.WeekOneProgram.findById("alpha").lean();
      const body = {
        teamId,
        userId: person._id,
        action: "DISCONTINUE",
        reason: "Player has discontinued college",
        preview: true,
      };
      await assert.rejects(
        teamMembershipChange(otherMC, body, now),
        (e) => e.status === 403,
      );
      await assert.rejects(
        teamMembershipChange(person, body, now),
        (e) => e.status === 403,
      );
      const before = await teamMembershipChange(mc, body, now);
      assert.equal(before.activeCount, 4);
      assert.ok(before.moves.some((m) => m.id === work._id));
      assert.ok(!before.moves.some((m) => m.id === submitted._id));
      assert.equal(
        (await models.User.findById(person._id).lean()).teamId,
        teamId,
      );
      await assert.rejects(
        teamMembershipChange(
          mc,
          { ...body, preview: false, token: "stale" },
          now,
        ),
        (e) => e.status === 409,
      );
      await teamMembershipChange(
        mc,
        { ...body, preview: false, token: before.token },
        now,
      );
      const removed = await models.User.findById(person._id).lean();
      assert.equal(removed.active, false);
      assert.equal(removed.teamId, undefined);
      assert.equal(removed.teamRoleCodes, undefined);
      assert.ok(removed.authVersion > 1);
      const changed = await models.PilotTask.findById(work._id).lean();
      assert.notEqual(changed.userId, person._id);
      assert.equal(changed.state, "Working");
      assert.equal(changed.data.savedDraft, "Existing implementation");
      assert.deepEqual(changed.data.evidence, [
        "https://example.invalid/existing",
      ]);
      assert.equal(changed.data.dueAt, work.data.dueAt);
      assert.equal(
        JSON.stringify(await models.PilotTask.findById(submitted._id).lean()),
        sealed,
      );
      assert.equal(
        JSON.stringify(await models.ProjectAttempt.findById("project").lean()),
        attempt,
      );
      assert.equal(
        JSON.stringify(await models.WeekOneLevel.findById("personal").lean()),
        personal,
      );
      assert.equal(
        (await models.Task.findById("project-task").lean()).submissionSummary,
        "Existing notes",
      );
      const programme = await models.WeekOneProgram.findById("alpha").lean();
      assert.deepEqual(
        programme.data.recovery,
        originalProgramme.data.recovery,
      );
      assert.equal(
        publishedTeamRoster(programme.data).teams[0].members.length,
        4,
      );
      const active = await models.PilotSprint.findById(sprint._id).lean();
      assert.equal(active.data.teams[0].members.length, 4);
      assert.equal(active.data.dueAt, sprint.data.dueAt);
      assert.equal(
        new Set(
          active.data.teams[0].roleAssignments.flatMap((a) => a.roleCodes),
        ).size,
        5,
      );
      await assert.rejects(pilotSnapshot(removed), error => error.status === 401, "Discontinued accounts cannot open a workspace snapshot");
      const teammate = await models.User.findById(gamers[1]._id).lean();
      assert.ok(
        !JSON.stringify(await pilotSnapshot(teammate)).includes(body.reason),
        "staff discontinuation reasons are not disclosed to teammates",
      );
      // A remaining player's next action must pass the roster-digest guard.
      await act("kickoff", {
        teamId,
        evidence: "Existing schedule and work retained",
      });
      const restoration = {
        ...body,
        action: "RESTORE",
        reason: "Player returned to the college",
      };
      await assert.rejects(teamMembershipChange(mc, restoration, now), /Activate this college account/);
      // Staff explicitly reactivates account access before membership restoration.
      await models.User.updateOne({_id:person._id},{$set:{active:true}});
      const preview = await teamMembershipChange(mc, restoration, now);
      await teamMembershipChange(
        mc,
        { ...restoration, preview: false, token: preview.token },
        now,
      );
      assert.equal(
        (await models.User.findById(person._id).lean()).teamId,
        teamId,
      );
      // Repeat removals down to one and zero without deleting any saved project.
      for (const p of gamers) {
        const request = { ...body, userId: p._id };
        const pview = await teamMembershipChange(cc, request, now);
        await teamMembershipChange(
          cc,
          { ...request, preview: false, token: pview.token },
          now,
        );
      }
      assert.equal(
        (await models.Team.findById(teamId).lean()).membershipPaused,
        true,
      );
      const resume = {
        ...body,
        action: "RESTORE",
        reason: "Resume the paused team with one returning player",
      };
      await models.User.updateOne({_id:person._id},{$set:{active:true}});
      const resumePreview = await teamMembershipChange(cc, resume, now);
      await teamMembershipChange(
        cc,
        { ...resume, preview: false, token: resumePreview.token },
        now,
      );
      assert.equal(
        (await models.Team.findById(teamId).lean()).membershipPaused,
        false,
      );
      assert.equal(
        await models.PilotTask.countDocuments({
          teamId,
          "data.membershipPaused": true,
        }),
        0,
        "restoring the original task owner unpauses their saved work",
      );
      assert.equal(
        await models.Task.countDocuments({ teamId, membershipPaused: true }),
        0,
      );
      await models.User.insertMany(
        Array.from({ length: 4 }, (_, i) => ({
          _id: `replacement-${i}`,
          name: `Replacement ${i}`,
          email: `replacement-${i}@test.invalid`,
          role: "GAMER",
          teamId,
          cohortId: "alpha",
        })),
      );
      await assert.rejects(
        teamMembershipChange(cc, { ...resume, userId: gamers[1]._id }, now),
        (e) => e.status === 409,
      );
      assert.equal(
        await models.PilotTask.countDocuments({ sprintId: sprint._id }),
        await models.PilotTask.countDocuments(),
      );
      assert.equal(
        JSON.stringify(await models.WeekOneLevel.findById("personal").lean()),
        personal,
      );
    } finally {
      await mongoose.connection.dropDatabase();
      await mongoose.disconnect();
    }
  },
);
