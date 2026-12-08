import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import {
  academyReward,
  academyPersonalResult,
  academyPayoutVersion,
  ACADEMY_REWARD_VERSION,
  LEGACY_ACADEMY_REWARD_VERSION,
} from "../lib/academy-rewards.js";
import { academyLevelResult } from "../lib/academy-results.js";
import { connect, models } from "../lib/db.js";
import { transaction } from "../lib/db.js";
import { creditAcademyReward } from "../lib/academy-rewards-store.js";
import { academyAction, academySnapshot } from "../lib/academy.js";
import { referencePuzzle } from "../lib/academy-puzzles.js";
import { pilotFixture } from "./academy-fixture.mjs";
import { pinLegacyAcademy } from "./academy-legacy-fixture.mjs";
import { levelReward } from "../lib/week-one-level-rules.js";
import { approveFixtureLevel } from "./academy-review-fixture.mjs";

test("multi-day Phase 2 rewards grow by level and stars, with reduced retries and bounded trophy improvement", () => {
  for (let level = 1; level <= 5; level++)
    for (let stars = 1; stars <= 3; stars++) {
      const old = levelReward(stars, level),
        next = academyReward(stars, level);
      assert.ok(next.xp >= old.xp * 3);
      assert.ok(next.trophies >= old.trophies * 5);
    }
  assert.deepEqual(academyReward(1, 1), { xp: 450, trophies: 90 });
  assert.deepEqual(academyReward(2, 5), { xp: 2000, trophies: 400 });
  assert.deepEqual(academyReward(3, 10), { xp: 6000, trophies: 1200 });
  assert.deepEqual(academyReward(3, 5, true, 2), { xp: 600, trophies: 3 });
  assert.deepEqual(academyReward(2, 5, true, 2), { xp: 500, trophies: 0 });
  assert.deepEqual(academyReward(1, 5, true, 3), { xp: 300, trophies: 0 });
  assert.deepEqual(academyReward(3, 11), { xp: 0, trophies: 0 });
});

test("paid legacy levels retain their retry baseline while unpaid approvals adopt the new schedule", () => {
  assert.equal(
    academyPayoutVersion(undefined, true),
    LEGACY_ACADEMY_REWARD_VERSION,
  );
  assert.equal(academyPayoutVersion(undefined, false), ACADEMY_REWARD_VERSION);
  assert.equal(
    academyPayoutVersion({
      paidAttempts: [],
      rewardVersion: LEGACY_ACADEMY_REWARD_VERSION,
    }),
    ACADEMY_REWARD_VERSION,
  );
  assert.equal(
    academyPayoutVersion({
      paidAttempts: [0],
      rewardVersion: LEGACY_ACADEMY_REWARD_VERSION,
    }),
    LEGACY_ACADEMY_REWARD_VERSION,
  );
  assert.equal(
    academyPayoutVersion({
      paidAttempts: [0],
      rewardVersion: ACADEMY_REWARD_VERSION,
    }),
    ACADEMY_REWARD_VERSION,
  );
  assert.equal(
    academyPayoutVersion({ paidAttempts: [0] }),
    LEGACY_ACADEMY_REWARD_VERSION,
  );
  assert.deepEqual(
    academyReward(3, 1, true, 3, LEGACY_ACADEMY_REWARD_VERSION),
    { xp: 45, trophies: 0 },
  );
  for (let level = 1; level <= 10; level++)
    for (let stars = 1; stars <= 3; stars++) {
      const first = academyReward(stars, level),
        retry = academyReward(stars, level, true, 0);
      assert.ok(Number.isInteger(first.xp) && Number.isInteger(first.trophies));
      assert.equal(retry.xp, Math.floor(first.xp * 0.25));
      assert.equal(retry.trophies, 3);
      assert.equal(academyReward(stars, level, true, stars).trophies, 0);
      if (stars > 1) assert.ok(first.xp > academyReward(stars - 1, level).xp);
      if (level > 1) assert.ok(first.xp > academyReward(stars, level - 1).xp);
    }
  for (const [stars, level] of [
    [0, 1],
    [4, 1],
    [2, 0],
    [2, 11],
    [1.5, 1],
    [3, NaN],
  ])
    assert.deepEqual(academyReward(stars, level), { xp: 0, trophies: 0 });
  assert.deepEqual(academyReward(3, 1, false, 0, "unknown-policy"), {
    xp: 0,
    trophies: 0,
  });
});
test("rewards require all personal tasks for that attempt, without reopening team clearance", () => {
  const rows = Array.from({ length: 5 }, (_, slot) => ({
    _id: `w${slot}`,
    core: true,
    level: 1,
    userId: "p",
    state: "ACCEPTED",
    review: { stars: 2 },
  }));
  const replay = {
    ...rows[0],
    _id: "retry",
    core: false,
    retryAttempt: 1,
    retryOf: "w0",
    state: "WORKING",
    review: undefined,
  };
  assert.deepEqual(academyPersonalResult([...rows, replay], 1, "p"), {
    complete: true,
    approved: true,
    approvalPending: false,
    stars: 2,
  });
  assert.equal(
    academyPersonalResult([...rows, replay], 1, "p", 1).complete,
    false,
  );
  assert.equal(academyLevelResult([...rows, replay], 1).complete, true);
  replay.state = "ACCEPTED";
  replay.review = { stars: 3 };
  assert.equal(academyPersonalResult([...rows, replay], 1, "p", 1).stars, 3);
  assert.equal(academyLevelResult([...rows, replay], 1).complete, true);
});

test(
  "atomic Phase 2 rewards, retries and legacy completions preserve balances, source, unlocks and ownership",
  { skip: !process.env.TEST_MONGODB_URI, timeout: 120000 },
  async () => {
    const uri = new URL(process.env.TEST_MONGODB_URI);
    uri.pathname = `academy_rewards_${Date.now()}`;
    process.env.MONGODB_URI = uri.toString();
    await connect();
    try {
      const { gamers, teams, mc, otherMC } = await pilotFixture(1),
        player = gamers[0],
        teamId = teams[0].id;
      await models.User.updateMany(
        { _id: { $in: gamers.slice(1).map((p) => p._id) } },
        { $set: { active: false } },
      );
      await models.User.updateOne(
        { _id: player._id },
        { $set: { xp: 200, trophies: 50, energy: 3, hp: 5 } },
      );
      const act = (actor, action, body = {}) =>
        academyAction(actor, { action, teamId, ...body });
      const submit = async (work) => {
        const ref = referencePuzzle(work.level, work.slot);
        return act(player, "SUBMIT", {
          workId: work._id,
          version: work.version,
          answers: Object.fromEntries(work.gaps.map((i) => [i, ref.lines[i]])),
          evidence: {
            explanation:
              "The repaired input and output now match the required structure and behaviour.",
          },
        });
      };
      await pinLegacyAcademy(teamId);
      await act(player, "ENTER_LEVEL", { level: 1 });
      const originals = await models.AcademyWork.find({
        level: 1,
        core: true,
      }).lean();
      assert.equal(originals.length, 5);
      for (const work of originals.slice(0, 4))
        assert.equal((await submit(work)).reward, null);
      assert.equal((await models.User.findById(player._id)).xp, 200);
      await models.AcademyReward.updateOne(
        { enrollmentId: `academy:${teamId}`, userId: player._id, level: 1 },
        { $set: { rewardVersion: LEGACY_ACADEMY_REWARD_VERSION } },
      );
      const last = await submit(originals[4]);
      assert.equal(last.reward, null);
      assert.deepEqual((await approveFixtureLevel(mc, teamId, 1))[0].reward, {
        xp: 900,
        trophies: 180,
      });
      assert.equal(
        (await models.AcademyReward.findOne({ userId: player._id, level: 1 }))
          .rewardVersion,
        ACADEMY_REWARD_VERSION,
      );
      assert.equal(
        (await models.AcademyEvent.findOne({ kind: "LEVEL_REWARD" })).details
          .rewardVersion,
        ACADEMY_REWARD_VERSION,
      );
      await assert.rejects(submit(originals[4]), (e) => e.status === 409);
      assert.equal(
        await models.AcademyEvent.countDocuments({ kind: "LEVEL_REWARD" }),
        1,
      );
      let snapshot = await academySnapshot(player);
      assert.equal(snapshot.levels[1].unlocked, true);
      const frozen = JSON.stringify(
        await models.AcademyWork.find({ core: true }).sort({ _id: 1 }).lean(),
      );
      const retryRequest = { level: 1, version: snapshot.enrollmentVersion };
      await models.User.updateOne({ _id: player._id }, { $set: { energy: 1 } });
      await assert.rejects(
        act(mc, "RETRY_LEVEL", retryRequest),
        (e) => e.status === 403,
      );
      const concurrent = await Promise.allSettled([
        act(player, "RETRY_LEVEL", retryRequest),
        act(player, "RETRY_LEVEL", retryRequest),
      ]);
      assert.equal(
        concurrent.filter((row) => row.status === "fulfilled").length,
        1,
      );
      assert.equal((await models.User.findById(player._id)).energy, 3);
      assert.equal((await models.User.findById(player._id)).hp, 4);
      const retryCharge = await models.Energy.findOne({
        userId: player._id,
      }).lean();
      assert.equal(retryCharge.lifeChange, -1);
      assert.equal(retryCharge.energyResult, 3);
      const copies = await models.AcademyWork.find({ retryAttempt: 1 }).lean();
      assert.equal(copies.length, 5);
      snapshot = await academySnapshot(player);
      assert.ok(snapshot.levels[0].complete && snapshot.levels[1].unlocked);
      await assert.rejects(
        act(player, "RETRY_LEVEL", {
          level: 1,
          version: snapshot.enrollmentVersion,
        }),
        (e) => e.status === 409,
      );
      for (const work of copies.slice(0, 4)) await submit(work);
      assert.equal((await submit(copies[4])).reward, null);
      assert.deepEqual(
        (await approveFixtureLevel(mc, teamId, 1, 3, 1))[0].reward,
        {
          xp: 225,
          trophies: 0,
        },
      );
      assert.equal(
        JSON.stringify(
          await models.AcademyWork.find({ core: true }).sort({ _id: 1 }).lean(),
        ),
        frozen,
      );
      let balance = await models.User.findById(player._id).lean();
      assert.equal(balance.xp, 1325);
      assert.equal(balance.trophies, 230);
      // A prior completion is acknowledged without minting a second initial award.
      await act(player, "ENTER_LEVEL", { level: 2 });
      await models.AcademyWork.updateMany(
        { level: 2 },
        {
          $set: {
            state: "ACCEPTED",
            review: { decision: "ACCEPT", stars: 2, checks: [true] },
            staffApprovalRequired: false,
          },
        },
      );
      snapshot = await academySnapshot(player);
      await act(player, "RETRY_LEVEL", {
        level: 2,
        version: snapshot.enrollmentVersion,
      });
      const previous = JSON.stringify(
        await models.AcademyWork.find({ level: 2, core: true })
          .sort({ _id: 1 })
          .lean(),
      );
      const second = await models.AcademyWork.find({
        level: 2,
        retryAttempt: 1,
      }).lean();
      await assert.rejects(
        act(otherMC, "REVIEW", {
          workId: second[0]._id,
          version: 0,
          decision: "ACCEPT",
          stars: 3,
          checks: [true],
          reason: "Outside reviewer cannot award rewards.",
        }),
        (e) => e.status === 403,
      );
      for (const work of second.slice(0, 4)) await submit(work);
      assert.equal((await submit(second[4])).reward, null);
      assert.deepEqual(
        (await approveFixtureLevel(mc, teamId, 2, 3, 1))[0].reward,
        {
          xp: 90,
          trophies: 3,
        },
      );
      assert.equal(
        JSON.stringify(
          await models.AcademyWork.find({ level: 2, core: true })
            .sort({ _id: 1 })
            .lean(),
        ),
        previous,
      );
      snapshot = await academySnapshot(player);
      assert.ok(snapshot.levels[1].complete && snapshot.levels[2].unlocked);
      assert.equal(snapshot.levels[1].stars, 3);
      const historical = snapshot.rewards.find((row) => row.level === 2);
      assert.equal(historical.historical, true);
      assert.equal(historical.rewardVersion, LEGACY_ACADEMY_REWARD_VERSION);
      assert.equal(historical.creditedTrophies, 3);
      assert.deepEqual(historical.paidAttempts, [0, 1]);
      balance = await models.User.findById(player._id).lean();
      const target = snapshot.works.find(
        (w) => w.level === 2 && w.retryAttempt === 1,
      );
      await assert.rejects(
        act(mc, "RATE_RESULT", {
          workId: target._id,
          version: target.version,
          stars: 2,
          reason:
            "Staff correction records evidence without duplicating a paid reward.",
        }),
        /overall level review/,
      );
      const after = await models.User.findById(player._id).lean();
      assert.equal(after.xp, balance.xp);
      assert.equal(after.trophies, balance.trophies);
      await models.User.updateOne({ _id: player._id }, { $set: { energy: 0 } });
      snapshot = await academySnapshot(player);
      await assert.rejects(
        act(player, "RETRY_LEVEL", {
          level: 1,
          version: snapshot.enrollmentVersion,
        }),
        (e) => e.status === 409,
      );
      assert.equal(await models.Energy.countDocuments(), 2);
      // An already-paid v1 level keeps its smaller retry even after v2 ships.
      const legacyUser = gamers[1],
        enrollmentId = `academy:${teamId}`;
      await models.User.updateOne(
        { _id: legacyUser._id },
        { $set: { active: true, xp: 200, trophies: 50 } },
      );
      const legacyAccount = {
        _id: JSON.stringify([enrollmentId, legacyUser._id, 1]),
        enrollmentId,
        teamId,
        userId: legacyUser._id,
        level: 1,
        bestStars: 2,
        latestAttempt: 1,
        paidAttempts: [0],
        creditedXp: 150,
        creditedTrophies: 30,
        rewardVersion: LEGACY_ACADEMY_REWARD_VERSION,
      };
      await models.AcademyReward.create(legacyAccount);
      const retryEvidence = Array.from({ length: 5 }, (_, i) => ({
        _id: `legacy-retry-${i}`,
        level: 1,
        userId: legacyUser._id,
        retryAttempt: 1,
        state: "ACCEPTED",
        review: { stars: 3 },
      }));
      const reward = await transaction(async (session) =>
        creditAcademyReward(
          { id: enrollmentId, team: { _id: teamId }, u: mc },
          await models.AcademyReward.findById(legacyAccount._id)
            .session(session)
            .lean(),
          retryEvidence,
          1,
          session,
          new Date(),
        ),
      );
      assert.deepEqual(reward, { xp: 45, trophies: 3 });
      const preserved = await models.AcademyReward.findById(
        legacyAccount._id,
      ).lean();
      assert.equal(preserved.rewardVersion, LEGACY_ACADEMY_REWARD_VERSION);
      assert.equal(preserved.creditedXp, 195);
      assert.equal(preserved.creditedTrophies, 33);
      const paidBalance = await models.User.findById(legacyUser._id).lean();
      assert.equal(paidBalance.xp, 245);
      assert.equal(paidBalance.trophies, 53);
      assert.equal(
        await transaction(async (session) =>
          creditAcademyReward(
            { id: enrollmentId, team: { _id: teamId }, u: mc },
            preserved,
            retryEvidence,
            1,
            session,
            new Date(),
          ),
        ),
        null,
      );
    } finally {
      await mongoose.disconnect();
    }
  },
);
