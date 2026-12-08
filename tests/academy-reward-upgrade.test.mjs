import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { models, connect, transaction } from "../lib/db.js";
import { pilotFixture } from "./academy-fixture.mjs";
import {
  academyRewardUpgrade,
  ACADEMY_REWARD_VERSION,
  LEGACY_ACADEMY_REWARD_VERSION,
} from "../lib/academy-rewards.js";
import { upgradeLegacyAcademyReward } from "../lib/academy-rewards-store.js";
import { academyAction, academySnapshot } from "../lib/academy.js";

test("the increased schedule credits only the shortfall against the original payment and uses the CC grade", () => {
  const old = {
    level: 1,
    rewardVersion: LEGACY_ACADEMY_REWARD_VERSION,
    paidAttempts: [0],
    historical: false,
  };
  assert.deepEqual(academyRewardUpgrade(old, 3, { xp: 180, trophies: 36 }), {
    xp: 720,
    trophies: 144,
    target: { xp: 900, trophies: 180 },
  });
  assert.deepEqual(academyRewardUpgrade(old, 2, { xp: 180, trophies: 36 }), {
    xp: 570,
    trophies: 114,
    target: { xp: 750, trophies: 150 },
  });
  assert.equal(
    academyRewardUpgrade({ ...old, rewardVersion: ACADEMY_REWARD_VERSION }, 3, {
      xp: 180,
      trophies: 36,
    }),
    null,
  );
  assert.equal(
    academyRewardUpgrade({ ...old, historical: true }, 3, {
      xp: 180,
      trophies: 36,
    }),
    null,
  );
  assert.equal(academyRewardUpgrade(old, 3, null), null);
});

test(
  "a legacy reward upgrade is atomic, preserves earlier receipts, and pays once under concurrent settlement",
  { skip: !process.env.TEST_MONGODB_URI, timeout: 120000 },
  async () => {
    const uri = new URL(process.env.TEST_MONGODB_URI);
    uri.pathname = `reward_upgrade_${Date.now()}`;
    process.env.MONGODB_URI = uri.toString();
    await connect();
    try {
      const { gamers, cc, teams, otherMC } = await pilotFixture(1),
        player = gamers[0],
        teamId = teams[0].id,
        enrollmentId = `academy:${teamId}`;
      await academyAction(player, { teamId, action: "ENTER_LEVEL", level: 1 });
      await models.User.updateOne(
        { _id: player._id },
        { $set: { xp: 1000, trophies: 100, active: true } },
      );
      const account = {
        _id: JSON.stringify([enrollmentId, player._id, 1]),
        enrollmentId,
        teamId,
        userId: player._id,
        level: 1,
        bestStars: 3,
        latestAttempt: 0,
        paidAttempts: [0],
        creditedXp: 180,
        creditedTrophies: 36,
        historical: false,
        rewardVersion: LEGACY_ACADEMY_REWARD_VERSION,
      };
      await models.AcademyReward.create(account);
      await models.AcademyEvent.create({
        _id: "old-credit",
        enrollmentId,
        teamId,
        actorId: player._id,
        kind: "LEVEL_REWARD",
        createdAt: new Date(),
        details: {
          userId: player._id,
          level: 1,
          attempt: 0,
          xp: 180,
          trophies: 36,
          rewardVersion: LEGACY_ACADEMY_REWARD_VERSION,
        },
      });
      const works = Array.from({ length: 5 }, (_, i) => ({
        _id: `w${i}`,
        userId: player._id,
        level: 1,
        state: "ACCEPTED",
        staffApprovalRequired: true,
        levelReview: { decision: "ACCEPT", stars: 2 },
      }));
      const a = { id: enrollmentId, team: { _id: teamId }, u: cc };
      const settle = () =>
        transaction(async (session) =>
          upgradeLegacyAcademyReward(
            a,
            await models.AcademyReward.findById(account._id)
              .session(session)
              .lean(),
            works,
            session,
            new Date(),
          ),
        );
      const results = await Promise.all([settle(), settle()]);
      assert.equal(results.filter(Boolean).length, 1);
      const balance = await models.User.findById(player._id).lean();
      assert.equal(balance.xp, 1570);
      assert.equal(balance.trophies, 214);
      const changed = await models.AcademyReward.findById(account._id).lean();
      assert.equal(changed.creditedXp, 750);
      assert.equal(changed.creditedTrophies, 150);
      assert.equal(changed.rewardVersion, ACADEMY_REWARD_VERSION);
      assert.equal(changed.bestStars, 2);
      assert.deepEqual(changed.paidAttempts, [0]);
      assert.equal(await settle(), null);
      assert.equal(
        await models.AcademyEvent.countDocuments({ kind: "LEVEL_REWARD" }),
        2,
      );
      const old = await models.AcademyEvent.findById("old-credit").lean();
      assert.equal(old.details.xp, 180);
      const adjustment = await models.AcademyEvent.findOne({
        "details.adjustment": true,
      }).lean();
      assert.equal(adjustment.details.xp, 570);
      assert.equal(adjustment.details.trophies, 114);
      const second = gamers[1],
        secondAccount = {
          ...account,
          _id: JSON.stringify([enrollmentId, second._id, 1]),
          userId: second._id,
        };
      await models.AcademyReward.create(secondAccount);
      await models.User.updateOne(
        { _id: second._id },
        { $set: { xp: 1000, trophies: 100 } },
      );
      await models.AcademyEvent.create({
        _id: "second-old-credit",
        enrollmentId,
        teamId,
        actorId: second._id,
        kind: "LEVEL_REWARD",
        createdAt: new Date(),
        details: {
          userId: second._id,
          level: 1,
          attempt: 0,
          xp: 180,
          trophies: 36,
          rewardVersion: LEGACY_ACADEMY_REWARD_VERSION,
        },
      });
      let stored = await models.AcademyWork.find({
        enrollmentId,
        userId: second._id,
        level: 1,
        archivedAt: { $exists: false },
      }).lean();
      const request = {
        teamId,
        action: "SETTLE_REWARD_INCREASE",
        userId: second._id,
        level: 1,
        workVersions: Object.fromEntries(
          stored.map((w) => [w._id, w.version || 0]),
        ),
      };
      await assert.rejects(academyAction(cc, request), /approval is required/);
      await models.AcademyWork.updateMany(
        { enrollmentId, userId: second._id, level: 1 },
        {
          $set: {
            state: "ACCEPTED",
            levelReview: { decision: "ACCEPT", stars: 3 },
          },
        },
      );
      await assert.rejects(
        academyAction(second, request),
        (e) => e.status === 403,
      );
      await assert.rejects(
        academyAction(otherMC, request),
        (e) => e.status === 403,
      );
      const applied = await academyAction(cc, request);
      assert.deepEqual(applied.reward, { xp: 720, trophies: 144 });
      assert.equal((await academyAction(cc, request)).reward, null);
      const secondBalance = await models.User.findById(second._id).lean();
      assert.equal(secondBalance.xp, 1720);
      assert.equal(secondBalance.trophies, 244);
      const receiptSnapshot = await academySnapshot(second, teamId);
      assert.equal(receiptSnapshot.rewardReceipts[0].details.adjustment, true);
      assert.equal(receiptSnapshot.rewardReceipts[0].details.xp, 720);
    } finally {
      await mongoose.disconnect();
    }
  },
);
