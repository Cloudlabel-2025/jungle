import { randomUUID } from "node:crypto";
import { models } from "./db.js";
import {
  academyPersonalResult,
  academyReward,
  ACADEMY_REWARD_VERSION,
  LEGACY_ACADEMY_REWARD_VERSION,
  academyPayoutVersion,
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
