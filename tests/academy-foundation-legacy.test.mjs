import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { connect, models } from "../lib/db.js";
import { academyAction } from "../lib/academy.js";
import { pilotFixture } from "./academy-fixture.mjs";
import { pinLegacyAcademy } from "./academy-legacy-fixture.mjs";
test(
  "single-player new crews cover all 25 tasks while existing enrollment files and curriculum remain pinned",
  { skip: !process.env.TEST_MONGODB_URI, timeout: 120000 },
  async () => {
    const uri = new URL(process.env.TEST_MONGODB_URI);
    uri.pathname = `foundation_legacy_${Date.now()}`;
    process.env.MONGODB_URI = uri.toString();
    await connect();
    try {
      const { gamers, teams } = await pilotFixture(2),
        teamId = teams[0].id;
      await pinLegacyAcademy(teamId);
      await academyAction(gamers[0], {
        action: "ENTER_LEVEL",
        teamId,
        level: 1,
      });
      const before = await models.AcademyWork.find({ teamId }).lean();
      await academyAction(gamers[0], {
        action: "ENTER_LEVEL",
        teamId,
        level: 1,
      });
      assert.deepEqual(
        await models.AcademyWork.find({ teamId }).lean(),
        before,
      );
      assert.equal(before.length, 5);
      assert.ok(before.every((w) => w.kind === "REPAIR"));
      await models.User.updateMany(
        { _id: { $in: gamers.slice(6, 10).map((p) => p._id) } },
        { $set: { active: false } },
      );
      await academyAction(gamers[5], {
        action: "ENTER_LEVEL",
        teamId: teams[1].id,
        level: 1,
      });
      const own = await models.AcademyWork.find({ teamId: teams[1].id }).lean();
      assert.equal(own.length, 25);
      assert.ok(own.every((w) => w.userId === gamers[5]._id));
      assert.equal(new Set(own.map((w) => w.assignmentId)).size, 25);
      assert.ok(
        own.every((w) => w.expectedCoreTasks === 25 && w.kind === "FOUNDATION"),
      );
    } finally {
      await mongoose.disconnect();
    }
  },
);
