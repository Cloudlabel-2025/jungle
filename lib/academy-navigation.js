// Prefer an actionable personal task without changing anyone's assignments.
export function preferredAcademyWork(works, level, userId, staff = false) {
  const eligible = works.filter(
    (work) =>
      !work.archivedAt &&
      work.level === level &&
      (staff ||
        work.userId === userId ||
        (work.canWork && work.state === "WORKING")),
  );
  return (
    eligible.sort((a, b) => {
      const status = (work) =>
        work.state === "WORKING" ? 0 : work.state === "REVIEW" ? 1 : 2;
      const required = (work) => !work.retryAttempt && work.state === "WORKING";
      return (
        Number(Boolean(a.locked)) - Number(Boolean(b.locked)) ||
        Number(required(b)) - Number(required(a)) ||
        status(a) - status(b) ||
        Number(b.userId === userId) - Number(a.userId === userId) ||
        (b.retryAttempt || 0) - (a.retryAttempt || 0) ||
        (a.taskNumber ?? Infinity) - (b.taskNumber ?? Infinity) ||
        a.slot - b.slot ||
        (a.taskIndex || 0) - (b.taskIndex || 0)
      );
    })[0] || null
  );
}
