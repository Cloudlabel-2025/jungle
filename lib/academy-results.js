// Automated acceptance verifies tasks; staff approval validates overall stars.
export const ACADEMY_TEAM_SCORE_VERSION = "team-star-bands-v1";
export const ACADEMY_TEAM_STAR_BANDS = Object.freeze([
  Object.freeze({ stars: 1, min: 1, max: 25 }),
  Object.freeze({ stars: 2, min: 26, max: 50 }),
  Object.freeze({ stars: 3, min: 51, max: 75 }),
]);
export function academyTeamStars(points) {
  if (!Number.isInteger(points) || points < 0 || points > 75) return null;
  return points === 0
    ? 0
    : ACADEMY_TEAM_STAR_BANDS.find((band) => points <= band.max).stars;
}
export function academyWorkStars(work) {
  if (work.state !== "ACCEPTED") return 0;
  if (
    work.levelReview?.decision === "ACCEPT" &&
    Number.isInteger(work.levelReview.stars) &&
    work.levelReview.stars >= 1 &&
    work.levelReview.stars <= 3
  )
    return work.levelReview.stars;
  if (work.staffApprovalRequired) return null;
  if (
    Number.isInteger(work.review?.stars) &&
    work.review.stars >= 1 &&
    work.review.stars <= 3
  )
    return work.review.stars;
  const review = work.review;
  return review?.decision === "ACCEPT" &&
    review.checks?.length &&
    review.checks.every((value) => value === true)
    ? 3
    : null;
}
export function academyBestWorkStars(work, works) {
  const original = academyWorkStars(work);
  const grades = works
    .filter(
      (row) =>
        !row.archivedAt &&
        row.retryOf === work._id &&
        row.level === work.level &&
        row.state === "ACCEPTED",
    )
    .map(academyWorkStars)
    .filter((stars) => stars !== null);
  return grades.length ? Math.max(original || 0, ...grades) : original;
}
export function academyTeamScoreBreakdown(works, number) {
  const groups = new Map();
  for (const work of works.filter(
    (w) => !w.archivedAt && !w.retryAttempt && w.core && w.level === number,
  )) {
    const group = groups.get(work.userId) || {
      userId: work.userId,
      taskCount: 0,
      points: 0,
      pending: false,
      improved: false,
      terms: [],
    };
    const grade = academyBestWorkStars(work, works);
    group.taskCount++;
    if (work.state !== "ACCEPTED" || grade === null || grade < 1)
      group.pending = true;
    else {
      group.points += grade;
      group.improved ||= grade > academyWorkStars(work);
      const term = group.terms.find((t) => t.stars === grade);
      if (term) term.count++;
      else group.terms.push({ stars: grade, count: 1 });
    }
    groups.set(work.userId, group);
  }
  return [...groups.values()].map((group) => ({
    ...group,
    points: group.pending ? null : group.points,
    terms: group.terms.sort((a, b) => b.stars - a.stars),
  }));
}
export function academyLevelResult(works, number) {
  const rows = works.filter(
    (work) => !work.archivedAt && work.level === number && work.core,
  );
  const tasksComplete =
    rows.length === (rows[0]?.expectedCoreTasks || 5) &&
    rows.every((work) => work.state === "ACCEPTED");
  const approvalPending =
    tasksComplete &&
    works.some(
      (w) =>
        !w.archivedAt &&
        !w.retryAttempt &&
        w.level === number &&
        w.staffApprovalRequired &&
        (w.state !== "ACCEPTED" || w.levelReview?.decision !== "ACCEPT"),
    );
  const complete = tasksComplete && !approvalPending;
  const grades = rows.map((row) => academyBestWorkStars(row, works));
  const pendingValidation =
    approvalPending || (complete && grades.some((grade) => grade === null));
  const teamBands = (rows[0]?.expectedCoreTasks || 5) === 25;
  const points =
    complete && !pendingValidation
      ? grades.reduce((sum, grade) => sum + grade, 0)
      : null;
  return {
    complete,
    tasksComplete,
    approvalPending,
    pendingValidation,
    ...(teamBands ? { starPoints: points, maxStarPoints: 75 } : {}),
    stars: approvalPending
      ? null
      : !complete
        ? 0
        : pendingValidation
          ? null
          : teamBands
            ? academyTeamStars(points)
            : Math.floor(points / rows.length),
  };
}
