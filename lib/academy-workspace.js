export function academyWorkHref(work) {
  return `/gamer/ide?level=${work.level}&workId=${encodeURIComponent(work._id)}`;
}
export function academyOwnsWork(userId, work, activeIds) {
  return (
    !work.membershipPaused &&
    (work.userId === userId ||
      (work.state === "WORKING" && !activeIds.includes(work.userId)))
  );
}
export function projectTaskPosition(work, works) {
  const rows = works
    .filter(
      (row) =>
        !row.archivedAt &&
        row.enrollmentId === work.enrollmentId &&
        row.userId === work.userId &&
        row.level === work.level &&
        (row.retryAttempt || 0) === (work.retryAttempt || 0),
    )
    .sort(
      (a, b) =>
        Number(Boolean(a.ownershipHistory?.length)) -
          Number(Boolean(b.ownershipHistory?.length)) ||
        (a.slot || 0) - (b.slot || 0) ||
        (a.taskIndex || 0) - (b.taskIndex || 0) ||
        a._id.localeCompare(b._id),
    );
  return {
    taskNumber:
      Math.max(
        0,
        rows.findIndex((row) => row._id === work._id),
      ) + 1,
    taskCount: rows.length,
  };
}
export function requestedAcademyWork(works, id, level, userId, staff = false) {
  return (
    works.find(
      (w) =>
        w._id === id &&
        w.level === level &&
        !w.archivedAt &&
        (staff || w.userId === userId || (w.canWork && w.state === "WORKING")),
    ) || null
  );
}
