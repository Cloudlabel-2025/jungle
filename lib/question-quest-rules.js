export const QUEST_POLICY = "scheduled-quest-v1";
export const questPoints = [
  [0, 10, 20, 30],
  [0, 20, 30, 50],
  [0, 20, 40, 60],
  [0, 30, 50, 70],
  [0, 30, 60, 80],
  [0, 40, 70, 100],
];
export function questRequire(ok, message, status = 409) {
  if (!ok) throw Object.assign(new Error(message), { status });
}
export function questWeek(value) {
  questRequire(
    Number.isInteger(value) && value >= 1 && value <= 6,
    "Choose a week from 1 to 6.",
    400,
  );
  return value;
}
export function questText(value, label, min = 10, max = 4000) {
  questRequire(
    typeof value === "string" &&
      value.trim().length >= min &&
      value.length <= max,
    `${label}: ${min}–${max} characters required.`,
    400,
  );
  return value.trim();
}
export function baselineReady(data) {
  const revision = data?.submissions?.at(-1)?.id;
  return Boolean(
    revision &&
    data.questSeal?.revision === revision &&
    data.verification?.revision === revision &&
    data.verification.status === "VERIFIED",
  );
}
export function questJudgement(week, body) {
  const rank = ["ZERO", "GOOD", "STRONG", "OUTSTANDING"].indexOf(body.grade);
  questRequire(
    rank >= 0 && typeof body.sincere === "boolean",
    "Choose a grade and genuine-participation finding.",
    400,
  );
  questRequire(
    body.sincere || rank === 0,
    "Spam cannot earn competition points.",
    400,
  );
  return {
    grade: body.grade,
    sincere: body.sincere,
    points: questPoints[questWeek(week) - 1][rank],
    reason: questText(body.reason, "Judgement evidence", 10, 2000),
  };
}
