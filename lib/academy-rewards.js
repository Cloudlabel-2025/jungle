import { academyWorkStars } from "./academy-results.js";

export const LEGACY_ACADEMY_REWARD_VERSION = "academy-rewards-v1";
export const ACADEMY_REWARD_VERSION = "academy-rewards-v2";
export function academyRewardUpgrade(account, stars, paidBase) {
  if (
    !account ||
    ![undefined, null, LEGACY_ACADEMY_REWARD_VERSION].includes(
      account.rewardVersion,
    ) ||
    account.historical ||
    !account.paidAttempts?.includes(0) ||
    !paidBase ||
    !Number.isSafeInteger(paidBase.xp) ||
    paidBase.xp < 0 ||
    !Number.isSafeInteger(paidBase.trophies) ||
    paidBase.trophies < 0 ||
    (!paidBase.xp && !paidBase.trophies)
  )
    return null;
  const target = academyReward(stars, account.level);
  if (!target.xp) return null;
  return {
    xp: Math.max(0, target.xp - paidBase.xp),
    trophies: Math.max(0, target.trophies - paidBase.trophies),
    target,
  };
}
// Multi-day level budgets, per player at three stars. All tiers use the same
// 1/2, 5/6 and full star ratios; five XP per trophy keeps previews predictable.
export const ACADEMY_LEVEL_TROPHIES = Object.freeze([
  180, 240, 360, 420, 480, 600, 720, 840, 960, 1200,
]);
export function academyPayoutVersion(account, historicalApproved = false) {
  // Paid first completions keep their retry baseline; pending first approvals
  // adopt the new schedule, even if their account was created before release.
  if (!account && historicalApproved) return LEGACY_ACADEMY_REWARD_VERSION;
  if (account?.paidAttempts?.includes(0))
    return account.rewardVersion === ACADEMY_REWARD_VERSION
      ? ACADEMY_REWARD_VERSION
      : LEGACY_ACADEMY_REWARD_VERSION;
  return ACADEMY_REWARD_VERSION;
}
export function academyReward(
  stars,
  level,
  retry = false,
  bestStars = 0,
  version = ACADEMY_REWARD_VERSION,
) {
  if (
    !Number.isInteger(level) ||
    level < 1 ||
    level > 10 ||
    !Number.isInteger(stars) ||
    stars < 1 ||
    stars > 3 ||
    ![ACADEMY_REWARD_VERSION, LEGACY_ACADEMY_REWARD_VERSION].includes(version)
  )
    return { xp: 0, trophies: 0 };
  const legacy = version === LEGACY_ACADEMY_REWARD_VERSION;
  const trophies = legacy
    ? [0, 18, 30, 36][stars]
    : (ACADEMY_LEVEL_TROPHIES[level - 1] * [0, 3, 5, 6][stars]) / 6;
  return {
    xp: Math.floor(trophies * 5 * (legacy ? level : 1) * (retry ? 0.25 : 1)),
    trophies: retry ? (stars > bestStars ? 3 : 0) : trophies,
  };
}
export function academyPersonalResult(works, level, userId, attempt = 0) {
  const rows = works.filter(
    (w) =>
      !w.archivedAt &&
      w.level === level &&
      w.userId === userId &&
      (w.retryAttempt || 0) === attempt,
  );
  const complete = rows.length > 0 && rows.every((w) => w.state === "ACCEPTED");
  const grades = rows.map(academyWorkStars);
  const approved =
    complete &&
    rows.every(
      (w) => !w.staffApprovalRequired || w.levelReview?.decision === "ACCEPT",
    );
  return {
    complete,
    approved,
    approvalPending: complete && !approved,
    stars:
      complete && grades.every((grade) => grade !== null)
        ? Math.floor(
            grades.reduce((sum, grade) => sum + grade, 0) / rows.length,
          )
        : 0,
  };
}
