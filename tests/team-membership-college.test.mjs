import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import mongoose from "mongoose";
import { platformModels } from "../lib/platform-auth.js";
import { hashPassword } from "../lib/password.js";
import {
  contextForCollege,
  closeCollegeConnections,
} from "../lib/college-registry.js";
import { runWithCollege } from "../lib/college-context.js";
import { collegeManagementActor } from "../lib/management-actor.js";
import {
  platformCreateCollege,
  platformCohortCommand,
  platformTeamCommand,
  platformMembershipCommand,
  platformPersonUpdate,
  platformCollegeDetail,
} from "../lib/platform-management.js";

test(
  "CMS and assigned MC membership changes stay college-scoped and inactive accounts cannot block the team",
  { skip: !process.env.TEST_MONGODB_URI, timeout: 120000 },
  async () => {
    const previous = { ...process.env };
    Object.assign(process.env, {
      MONGODB_URI: process.env.TEST_MONGODB_URI,
      TENANT_MONGODB_URI: process.env.TEST_MONGODB_URI,
      MASTER_MONGODB_URI: process.env.TEST_MONGODB_URI,
      MASTER_DB_NAME: `membership_${randomUUID().replaceAll("-", "")}`,
      TENANCY_ENABLED: "true",
      SESSION_SECRET: "team-membership-test-secret-longer-than-thirty-two",
    });
    try {
      const { PlatformAdmin } = await platformModels();
      await PlatformAdmin.create({
        _id: "owner",
        name: "Global CC",
        email: "cc@membership.invalid",
        mustChangePassword: false,
        passwordHash: await hashPassword("Test-membership-2026!"),
      });
      const college = await platformCreateCollege("owner", {
          name: "Membership college",
          slug: "membership-college",
          startDate: "2026-11-01",
        }),
        other = await platformCreateCollege("owner", {
          name: "Other membership college",
          slug: "other-membership",
          startDate: "2026-11-01",
        });
      const ctx = await contextForCollege({ _id: college.id }),
        as = (work) => runWithCollege(ctx, work),
        cohortId = "alpha";
      const mc = await platformCohortCommand("owner", college.id, "add-staff", {
        requestId: randomUUID(),
        cohortId,
        name: "Assigned MC",
        email: "mc@membership.invalid",
        role: "MISSION_COMMANDER",
        password: "Test-membership-2026!",
      });
      const team = await platformTeamCommand("owner", college.id, "create", {
        requestId: randomUUID(),
        cohortId,
        name: "Small crew",
        code: "SMALL",
        commanderId: mc.id,
      });
      const actor = await as(async () =>
        collegeManagementActor(await ctx.models.User.findById(mc.id).lean()),
      );
      const add = (username) =>
        platformTeamCommand("owner", college.id, "add-member", {
          requestId: randomUUID(),
          cohortId,
          teamId: team.id,
          member: {
            name: username,
            username,
            password: "Test-membership-2026!",
          },
        });
      const player = await add("first-player");
      await ctx.models.WeekOneLevel.create({
        _id: "saved",
        cohortId,
        userId: player.id,
        day: 4,
        data: {
          answers: { clue: "Preserve this investigation" },
          deadline: "2026-12-01T12:00:00Z",
        },
      });
      const saved = JSON.stringify(
        await ctx.models.WeekOneLevel.findById("saved").lean(),
      );
      const request = {
        cohortId,
        teamId: team.id,
        userId: player.id,
        action: "DISCONTINUE",
        reason: "Player has discontinued the college",
        preview: true,
      };
      const preview = await as(() =>
        platformMembershipCommand(actor, college.id, request),
      );
      assert.equal(preview.activeCount, 0);
      await as(() =>
        platformMembershipCommand(actor, college.id, {
          ...request,
          preview: false,
          token: preview.token,
        }),
      );
      let user = await ctx.models.User.findById(player.id).lean();
      assert.equal(user.active, false);
      assert.equal(user.teamId, undefined);
      assert.ok(user.authVersion > 1);
      const state = await platformCollegeDetail("owner", college.id);
      assert.ok(
        state.people.some(
          (p) =>
            p.id === player.id &&
            p.previousTeamId === team.id &&
            p.membershipHistory.length === 1,
        ),
      );
      await as(() =>
        assert.rejects(
          platformMembershipCommand(actor, other.id, request),
          (e) => e.status === 403,
        ),
      );
      const restore = {
        ...request,
        action: "RESTORE",
        reason: "Player returned for the next sprint",
      };
      await assert.rejects(platformMembershipCommand("owner", college.id, restore), /Activate this college account/);
      await platformPersonUpdate("owner", college.id, {
        requestId: randomUUID(), cohortId, userId: player.id,
        version: user.managementVersion, name: user.name, email: user.email, active: true,
      });
      const p = await platformMembershipCommand("owner", college.id, restore);
      await platformMembershipCommand("owner", college.id, {
        ...restore,
        preview: false,
        token: p.token,
      });
      const teammate = await add("remaining-player");
      await ctx.models.AcademyWork.create({
        _id: "foundation-handoff", cohortId, teamId: team.id,
        enrollmentId: "foundation-enrollment", userId: player.id,
        originalUserId: player.id, level: 1, kind: "FOUNDATION", state: "WORKING",
      });
      const foundationPreview = await platformMembershipCommand("owner", college.id, request);
      const foundationMove = foundationPreview.moves.find(move => move.id === "foundation-handoff");
      assert.equal(foundationMove.to, teammate.id);
      assert.equal(foundationMove.canExtend, false, "foundation tasks have no individual deadline to extend");
      await assert.rejects(platformMembershipCommand("owner", college.id, {
        ...request, deadlines: { "ACADEMY:foundation-handoff": "2027-01-01T00:00:00Z" },
      }), error => error.status === 403);
      const inactive = await ctx.models.User.findById(player.id).lean();
      await platformPersonUpdate("owner", college.id, {
        requestId: randomUUID(),
        cohortId,
        userId: player.id,
        version: inactive.managementVersion,
        name: inactive.name,
        email: inactive.email,
        active: false,
      });
      user = await ctx.models.User.findById(player.id).lean();
      assert.equal(user.teamId, undefined);
      assert.equal(user.active, false);
      assert.equal(user.teamMembershipStatus, "DISCONTINUED");
      assert.equal((await ctx.models.AcademyWork.findById("foundation-handoff").lean()).userId, teammate.id);
      assert.equal(
        JSON.stringify(await ctx.models.WeekOneLevel.findById("saved").lean()),
        saved,
      );
      await assert.rejects(
        platformMembershipCommand("owner", college.id, restore),
        (e) => e.status === 409,
      );
    } finally {
      await closeCollegeConnections();
      await mongoose.disconnect();
      for (const key of Object.keys(process.env))
        if (!(key in previous)) delete process.env[key];
      Object.assign(process.env, previous);
    }
  },
);
