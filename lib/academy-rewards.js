import { academyWorkStars } from "./academy-results.js";

export const ACADEMY_REWARD_VERSION = "academy-rewards-v1";
export function academyReward(stars, level, retry = false, bestStars = 0) {
  if (
    !Number.isInteger(level) ||
    level < 1 ||
    level > 10 ||
    !Number.isInteger(stars) ||
    stars < 1 ||
    stars > 3
  )
    return { xp: 0, trophies: 0 };
  const trophies = [0, 18, 30, 36][stars];
  return {
    xp: Math.floor(trophies * 5 * level * (retry ? 0.25 : 1)),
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
  const approved = complete && rows.every(w => !w.staffApprovalRequired || w.levelReview?.decision === "ACCEPT");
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
