import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { connect, models } from "../lib/db.js";
import { pilotFixture } from "./academy-fixture.mjs";
import {
  academyAction,
  recordAcademyInputSignal,
  academyInputSignals,
} from "../lib/academy.js";
import { foundationReference } from "../lib/academy-foundation-project.js";

test(
  "input samples are scoped, bounded and deduplicated without changing drafts, progression or balances",
  {
    skip: !process.env.TEST_MONGODB_URI,
    timeout: 120000,
  },
  async () => {
    const uri = new URL(process.env.TEST_MONGODB_URI);
    uri.pathname = `input_signals_${Date.now()}`;
    process.env.MONGODB_URI = uri.toString();
    await connect();
    try {
      const { cc, mc, cc2, otherMC, gamers, teams } = await pilotFixture(2),
        player = gamers[0],
        teamId = teams[0].id;
      await academyAction(player, { teamId, action: "ENTER_LEVEL", level: 1 });
      const initial = await models.AcademyWork.findOne({
        teamId,
        userId: player._id,
        taskIndex: 0,
      }).lean();
      await academyAction(player, {
        teamId,
        workId: initial._id,
        version: initial.version,
        action: "SAVE_REPAIR",
        files: foundationReference(initial).files,
      });
      const work = await models.AcademyWork.findById(initial._id).lean();
      const snapshot = async () => ({
        player: await models.User.findById(player._id).lean(),
        work: await models.AcademyWork.findById(work._id).lean(),
        enrollment: await models.AcademyEnrollment.findOne({ teamId }).lean(),
        projects: await models.AcademyProject.find({ teamId }).lean(),
        rewards: await models.AcademyReward.find({ teamId }).lean(),
      });
      const before = await snapshot();
      const body = {
        workId: work._id,
        counts: { PASTE_BLOCKED: 2, LARGE_EDIT: 1 },
      };
      const results = await Promise.all(
        Array.from({ length: 4 }, () => recordAcademyInputSignal(player, body)),
      );
      assert.equal(results.filter((result) => result.recorded).length, 1);
      assert.deepEqual(await snapshot(), before);
      for (const reviewer of [cc, cc2, mc]) {
        const review = await academyInputSignals(reviewer, teamId, work._id);
        assert.equal(review.signals.length, 1);
        assert.deepEqual(review.signals[0].counts, body.counts);
        assert.equal(review.signals[0].actor, player.name);
        assert.equal(JSON.stringify(review).includes("files"), false);
      }
      for (const actor of [gamers[1], gamers[5]])
        await assert.rejects(
          recordAcademyInputSignal(actor, body),
          (error) => error.status === 403,
        );
      await assert.rejects(
        recordAcademyInputSignal(cc, body),
        (error) => error.status === 403,
      );
      await assert.rejects(
        academyInputSignals(player, teamId, work._id),
        (error) => error.status === 403,
      );
      await assert.rejects(
        academyInputSignals(otherMC, teamId, work._id),
        (error) => error.status === 403,
      );
      for (const invalid of [
        { ...body, source: "clipboard contents" },
        { workId: work._id, counts: { PASTE_BLOCKED: 101 } },
        { workId: work._id, counts: { extension: "Grammarly" } },
      ])
        await assert.rejects(
          recordAcademyInputSignal(player, invalid),
          (error) => error.status === 400,
        );
      await academyAction(player, {
        teamId,
        action: "SUBMIT",
        workId: work._id,
        version: work.version,
        files: foundationReference(work).files,
        evidence: {
          explanation:
            "I inspected the contract and verified my repair against the required output.",
        },
      });
      const accepted = await snapshot();
      assert.equal(
        (await recordAcademyInputSignal(player, body)).recorded,
        false,
      );
      assert.deepEqual(await snapshot(), accepted);
    } finally {
      await mongoose.disconnect();
    }
  },
);
