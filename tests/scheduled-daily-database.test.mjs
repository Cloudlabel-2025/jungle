import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { randomUUID } from "node:crypto";
import { models } from "../lib/db.js";
import { pilotFixture, sprintConfig } from "./pilot-fixture.mjs";
import { pilotAction, pilotSnapshot } from "../lib/pilot-engine.js";
import { scheduledDailyFlow } from "../lib/scheduled-daily-flow.js";

test(
  "scheduled daily work: attributed revisions, private help summaries, current recovery and read-only preservation",
  {
    skip: !process.env.TEST_MONGODB_URI,
    timeout: 120000,
  },
  async (t) => {
    const uri = new URL(process.env.TEST_MONGODB_URI);
    uri.pathname = `/scheduled_daily_${Date.now()}`;
    process.env.MONGODB_URI = uri.toString();
    try {
      const { cc, mc, otherMC, gamers, teams, cohortId } =
        await pilotFixture(2);
      const g = gamers[0],
        other = gamers[1],
        otherTeam = gamers[5],
        teamId = teams[0].id;
      const reason =
        "Verified synthetic daily operations evidence for disposable tests.";
      let now = new Date("2026-11-07T07:00:00Z");
      const call = (actor, action, values = {}) =>
        pilotAction(
          actor,
          action,
          { requestId: randomUUID(), reason, ...values },
          now,
        );
      await call(cc, "draft", { config: sprintConfig(teams, mc) });
      await call(cc, "approve");
      await call(cc, "load");
      await t.test(
        "Saturday preview contains guidance but rejects all player daily/help submissions",
        async () => {
          const data = await pilotSnapshot(g, now),
            team = data.teams[0];
          assert.match(
            scheduledDailyFlow(data, team, g).next,
            /Read-only preview/,
          );
          await assert.rejects(
            call(g, "daily", { teamId, kind: "SOD", note: reason }),
            /read-only preview/,
          );
          await assert.rejects(
            call(g, "help", {
              teamId,
              package: "ESSENTIAL",
              category: "EXPERIENCE",
            }),
            /read-only preview/,
          );
        },
      );
      now = new Date("2026-11-09T07:00:00Z");
      for (const team of teams)
        await call(mc, "kickoff", { teamId: team.id, evidence: reason });
      const snap = () => pilotSnapshot(g, now);
      const first = await snap(),
        sprintId = first.sprint._id;
      const usersBefore = await models.User.find({}).sort({ _id: 1 }).lean();
      const tasksBefore = await models.PilotTask.find({})
        .sort({ _id: 1 })
        .lean();
      await t.test(
        "daily records keep revisions and never substitute for attendance, task acceptance or energy",
        async () => {
          for (const kind of [
            "SOD",
            "EOD",
            "CLOCK",
            "AGENDA",
            "JOURNAL",
            "RULE_ACK",
          ])
            await call(g, "daily", {
              teamId,
              kind,
              note: `${kind} original ${reason}`,
            });
          await call(g, "daily", {
            teamId,
            kind: "SOD",
            note: `Revised SOD ${reason}`,
          });
          await call(other, "daily", {
            teamId,
            kind: "SOD",
            note: `Private other-player note ${reason}`,
          });
          await assert.rejects(
            call(g, "daily", {
              teamId: teams[1].id,
              kind: "SOD",
              note: reason,
            }),
            (error) => error.status === 403,
          );
          const data = await snap(),
            row = data.daily.find((row) => row.state === "SOD");
          assert.match(row.data.note, /Revised SOD/);
          assert.match(row.data.history[0].note, /original/);
          assert.equal(
            data.daily.some((row) => row.userId === other._id),
            false,
          );
          assert.equal(await models.Attendance.countDocuments({}), 0);
          assert.deepEqual(
            await models.User.find({}).sort({ _id: 1 }).lean(),
            usersBefore,
          );
          assert.deepEqual(
            await models.PilotTask.find({}).sort({ _id: 1 }).lean(),
            tasksBefore,
          );
          const before = data.daily.length;
          now = new Date("2026-11-10T00:00:00Z");
          const nextDay = await snap();
          assert.equal(nextDay.scheduledDaily.day, "2026-11-10");
          assert.equal(nextDay.scheduledDaily.working, false);
          assert.equal(
            scheduledDailyFlow(nextDay, nextDay.teams[0], g).today.length,
            0,
          );
          assert.equal(nextDay.daily.length, before);
          now = new Date("2026-11-09T07:00:00Z");
        },
      );
      await t.test(
        "essential help is tracked without optional charges, and summaries cannot expose another player's private request",
        async () => {
          await call(g, "help", {
            teamId,
            package: "ESSENTIAL",
            category: "EXPERIENCE",
          });
          await call(other, "help", {
            teamId,
            package: "ESSENTIAL",
            category: "COGNITION",
          });
          await call(otherTeam, "help", {
            teamId: teams[1].id,
            package: "ESSENTIAL",
            category: "EXPERIENCE",
          });
          await models.HelpTicket.create({
            _id: "foreign-ticket",
            cohortId: "other",
            teamId,
            createdBy: g._id,
            description: reason,
            state: "NEW",
            createdAt: now,
          });
          await models.HelpTicket.create({
            _id: "another-mc-private-ticket",
            cohortId,
            teamId,
            createdBy: other._id,
            assignedTo: otherMC._id,
            description: reason,
            state: "ASSIGNED",
            createdAt: now,
          });
          const own = await snap();
          assert.equal(own.scheduledDaily.help.length, 1);
          assert.equal(own.scheduledDaily.help[0].createdBy, g._id);
          assert.equal(own.scheduledDaily.help[0].description, undefined);
          assert.ok(own.scheduledDaily.help[0].dueAt);
          const staff = await pilotSnapshot(mc, now);
          assert.equal(staff.scheduledDaily.help.length, 3);
          assert.equal(
            staff.scheduledDaily.help.some(
              (ticket) => ticket._id === "another-mc-private-ticket",
            ),
            false,
          );
          const unassigned = await pilotSnapshot(otherMC, now);
          assert.equal(unassigned.scheduledDaily, null);
          assert.equal(
            await models.PilotLedger.countDocuments({
              state: "HELP_PASS",
              "data.amount": { $lt: 0 },
            }),
            0,
          );
          assert.deepEqual(
            await models.User.find({}).sort({ _id: 1 }).lean(),
            usersBefore,
          );
        },
      );
      await t.test(
        "open rescue and pending midpoint remain separate; repeated snapshots cannot change saved history or assignments",
        async () => {
          await models.Rescue.create({
            _id: "rescue-case",
            userId: g._id,
            teamId,
            status: "OPEN",
            plan: reason,
            openedAt: now,
          });
          await models.PilotRecovery.create({
            _id: "midpoint-case",
            cohortId,
            sprintId,
            teamId,
            userId: g._id,
            state: "PENDING",
            createdAt: now,
            data: {
              attempts: [
                {
                  evidence: "https://example.invalid/evidence",
                  note: reason,
                  at: now,
                },
              ],
            },
          });
          const recordNames = [
            "User",
            "PilotSprint",
            "PilotTask",
            "PilotDaily",
            "PilotLedger",
            "PilotRecovery",
            "Attendance",
            "Rescue",
            "HelpTicket",
          ];
          const records = async () =>
            Promise.all(
              recordNames.map((name) =>
                models[name].find({}).sort({ _id: 1 }).lean(),
              ),
            );
          const before = await records();
          const data = await snap();
          assert.equal(data.scheduledDaily.rescue, true);
          assert.match(
            scheduledDailyFlow(data, data.teams[0], g).next,
            /Energy recovery/,
          );
          assert.equal(data.recoveries[0].state, "PENDING");
          for (let i = 0; i < 3; i++) await snap();
          assert.deepEqual(await records(), before);
        },
      );
    } finally {
      await mongoose.disconnect();
    }
  },
);
