import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { models, connect, createModels } from "../lib/db.js";
import { sendTeamMessage, teamMessagesSnapshot } from "../lib/team-messages.js";
import { pilotFixture } from "./academy-fixture.mjs";
import { messageGroups } from "../lib/team-message-display.js";
import { runWithCollege } from "../lib/college-context.js";

test(
  "chat: concurrent repeats create one post; scoped CC/MC broadcasts deliver once per team and respect permissions",
  { skip: !process.env.TEST_MONGODB_URI, timeout: 120000 },
  async () => {
    const uri = new URL(process.env.TEST_MONGODB_URI);
    uri.pathname = `/team_chat_${Date.now()}`;
    process.env.MONGODB_URI = uri.toString();
    await connect();
    try {
      const { gamers, cc, mc, otherMC, teams } = await pilotFixture(3);
      await models.Team.updateOne(
        { _id: teams[2].id },
        { $set: { commanderId: otherMC._id } },
      );
      const first = {
        teamId: teams[0].id,
        message: "One player update",
        requestId: "same-request-0001",
      };
      const results = await Promise.all(
        Array.from({ length: 5 }, () => sendTeamMessage(gamers[0], first)),
      );
      assert.equal(results.filter((r) => !r.duplicate).length, 1);
      assert.equal(
        await models.Message.countDocuments({ senderId: gamers[0]._id }),
        1,
      );
      assert.equal(
        await models.MessageDispatch.countDocuments({
          senderId: gamers[0]._id,
        }),
        1,
      );
      await assert.rejects(
        sendTeamMessage(gamers[0], { ...first, message: "Changed payload" }),
        /already used/,
      );
      await sendTeamMessage(gamers[0], {
        ...first,
        requestId: "intentional-second-0001",
      });
      assert.equal(
        await models.Message.countDocuments({ senderId: gamers[0]._id }),
        2,
        "Two intentional identical messages are allowed",
      );
      const legacy = { message: "Old client repeated send" };
      await Promise.all(
        Array.from({ length: 5 }, () => sendTeamMessage(gamers[0], legacy)),
      );
      assert.equal(
        await models.Message.countDocuments({ message: legacy.message }),
        1,
      );
      await assert.rejects(
        sendTeamMessage(gamers[0], {
          message: "Wrong audience",
          audience: "ALL",
        }),
        /own team/,
      );
      await assert.rejects(
        teamMessagesSnapshot(gamers[0], { teamId: teams[1].id }),
        /own team/,
      );
      await assert.rejects(
        sendTeamMessage(mc, { teamId: teams[2].id, message: "Forbidden" }),
        /scope/,
      );
      await assert.rejects(
        teamMessagesSnapshot(mc, { teamId: teams[2].id }),
        /scope/,
      );
      const fromCC = await sendTeamMessage(cc, {
        audience: "ALL",
        message: "College-wide update",
        requestId: "cc-broadcast-0001",
      });
      assert.equal(fromCC.delivered, 3);
      const fromMC = await sendTeamMessage(mc, {
        audience: "ALL",
        message: "Assigned teams update",
        requestId: "mc-broadcast-0001",
      });
      assert.equal(fromMC.delivered, 2);
      const privatePost = await sendTeamMessage(cc, {
        teamId: teams[0].id,
        message: "Team one only",
        requestId: "cc-private-0001",
      });
      assert.equal(privatePost.delivered, 1);
      const viewer0 = await teamMessagesSnapshot(gamers[0]),
        viewer1 = await teamMessagesSnapshot(gamers[5]),
        viewer2 = await teamMessagesSnapshot(gamers[10]);
      assert.equal(
        viewer0.messages.filter((m) => m.broadcastId === fromCC.broadcastId)
          .length,
        1,
      );
      assert.equal(
        viewer1.messages.some((m) => m.message === "Team one only"),
        false,
      );
      assert.equal(
        viewer2.messages.some((m) => m.message === "Assigned teams update"),
        false,
      );
      assert.equal(
        viewer2.messages.some((m) => m.message === "College-wide update"),
        true,
      );
      const mcView = await teamMessagesSnapshot(mc, { audience: "ALL" });
      assert.equal(mcView.teams.length, 2);
      assert.ok(mcView.messages.every((m) => m.teamId !== teams[2].id));
      const ccView = await teamMessagesSnapshot(cc, { audience: "ALL" });
      assert.equal(
        messageGroups(ccView.messages, true).filter(
          (m) => m.broadcastId === fromCC.broadcastId,
        ).length,
        1,
      );
      const retryAll = await sendTeamMessage(cc, {
        audience: "ALL",
        message: "College-wide update",
        requestId: "cc-broadcast-0001",
      });
      assert.equal(retryAll.duplicate, true);
      assert.equal(
        await models.Message.countDocuments({
          broadcastId: fromCC.broadcastId,
        }),
        3,
      );
      // New recipients never get retroactive delivery on an ambiguous resend.
      await models.Team.create({
        _id: "new-team",
        cohortId: "alpha",
        name: "New team",
        code: "NEW",
      });
      await sendTeamMessage(cc, {
        audience: "ALL",
        message: "College-wide update",
        requestId: "cc-broadcast-0001",
      });
      assert.equal(
        await models.Message.countDocuments({ teamId: "new-team" }),
        0,
      );
      await assert.rejects(
        teamMessagesSnapshot(cc, { teamId: "other-team" }),
        /scope/,
      );
      await models.User.create({
        _id: "other-cc",
        name: "Other cohort",
        email: "othercc@example.test",
        role: "CENTRE_COMMAND",
        cohortId: "other",
      });
      assert.equal(
        (await teamMessagesSnapshot({ _id: "other-cc" }, { audience: "ALL" }))
          .messages.length,
        0,
      );
      await models.User.updateOne(
        { _id: mc._id },
        { $set: { permissions: ["reports:read"] } },
      );
      await models.User.create({
        _id: "unassigned-mc",
        name: "Unassigned MC",
        email: "unassigned@example.test",
        role: "MISSION_COMMANDER",
        cohortId: "alpha",
      });
      const empty = await teamMessagesSnapshot(
        { _id: "unassigned-mc" },
        { audience: "ALL" },
      );
      assert.equal(empty.canSend, false);
      assert.equal(empty.teams.length, 0);
      assert.equal(
        (await teamMessagesSnapshot(mc, { audience: "ALL" })).canSend,
        false,
      );
      await assert.rejects(
        sendTeamMessage(mc, {
          audience: "ALL",
          message: "No write permission",
        }),
        /permissions/,
      );
      await assert.rejects(
        sendTeamMessage(cc, {
          audience: "ALL",
          message: " ",
          requestId: "invalid-payload-001",
        }),
        /Write a message/,
      );
      await assert.rejects(
        sendTeamMessage(cc, { audience: "ALL", message: "x".repeat(2001) }),
        /2,000/,
      );
      await assert.rejects(
        sendTeamMessage(cc, {
          audience: "ALL",
          message: "Staff cannot raise blockers",
          isBlocker: true,
        }),
        /Only players/,
      );
      await models.User.updateOne(
        { _id: gamers[0]._id },
        { $set: { active: false } },
      );
      await assert.rejects(sendTeamMessage(gamers[0], first), /sign in/);
      // Broadcast rate limits count logical sends, not the three delivery copies.
      await models.Team.updateMany(
        { _id: { $in: teams.map((t) => t.id) } },
        { $set: { commanderId: otherMC._id } },
      );
      for (let i = 0; i < 20; i++)
        await sendTeamMessage(otherMC, {
          audience: "ALL",
          message: `Rate-test ${i}`,
          requestId: `rate-request-${i}`,
        });
      await assert.rejects(
        sendTeamMessage(otherMC, {
          audience: "ALL",
          message: "Rate limited",
          requestId: "rate-over-limit",
        }),
        (e) => e.status === 429,
      );
      // Older history is scoped and paginated without losing timestamp ties.
      await models.Message.insertMany(
        Array.from({ length: 105 }, (_, i) => ({
          _id: `history-${String(i).padStart(3, "0")}`,
          cohortId: "alpha",
          teamId: teams[0].id,
          senderId: cc._id,
          senderName: cc.name,
          message: `History ${i}`,
          createdAt: new Date("2026-01-01T00:00:00Z"),
        })),
      );
      const page = await teamMessagesSnapshot(cc, { teamId: teams[0].id });
      assert.equal(page.messages.length, 100);
      assert.ok(page.nextCursor);
      const older = await teamMessagesSnapshot(cc, {
        teamId: teams[0].id,
        before: page.nextCursor,
      });
      assert.equal(
        new Set([...page.messages, ...older.messages].map((m) => m._id)).size,
        page.messages.length + older.messages.length,
      );
      await assert.rejects(
        teamMessagesSnapshot(cc, { teamId: teams[0].id, before: "invalid" }),
        /cursor/,
      );
    } finally {
      await mongoose.connection.dropDatabase();
      await mongoose.disconnect();
      globalThis.__codewildMongo = null;
    }
  },
);

test(
  "identical chat IDs and request keys remain isolated across college databases",
  { skip: !process.env.TEST_MONGODB_URI, timeout: 60000 },
  async () => {
    const connections = [];
    try {
      const contexts = [];
      for (const suffix of ["first", "second"]) {
        const connection = await mongoose
          .createConnection(process.env.TEST_MONGODB_URI, {
            dbName: `chat_college_${suffix}_${Date.now()}`,
          })
          .asPromise();
        connections.push(connection);
        const scoped = createModels(connection);
        await scoped.Cohort.create({
          _id: "alpha",
          name: suffix,
          college: suffix,
          startDate: "2026-12-01",
        });
        await scoped.Team.create({
          _id: "same-team",
          cohortId: "alpha",
          name: suffix,
          code: suffix,
        });
        await scoped.User.create({
          _id: "same-cc",
          name: suffix,
          email: `${suffix}@example.test`,
          cohortId: "alpha",
          role: "CENTRE_COMMAND",
        });
        contexts.push({
          college: { _id: suffix, dbName: connection.name },
          connection,
          models: scoped,
        });
      }
      await Promise.all(
        contexts.map((context, i) =>
          runWithCollege(context, () =>
            sendTeamMessage(
              { _id: "same-cc" },
              {
                audience: "ALL",
                message: `Private ${i}`,
                requestId: "same-request-key",
              },
            ),
          ),
        ),
      );
      for (const [i, context] of contexts.entries())
        await runWithCollege(context, async () => {
          const view = await teamMessagesSnapshot(
            { _id: "same-cc" },
            { audience: "ALL" },
          );
          assert.equal(view.messages.length, 1);
          assert.equal(view.messages[0].message, `Private ${i}`);
        });
    } finally {
      for (const connection of connections) {
        await connection.dropDatabase();
        await connection.close();
      }
    }
  },
);
