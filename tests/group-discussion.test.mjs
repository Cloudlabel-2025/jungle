import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { connect, models, createModels } from "../lib/db.js";
import { runWithCollege } from "../lib/college-context.js";
import {
  discussionAction,
  discussionSnapshot,
  discussionChannel,
} from "../lib/group-discussion.js";
import {
  discussionApiAllowed,
  DISCUSSION_ONLY,
} from "../lib/discussion-identity.js";
import { teamMessagesSnapshot, sendTeamMessage } from "../lib/team-messages.js";
import { questAction, questSnapshot } from "../lib/question-quest.js";
import { scope } from "../lib/access-scope.js";
import { setPermanentPassword } from "../lib/college-password.js";
import { blankProgram } from "../lib/week-one-program-rules.js";
import { fixtureConfig } from "./day-one-fixture.mjs";
import { SCHEDULED_BASELINE_POLICY } from "../lib/day-one-policy.js";

test("discussion-only API permissions deny all learner, staff and Quest authority", () => {
  for (const path of ["/api/auth/me", "/api/messages", "/api/group-discussion"])
    assert.equal(discussionApiAllowed(path, "GET"), true);
  for (const path of [
    "/api/auth/logout",
    "/api/auth/password",
    "/api/messages",
  ])
    assert.equal(discussionApiAllowed(path, "POST"), true);
  for (const path of [
    "/api/state",
    "/api/day1",
    "/api/question-quest",
    "/api/pilot",
    "/api/team-lab",
    "/api/college-management/accounts",
    "/api/group-discussion",
  ])
    assert.equal(discussionApiAllowed(path, "POST"), false);
  assert.equal(discussionApiAllowed("/api/messages/extra", "GET"), false);
});

test(
  "temporary group rooms reuse messages, restrict lecturers and protect Question Hour baselines",
  { skip: !process.env.TEST_MONGODB_URI, timeout: 120000 },
  async (t) => {
    const uri = new URL(process.env.TEST_MONGODB_URI);
    uri.pathname = `/discussions_${Date.now()}`;
    process.env.MONGODB_URI = uri.toString();
    await connect();
    for (const name of [
      "User",
      "Cohort",
      "Team",
      "Credential",
      "QuestWeek",
      "QuestWall",
      "QuestQuestion",
      "DiscussionGrant",
      "WeekOneProgram",
      "WeekOneRelease",
      "DayOneRecord",
      "WeekOneEvent",
      "Message",
      "MessageDispatch",
      "PlatformManagementEvent",
    ])
      await models[name].init();
    const cohortId = "discussion",
      now = new Date("2026-11-02T05:10:00Z"),
      why = "Synthetic access decision and protected teaching arrangement.";
    const actor = (id, role) => ({
      _id: id,
      name: id,
      email: `${id}@discussion.invalid`,
      cohortId,
      role,
      rewardVersion: 2,
    });
    const cc = actor("cc", "CENTRE_COMMAND"),
      mc = actor("mc", "MISSION_COMMANDER"),
      other = actor("other", "MISSION_COMMANDER");
    const gamers = Array.from({ length: 4 }, (_, i) => actor(`g${i}`, "GAMER")),
      [g0, g1, g2, g3] = gamers;
    const groups = [
      {
        id: "temp-a",
        name: "Temporary A",
        members: ["g0", "g1", "g2"],
        commanderId: "mc",
      },
      {
        id: "temp-b",
        name: "Temporary B",
        members: ["g3"],
        commanderId: "other",
      },
    ];
    const config = {
      ...fixtureConfig(),
      version: 1,
      baselinePolicy: SCHEDULED_BASELINE_POLICY,
      durationMinutes: 90,
    };
    const w = () => models.QuestWeek.findOne({ cohortId, week: 1 }).lean();
    const command = async (u, action, body = {}, at = now) =>
      discussionAction(
        u,
        action,
        { week: 1, version: (await w()).version, reason: why, ...body },
        at,
      );
    const channelA = discussionChannel(cohortId, 1, "temp-a"),
      channelB = discussionChannel(cohortId, 1, "temp-b");
    const chat = (user, channel) =>
      teamMessagesSnapshot(user, { discussionWeek: 1, teamId: channel });
    const post = (user, channel, message, requestId) =>
      sendTeamMessage(
        user,
        { discussionWeek: 1, teamId: channel, message, requestId },
        { now },
      );
    let guest, preservation, legacy;
    try {
      await models.User.insertMany([
        cc,
        mc,
        other,
        ...gamers,
        { ...actor("outside", "GAMER"), cohortId: "other-cohort" },
      ]);
      await models.Cohort.create({
        _id: cohortId,
        name: "Discussion fixture",
        college: "Synthetic",
        startDate: config.day,
      });
      await models.Team.create({
        _id: "legacy",
        cohortId,
        name: "Existing team",
        code: "OLD",
        commanderId: "mc",
      });
      await models.Message.create({
        _id: "historical-message",
        cohortId,
        teamId: "legacy",
        senderId: "mc",
        senderName: "MC",
        message: "Retained historical message",
        createdAt: now,
      });
      legacy = await models.Message.findById("historical-message").lean();
      await models.WeekOneProgram.create({
        _id: cohortId,
        version: 7,
        data: { ...blankProgram(), progressionMode: "SCHEDULED", groups },
      });
      await models.WeekOneRelease.create({
        _id: cohortId,
        revision: 3,
        days: [{ state: "OPEN", content: config }],
      });
      await models.QuestWeek.create({
        _id: "quest-week",
        cohortId,
        week: 1,
        state: "OPEN",
        version: 0,
        data: {
          policy: "scheduled-quest-v1",
          groups,
          reference: { kind: "TEMPORARY_GROUPS" },
          calendar: {
            timeZone: "Asia/Kolkata",
            startMinute: 540,
            weekdays: [1, 2, 3, 4, 5],
          },
          from: "2026-11-02",
          to: "2026-11-08",
        },
      });
      for (const p of gamers)
        await models.DayOneRecord.create({
          _id: `baseline:${p._id}`,
          cohortId,
          userId: p._id,
          version: 1,
          data: {
            config,
            submissions: [{ id: `submitted-${p._id}` }],
            ...(p._id === "g1"
              ? {}
              : { questSeal: { revision: `submitted-${p._id}` } }),
            verification: {
              status: "VERIFIED",
              revision: `submitted-${p._id}`,
              actorId: "cc",
            },
            deadline: "2026-11-02T05:00:00Z",
            assessment: { total: 0, max: 33 },
          },
        });
      preservation = JSON.stringify(
        await Promise.all([
          models.User.find().sort({ _id: 1 }).lean(),
          models.WeekOneProgram.find().lean(),
          models.WeekOneRelease.find().lean(),
          models.Team.find().lean(),
        ]),
      );
      await t.test(
        "CC creates a restricted login without enrolling a lecturer or converting existing accounts",
        async () => {
          await assert.rejects(
            command(mc, "create-lecturer", {
              name: "Lecturer",
              email: "lecturer@example.invalid",
              initialPassword: "Fictional-initial-123",
            }),
            (e) => e.status === 403,
          );
          const created = await command(cc, "create-lecturer", {
            name: "Lecturer",
            email: "lecturer@example.invalid",
            initialPassword: "Fictional-initial-123",
          });
          guest = await models.User.findById(created.id).lean();
          assert.equal(guest.role, DISCUSSION_ONLY);
          assert.deepEqual(guest.permissions, []);
          assert.equal(
            await models.User.countDocuments({ cohortId, role: "GAMER" }),
            4,
          );
          assert.notEqual(
            (await models.Credential.findById(guest._id).lean()).passwordHash,
            "Fictional-initial-123",
          );
          await assert.rejects(
            discussionSnapshot(guest, 1),
            /permanent password/,
          );
          await setPermanentPassword(guest, {
            newPassword: "Fictional-permanent-456",
            confirmPassword: "Fictional-permanent-456",
          });
          guest = await models.User.findById(guest._id).lean();
          await assert.rejects(
            command(cc, "create-lecturer", {
              name: "Existing MC",
              email: mc.email,
              initialPassword: "Fictional-initial-123",
            }),
            /never converted/,
          );
          assert.equal(
            (await models.User.findById(mc._id)).role,
            "MISSION_COMMANDER",
          );
          await assert.rejects(scope(guest), /discussion-only/);
          await assert.rejects(
            questSnapshot(guest, { week: 1 }),
            (e) => e.status === 401,
          );
          await assert.rejects(
            teamMessagesSnapshot(guest, { teamId: "legacy" }),
            (e) => e.status === 403,
          );
        },
      );
      await t.test(
        "named grants isolate groups and cannot unlock scoring, private questions, broadcasts or other cohorts",
        async () => {
          await assert.rejects(
            command(mc, "grant", {
              userId: guest._id,
              groupId: "temp-a",
              version: 0,
            }),
            (e) => e.status === 403,
          );
          await command(cc, "grant", {
            userId: guest._id,
            groupId: "temp-a",
            version: 0,
          });
          const snapshot = await discussionSnapshot(guest, 1);
          assert.deepEqual(
            snapshot.rooms.map((r) => r.groupId),
            ["temp-a"],
          );
          assert.equal((await chat(guest, channelA)).canSend, true);
          assert.equal(snapshot.lecturers, undefined);
          assert.equal(snapshot.players, undefined);
          assert.equal(snapshot.grants, undefined);
          await post(
            guest,
            channelA,
            "Discussion-only lecturer guidance in the assigned group.",
            "lecturer-message-1",
          );
          assert.equal((await chat(g0, channelA)).messages.length, 1);
          await assert.rejects(chat(guest, channelB), (e) => e.status === 403);
          await assert.rejects(chat(g3, channelA), (e) => e.status === 403);
          await assert.rejects(
            post(
              guest,
              channelB,
              "Not authorized for the other group",
              "cross-group-message",
            ),
            (e) => e.status === 403,
          );
          await assert.rejects(
            sendTeamMessage(guest, {
              discussionWeek: 1,
              audience: "ALL",
              message: "No lecturer broadcasts",
              requestId: "no-broadcast-1",
            }),
            (e) => e.status === 403,
          );
          await assert.rejects(
            post(
              { ...g0, cohortId: "other-cohort" },
              channelA,
              "Forged cohort cannot select a room",
              "forged-cohort-1",
            ),
            (e) => e.status === 401,
          );
          await assert.rejects(
            questAction(guest, "judge", {
              week: 1,
              id: "anything",
              grade: "GOOD",
              sincere: true,
              reason: why,
            }),
            (e) => e.status === 401,
          );
          const legacyView = await teamMessagesSnapshot(cc, {
            teamId: "legacy",
          });
          assert.equal(legacyView.messages.length, 1);
          assert.equal(legacyView.messages[0]._id, "historical-message");
        },
      );
      await t.test(
        "temporary-group learners need sealed, currently verified baselines before reading or sending",
        async () => {
          assert.equal(
            (await discussionSnapshot(g1, 1)).state,
            "BASELINE_PENDING",
          );
          await assert.rejects(chat(g1, channelA), /baseline/);
          await assert.rejects(
            post(
              g1,
              channelA,
              "Cannot receive coaching before baseline clearance",
              "blocked-baseline-1",
            ),
            /baseline/,
          );
          await models.DayOneRecord.updateOne(
            { userId: "g0" },
            { $set: { "data.verification.status": "INACCESSIBLE" } },
          );
          await assert.rejects(chat(g0, channelA), /baseline/);
          await models.DayOneRecord.updateOne(
            { userId: "g0" },
            { $set: { "data.verification.status": "VERIFIED" } },
          );
          const results = await Promise.all(
            Array.from({ length: 3 }, () =>
              post(
                g0,
                channelA,
                "One authorized learner post after baseline clearance.",
                "repeated-discussion-1",
              ),
            ),
          );
          assert.equal(results.filter((r) => !r.duplicate).length, 1);
          assert.equal((await chat(guest, channelA)).messages.length, 2);
        },
      );
      await t.test(
        "revocation is versioned, audited and blocks subsequent reads and sends while retaining messages",
        async () => {
          const grant = await models.DiscussionGrant.findOne({
            userId: guest._id,
          }).lean();
          await assert.rejects(
            command(cc, "revoke", {
              userId: guest._id,
              groupId: "temp-a",
              version: 0,
            }),
            /changed/,
          );
          await command(cc, "revoke", {
            userId: guest._id,
            groupId: "temp-a",
            version: grant.version,
          });
          await assert.rejects(chat(guest, channelA), /No current group/);
          await assert.rejects(
            post(
              guest,
              channelA,
              "Revoked access cannot post",
              "revoked-message-1",
            ),
            /No current group/,
          );
          assert.equal(
            await models.Message.countDocuments({ channelKind: "QUEST_GROUP" }),
            2,
          );
          await command(cc, "grant", {
            userId: guest._id,
            groupId: "temp-a",
            version: grant.version + 1,
          });
          assert.equal((await chat(guest, channelA)).messages.length, 2);
          const audit = await models.WeekOneEvent.find({
            kind: /^DISCUSSION_/,
          }).lean();
          assert.ok(!JSON.stringify(audit).includes("Fictional-initial-123"));
          assert.ok(audit.some((e) => e.kind === "DISCUSSION_REVOKE"));
        },
      );
      await t.test(
        "15-minute human Question Hour follows baseline and requires selected question plus protected catch-up",
        async () => {
          await assert.rejects(
            command(
              cc,
              "schedule-hour",
              { startAt: "2026-11-02T04:00:00Z", facilitatorId: "mc" },
              new Date("2026-11-02T03:00:00Z"),
            ),
            /baseline window/,
          );
          await command(cc, "schedule-hour", {
            startAt: "2026-11-02T05:30:00Z",
            facilitatorId: "mc",
          });
          const hour = (await w()).data.questionHours[config.day];
          assert.equal(
            Date.parse(hour.endAt) - Date.parse(hour.startAt),
            15 * 60000,
          );
          await assert.rejects(
            command(
              other,
              "start-hour",
              { date: config.day },
              new Date(hour.startAt),
            ),
            (e) => e.status === 403,
          );
          await assert.rejects(
            command(
              mc,
              "start-hour",
              { date: config.day },
              new Date(hour.startAt),
            ),
            /select the Question/,
          );
          await models.QuestWall.create({
            _id: "selected",
            cohortId,
            week: 1,
            dayKey: config.day,
            questionId: "selected-question",
            version: 0,
            data: {},
          });
          await assert.rejects(
            command(
              mc,
              "start-hour",
              { date: config.day },
              new Date(hour.startAt),
            ),
            /protected catch-up/,
          );
          await command(mc, "catch-up", {
            userId: "g1",
            plannedAt: "2026-11-02T06:00:00Z",
          });
          const pending = await discussionSnapshot(g1, 1);
          assert.equal(pending.catchUp.plannedAt, "2026-11-02T06:00:00.000Z");
          assert.equal(pending.questionHours, undefined);
          await command(
            mc,
            "start-hour",
            { date: config.day },
            new Date(hour.startAt),
          );
          await assert.rejects(
            command(
              mc,
              "complete-hour",
              { date: config.day, endedAt: "2026-11-02T05:50:00Z" },
              new Date("2026-11-02T06:00:00Z"),
            ),
            /15-minute/,
          );
          await command(
            mc,
            "complete-hour",
            {
              date: config.day,
              endedAt: "2026-11-02T05:45:00Z",
              reason: "Public summary of the selected cohort question only.",
            },
            new Date("2026-11-02T06:00:00Z"),
          );
          const guestView = await discussionSnapshot(guest, 1);
          assert.equal(guestView.questionHours[0].state, "COMPLETED");
          assert.equal(
            guestView.questionHours[0].summary,
            "Public summary of the selected cohort question only.",
          );
          await assert.rejects(
            command(cc, "schedule-hour", {
              startAt: "2026-11-02T06:30:00Z",
              facilitatorId: "mc",
            }),
            /historical/,
          );
          assert.equal(
            (await discussionSnapshot(g1, 1)).questionHours,
            undefined,
          );
        },
      );
      await t.test(
        "formal rooms follow current membership and MC assignment without exposing former-room history",
        async () => {
          const formal = {
            id: "formal-a",
            name: "Formal A",
            members: ["g0", "g2"],
            commanderId: "mc",
          };
          await models.Team.create({
            _id: formal.id,
            name: formal.name,
            code: "F",
            cohortId,
            commanderId: "mc",
          });
          await models.User.updateOne(
            { _id: "g0" },
            { $set: { teamId: formal.id } },
          );
          await models.WeekOneProgram.updateOne(
            { _id: cohortId },
            {
              $set: {
                "data.recovery.published": { version: 1, teams: [formal] },
              },
            },
          );
          await models.QuestWeek.create({
            _id: "formal-week",
            cohortId,
            week: 2,
            state: "CLOSED",
            version: 0,
            data: {
              policy: "scheduled-quest-v1",
              groups: [formal],
              reference: { kind: "FORMAL_TEAMS" },
              calendar: { timeZone: "Asia/Kolkata" },
            },
          });
          await discussionAction(
            cc,
            "grant",
            {
              week: 2,
              userId: guest._id,
              groupId: formal.id,
              version: 0,
              reason: why,
            },
            now,
          );
          const channel = discussionChannel(cohortId, 2, formal.id);
          await sendTeamMessage(
            guest,
            {
              discussionWeek: 2,
              teamId: channel,
              message: "Retained formal-group discussion",
              requestId: "formal-message-1",
            },
            { now },
          );
          assert.equal(
            (
              await teamMessagesSnapshot(g0, {
                discussionWeek: 2,
                teamId: channel,
              })
            ).messages.length,
            1,
          );
          await models.Team.updateOne(
            { _id: formal.id },
            { $set: { commanderId: "other" } },
          );
          await models.QuestWeek.updateOne(
            { _id: "formal-week" },
            { $set: { "data.staffAssignments.formal-a": "other" } },
          );
          await assert.rejects(
            teamMessagesSnapshot(mc, { discussionWeek: 2, teamId: channel }),
            /No current group/,
          );
          assert.equal(
            (
              await teamMessagesSnapshot(other, {
                discussionWeek: 2,
                teamId: channel,
              })
            ).messages.length,
            1,
          );
          await models.WeekOneProgram.updateOne(
            { _id: cohortId },
            { $set: { "data.recovery.published.teams.0.members": ["g2"] } },
          );
          await assert.rejects(
            teamMessagesSnapshot(g0, { discussionWeek: 2, teamId: channel }),
            /No current group/,
          );
          assert.equal(
            await models.Message.countDocuments({ teamId: channel }),
            1,
          );
          await models.WeekOneProgram.updateOne(
            { _id: cohortId },
            { $unset: { "data.recovery": 1 } },
          );
          await models.User.updateOne({ _id: "g0" }, { $unset: { teamId: 1 } });
          await models.Team.deleteOne({ _id: formal.id });
        },
      );
      await t.test(
        "old policies, assignments, history and baseline assessment fields are preserved",
        async () => {
          const originalUsers = await models.User.find({
            _id: { $ne: guest._id },
          })
            .sort({ _id: 1 })
            .lean();
          const after = JSON.stringify([
            originalUsers,
            await models.WeekOneProgram.find().lean(),
            await models.WeekOneRelease.find().lean(),
            await models.Team.find().lean(),
          ]);
          assert.equal(after, preservation);
          assert.deepEqual(
            await models.Message.findById("historical-message").lean(),
            legacy,
          );
          for (const p of gamers) {
            const r = await models.DayOneRecord.findOne({
              userId: p._id,
            }).lean();
            assert.equal(r.data.deadline, "2026-11-02T05:00:00Z");
            assert.deepEqual(r.data.assessment, { total: 0, max: 33 });
            assert.equal(r.version, 1);
          }
        },
      );
    } finally {
      await mongoose.connection.dropDatabase();
      await mongoose.disconnect();
    }
  },
);

test(
  "lecturer grants and messages with identical IDs stay isolated across college databases",
  { skip: !process.env.TEST_MONGODB_URI, timeout: 60000 },
  async () => {
    const connections = await Promise.all(
      [0, 1].map((i) =>
        mongoose
          .createConnection(process.env.TEST_MONGODB_URI, {
            dbName: `discussion_tenant_${i}_${Date.now()}`,
          })
          .asPromise(),
      ),
    );
    const contexts = connections.map((connection, i) => ({
      college: { _id: `college-${i}` },
      connection,
      models: createModels(connection),
    }));
    const guest = {
      _id: "same-guest",
      name: "Lecturer",
      role: DISCUSSION_ONLY,
      cohortId: "same-cohort",
      authVersion: 1,
    };
    const channel = discussionChannel("same-cohort", 1, "same-group");
    try {
      await Promise.all(
        contexts.map((ctx, i) =>
          runWithCollege(ctx, async () => {
            await models.User.create({
              ...guest,
              email: "guest@example.invalid",
              permissions: [],
              rewardVersion: 2,
            });
            await models.Credential.create({
              _id: guest._id,
              passwordHash: "synthetic-fixture",
              mustChangePassword: false,
            });
            await models.Cohort.create({
              _id: guest.cohortId,
              name: "Tenant fixture",
              college: "Synthetic",
              startDate: "2026-11-02",
            });
            const group = {
              id: "same-group",
              name: "Group",
              members: ["learner"],
              commanderId: "mc",
            };
            await models.WeekOneProgram.create({
              _id: guest.cohortId,
              data: { progressionMode: "SCHEDULED", groups: [group] },
            });
            await models.QuestWeek.create({
              _id: "same-week",
              cohortId: guest.cohortId,
              week: 1,
              state: "OPEN",
              data: {
                policy: "scheduled-quest-v1",
                groups: [group],
                reference: { kind: "TEMPORARY_GROUPS" },
                calendar: { timeZone: "Asia/Kolkata" },
              },
            });
            if (i === 1)
              await assert.rejects(
                teamMessagesSnapshot(guest, {
                  discussionWeek: 1,
                  teamId: channel,
                }),
                /No current group/,
              );
            await models.DiscussionGrant.create({
              _id: "same-grant",
              cohortId: guest.cohortId,
              userId: guest._id,
              week: 1,
              groupId: "same-group",
              active: true,
            });
            await sendTeamMessage(guest, {
              discussionWeek: 1,
              teamId: channel,
              message: `Private college ${i} discussion`,
              requestId: "same-message-request",
            });
          }),
        ),
      );
      await Promise.all(
        contexts.map((ctx, i) =>
          runWithCollege(ctx, async () => {
            const result = await teamMessagesSnapshot(guest, {
              discussionWeek: 1,
              teamId: channel,
            });
            assert.deepEqual(
              result.messages.map((m) => m.message),
              [`Private college ${i} discussion`],
            );
          }),
        ),
      );
    } finally {
      await Promise.all(
        connections.map(async (connection) => {
          await connection.dropDatabase();
          await connection.close();
        }),
      );
    }
  },
);
