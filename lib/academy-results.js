// Stars describe verified work. They never change completion gates or saved progress.
export function academyWorkStars(work) {
  if (work.state !== "ACCEPTED") return 0;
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
    .filter((row) => row.retryOf === work._id && row.state === "ACCEPTED")
    .map(academyWorkStars)
    .filter((stars) => stars !== null);
  return grades.length ? Math.max(original || 0, ...grades) : original;
}
export function academyLevelResult(works, number) {
  const rows = works.filter((work) => !work.archivedAt && work.level === number && work.core);
  const complete =
    rows.length === (rows[0]?.expectedCoreTasks || 5) && rows.every((work) => work.state === "ACCEPTED");
  const grades = rows.map((row) => academyBestWorkStars(row, works));
  const pendingValidation = complete && grades.some((grade) => grade === null);
  return {
    complete,
    pendingValidation,
    stars: !complete
      ? 0
      : pendingValidation
        ? null
        : Math.floor(grades.reduce((sum, grade) => sum + grade, 0) / rows.length),
  };
}
