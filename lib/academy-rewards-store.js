import { randomUUID } from "node:crypto";
import { models } from "./db.js";
import {
  academyPersonalResult,
  academyReward,
  ACADEMY_REWARD_VERSION,
  LEGACY_ACADEMY_REWARD_VERSION,
  academyPayoutVersion,
  academyRewardUpgrade,
} from "./academy-rewards.js";

export async function academyRewardAccount(a, userId, level, works, session) {
  const id = JSON.stringify([a.id, userId, level]);
  let record = await models.AcademyReward.findById(id).session(session).lean();
  if (!record) {
    const historical = academyPersonalResult(works, level, userId);
    record = {
      _id: id,
      enrollmentId: a.id,
      teamId: a.team._id,
      userId,
      level,
      bestStars: historical.stars,
      latestAttempt: 0,
      paidAttempts: historical.approved ? [0] : [],
      creditedXp: 0,
      creditedTrophies: 0,
      historical: historical.approved,
      rewardVersion: historical.approved
        ? LEGACY_ACADEMY_REWARD_VERSION
        : ACADEMY_REWARD_VERSION,
    };
    await models.AcademyReward.create([record], { session });
  }
  return record;
}
export async function creditAcademyReward(
  a,
  record,
  works,
  attempt,
  session,
  now,
) {
  if (attempt === 0 && record.paidAttempts.includes(0))
    return upgradeLegacyAcademyReward(a, record, works, session, now);
  if (record.paidAttempts.includes(attempt) || attempt > record.latestAttempt)
    return null;
  const result = academyPersonalResult(
    works,
    record.level,
    record.userId,
    attempt,
  );
  if (!result.complete || !result.stars) return null;
  const version = academyPayoutVersion(record);
  const reward = academyReward(
    result.stars,
    record.level,
    attempt > 0,
    record.bestStars,
    version,
  );
  const player = await models.User.findById(record.userId).session(session);
  if (!player || player.active === false) return null;
  player.xp = (player.xp || 0) + reward.xp;
  player.trophies = (player.trophies || 0) + reward.trophies;
  await player.save({ session });
  record.bestStars = Math.max(record.bestStars, result.stars);
  record.paidAttempts.push(attempt);
  record.creditedXp += reward.xp;
  record.creditedTrophies += reward.trophies;
  record.rewardVersion = version;
  await models.AcademyReward.replaceOne({ _id: record._id }, record, {
    session,
  });
  await models.AcademyEvent.create(
    [
      {
        _id: randomUUID(),
        enrollmentId: a.id,
        teamId: a.team._id,
        actorId: a.u._id,
        kind: "LEVEL_REWARD",
        details: {
          ...reward,
          userId: record.userId,
          level: record.level,
          attempt,
          stars: result.stars,
          rewardVersion: version,
        },
        createdAt: now,
      },
    ],
    { session },
  );
  return reward;
}

// Settle only the increase after an actual staff grade. Old credit events remain
// intact, and retry payments are never subtracted from the first-level top-up.
export async function upgradeLegacyAcademyReward(
  a,
  record,
  works,
  session,
  now,
) {
  if (
    ![undefined, null, LEGACY_ACADEMY_REWARD_VERSION].includes(
      record.rewardVersion,
    ) ||
    record.historical ||
    !record.paidAttempts?.includes(0)
  )
    return null;
  const originals = works.filter(
    (w) =>
      !w.archivedAt &&
      !w.retryAttempt &&
      w.userId === record.userId &&
      w.level === record.level,
  );
  if (
    !originals.length ||
    !originals.every(
      (w) => w.state === "ACCEPTED" && w.levelReview?.decision === "ACCEPT",
    )
  )
    return null;
  const result = academyPersonalResult(works, record.level, record.userId, 0);
  if (!result.approved || !result.stars) return null;
  const originalReceipt = await models.AcademyEvent.findOne({
    enrollmentId: a.id,
    kind: "LEVEL_REWARD",
    "details.userId": record.userId,
    "details.level": record.level,
    "details.attempt": 0,
    "details.adjustment": { $ne: true },
  })
    .sort({ createdAt: 1, _id: 1 })
    .session(session)
    .lean();
  const base =
    originalReceipt?.details ||
    (record.paidAttempts.length === 1
      ? { xp: record.creditedXp, trophies: record.creditedTrophies }
      : null);
  const upgrade = academyRewardUpgrade(record, result.stars, base);
  if (!upgrade) return null;
  const player = await models.User.findById(record.userId)
    .session(session)
    .lean();
  if (!player || player.active === false) return null;
  const validatedStars = [result.stars];
  for (const attempt of record.paidAttempts.filter((n) => n > 0)) {
    const retry = academyPersonalResult(
      works,
      record.level,
      record.userId,
      attempt,
    );
    if (retry.approved) validatedStars.push(retry.stars);
  }
  const changed = await models.AcademyReward.updateOne(
    {
      _id: record._id,
      rewardVersion: { $ne: ACADEMY_REWARD_VERSION },
      paidAttempts: 0,
    },
    {
      $set: {
        rewardVersion: ACADEMY_REWARD_VERSION,
        bestStars: Math.max(...validatedStars),
      },
      $inc: { creditedXp: upgrade.xp, creditedTrophies: upgrade.trophies },
    },
    { session },
  );
  if (changed.modifiedCount !== 1) return null;
  if (upgrade.xp || upgrade.trophies) {
    await models.User.updateOne(
      { _id: record.userId, active: { $ne: false } },
      { $inc: { xp: upgrade.xp, trophies: upgrade.trophies } },
      { session },
    );
    await models.AcademyEvent.create(
      [
        {
          _id: randomUUID(),
          enrollmentId: a.id,
          teamId: a.team._id,
          actorId: a.u._id,
          kind: "LEVEL_REWARD",
          createdAt: now,
          details: {
            xp: upgrade.xp,
            trophies: upgrade.trophies,
            userId: record.userId,
            level: record.level,
            attempt: 0,
            stars: result.stars,
            rewardVersion: ACADEMY_REWARD_VERSION,
            adjustment: true,
            policy: "multi-day-reward-upgrade-v2",
            previousRewardVersion:
              record.rewardVersion || LEGACY_ACADEMY_REWARD_VERSION,
            previousBase: { xp: base.xp, trophies: base.trophies },
            target: upgrade.target,
          },
        },
      ],
      { session },
    );
  }
  return { xp: upgrade.xp, trophies: upgrade.trophies };
}
