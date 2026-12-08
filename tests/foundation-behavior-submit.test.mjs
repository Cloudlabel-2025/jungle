import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { connect, models } from "../lib/db.js";
import { pilotFixture } from "./academy-fixture.mjs";
import { academyAction } from "../lib/academy.js";
import { foundationReference } from "../lib/academy-foundation-project.js";

test(
  "a valid non-reference repair passes Check and Submit without resetting teammates or saved work",
  { skip: !process.env.TEST_MONGODB_URI, timeout: 120000 },
  async () => {
    const uri = new URL(process.env.TEST_MONGODB_URI);
    uri.pathname = `behavior_submit_${Date.now()}`;
    process.env.MONGODB_URI = uri.toString();
    await connect();
    try {
      const { gamers, teams } = await pilotFixture(1),
        teamId = teams[0].id;
      await academyAction(gamers[0], {
        action: "ENTER_LEVEL",
        teamId,
        level: 1,
      });
      const works = await models.AcademyWork.find({ teamId }).lean();
      const work = works.find(
        (w) =>
          w.taskIndex === 0 &&
          foundationReference(w).task.source.startsWith(
            "export default function solve(input)",
          ),
      );
      assert.ok(work, "a function task is available in the first round");
      const gamer = gamers.find((g) => g._id === work.userId),
        reference = foundationReference(work);
      const files = {
        ...reference.files,
        [reference.task.file]: reference.task.source.replace(
          "export default function solve(input)",
          "export default (input)=>",
        ),
      };
      const peerBefore = await models.AcademyWork.find({
        _id: { $ne: work._id },
        teamId,
      })
        .sort({ _id: 1 })
        .lean();
      const run = await academyAction(gamer, {
        action: "RUN_REPAIR",
        teamId,
        workId: work._id,
        version: work.version,
        files,
      });
      assert.equal(run.work.result.passed, true);
      const saved = await models.AcademyWork.findById(work._id).lean();
      assert.deepEqual(saved.projectFiles, files);
      await academyAction(gamer, {
        action: "SUBMIT",
        teamId,
        workId: work._id,
        version: saved.version,
        files,
        evidence: {
          explanation:
            "I preserved the original document and filled only null or absent default fields.",
        },
      });
      const accepted = await models.AcademyWork.findById(work._id).lean();
      assert.equal(accepted.state, "ACCEPTED");
      assert.equal(accepted.staffApprovalRequired, true);
      assert.equal(
        accepted.review.stars,
        undefined,
        "Automatic checks must leave stars to the overall staff review",
      );
      assert.equal(accepted.levelReview?.decision, undefined);
      assert.deepEqual(accepted.projectFiles, files);
      const peerAfter = await models.AcademyWork.find({
        _id: { $ne: work._id },
        teamId,
      })
        .sort({ _id: 1 })
        .lean();
      assert.deepEqual(peerAfter, peerBefore);
    } finally {
      await mongoose.disconnect();
    }
  },
);
