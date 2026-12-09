import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { models, connect } from "../lib/db.js";
import { staffHelpSnapshot } from "../lib/staff-help.js";
import { supportAction, supportSnapshot } from "../lib/support.js";
import { programAction, programSnapshot } from "../lib/week-one-program.js";
import { pilotFixture } from "./pilot-fixture.mjs";

test(
  "staff inbox keeps cohort and owner privacy, returns exact attention counts, and responses reach the player",
  { skip: !process.env.TEST_MONGODB_URI, timeout: 120000 },
  async () => {
    const uri = new URL(process.env.TEST_MONGODB_URI);
    uri.pathname = `staff_help_${Date.now()}`;
    process.env.MONGODB_URI = uri.toString();
    await connect();
    try {
      const { cc, mc, otherMC, gamers } = await pilotFixture(1),
        player = gamers[0],
        now = new Date("2026-12-09T08:00:00Z");
      const base = {
        cohortId: "alpha",
        teamId: player.teamId,
        createdBy: player._id,
        description: "The saved task is not showing the result I expected.",
        createdAt: now,
        updatedAt: now,
        calendarSnapshot: {
          timeZone: "Asia/Kolkata",
          startMinute: 540,
          weekdays: [1, 2, 3, 4, 5],
          holidays: [],
        },
      };
      await models.HelpTicket.insertMany([
        { ...base, _id: "unassigned", state: "NEW" },
        {
          ...base,
          _id: "mine",
          state: "ASSIGNED",
          category: "COGNITION",
          assignedTo: mc._id,
          dueAt: new Date(+now - 1000),
        },
        {
          ...base,
          _id: "other-owner",
          state: "ASSIGNED",
          assignedTo: otherMC._id,
        },
        {
          ...base,
          _id: "done",
          state: "RESOLVED",
          assignedTo: mc._id,
          firstResponseAt: now,
        },
        {
          ...base,
          _id: "outside",
          cohortId: "other",
          state: "NEW",
          description: "MUST_NOT_LEAK_OTHER_COHORT",
        },
      ]);
      await models.WeekOneTicket.insertMany([
        {
          _id: "question",
          cohortId: "alpha",
          userId: player._id,
          day: 1,
          category: "ACCESS",
          data: {
            question: "Where should I inspect the route response?",
            status: "OPEN",
            createdAt: now.toISOString(),
            assignedTo: "MC",
            replies: [],
          },
        },
        {
          _id: "outside-question",
          cohortId: "other",
          userId: "other-college",
          day: 1,
          category: "ACCESS",
          data: {
            question: "MUST_NOT_LEAK_OTHER_COHORT",
            status: "OPEN",
            createdAt: now.toISOString(),
            replies: [],
          },
        },
      ]);
      const command = await staffHelpSnapshot(cc, {}, now);
      assert.deepEqual(command.counts, {
        pending: 4,
        unassigned: 1,
        overdue: 1,
      });
      assert.equal(command.rows.length, 4);
      assert.equal(command.total, 4);
      assert.equal(command.latestRequestAt, now.toISOString());
      assert.doesNotMatch(
        JSON.stringify(command),
        /MUST_NOT_LEAK_OTHER_COHORT|@pilot.invalid|passwordHash/,
      );
      const guide = await staffHelpSnapshot(mc, {}, now);
      assert.deepEqual(guide.counts, { pending: 2, unassigned: 0, overdue: 1 });
      assert.deepEqual(guide.rows.map((r) => r.id).sort(), [
        "mine",
        "question",
      ]);
      await assert.rejects(
        staffHelpSnapshot({ ...player, role: "CENTRE_COMMAND" }),
        (e) => e.status === 403,
      );
      await assert.rejects(
        staffHelpSnapshot(cc, { view: "bad" }),
        (e) => e.status === 400,
      );
      await assert.rejects(
        staffHelpSnapshot(cc, { page: -1 }),
        (e) => e.status === 400,
      );
      const privateReply =
        "Inspect the API response status, then compare the expected JSON shape in the task.";
      await supportAction(mc, "ticket-response", {
        ticketId: "mine",
        guidance: privateReply,
      });
      await assert.rejects(
        supportAction(otherMC, "ticket-response", {
          ticketId: "mine",
          guidance: privateReply,
        }),
        (e) => e.status === 404,
      );
      let updated = await staffHelpSnapshot(mc, {}, now);
      assert.equal(updated.counts.pending, 1);
      assert.equal(updated.counts.overdue, 0);
      assert.equal(
        updated.rows.find((r) => r.id === "mine").replies[0].text,
        privateReply,
      );
      const playerSupport = await supportSnapshot(player, now);
      assert.ok(
        playerSupport.events.some(
          (e) => e.ticketId === "mine" && e.details.guidance === privateReply,
        ),
      );
      await programAction(
        mc,
        "reply",
        {
          ticketId: "question",
          text: "Use Test runtime to inspect the response and compare it with Required output.",
          resolve: true,
        },
        now,
      );
      updated = await staffHelpSnapshot(mc, {}, now);
      assert.equal(updated.counts.pending, 0);
      assert.equal(
        updated.rows.some((r) => r.id === "question"),
        false,
      );
      const resolved = await staffHelpSnapshot(mc, { view: "resolved" }, now);
      assert.ok(resolved.rows.find((r) => r.id === "question")?.replies.length);
      assert.ok(
        (await programSnapshot(player, now)).tickets.find(
          (t) => t._id === "question",
        ).data.replies.length,
      );
      await models.HelpTicket.updateOne(
        { _id: "mine" },
        { $set: { state: "IN_PROGRESS" } },
      );
      const reopened = await staffHelpSnapshot(mc, {}, now);
      assert.equal(
        reopened.counts.pending,
        1,
        "Reopened work needs attention even when its first response is retained",
      );
      assert.equal(
        reopened.counts.overdue,
        0,
        "The original first-response SLA is not restarted",
      );
      await models.HelpTicket.updateOne(
        { _id: "mine" },
        { $set: { state: "RESPONDED" } },
      );
      await models.HelpTicket.insertMany(
        Array.from({ length: 101 }, (_, i) => ({
          ...base,
          _id: `page-${String(i).padStart(3, "0")}`,
          state: "ASSIGNED",
          assignedTo: mc._id,
          createdAt: new Date(+now + i + 1),
        })),
      );
      const first = await staffHelpSnapshot(mc, {}, now),
        next = await staffHelpSnapshot(mc, { page: 1 }, now);
      assert.equal(first.total, 102);
      assert.equal(first.pages, 2);
      assert.equal(first.counts.pending, 101);
      assert.equal(first.rows.length, 100);
      assert.ok(
        first.rows.every((row) => row.pending),
        "Answered requests must not hide pending work on later pages",
      );
      assert.equal(next.rows.length, 2);
      assert.ok(
        next.rows.every(
          (row) => !first.rows.some((other) => other.key === row.key),
        ),
      );
      await models.User.updateOne({ _id: mc._id }, { $set: { active: false } });
      await assert.rejects(staffHelpSnapshot(mc), (e) => e.status === 403);
    } finally {
      await mongoose.connection.dropDatabase();
      await mongoose.disconnect();
      globalThis.__codewildMongo = null;
    }
  },
);
