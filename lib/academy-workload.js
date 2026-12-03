// Five curriculum seats each contribute five distinct tasks, even when the
// crew has fewer than five players. Never rewrite saved tasks or their owners.
export function missingFoundationTasks(enrollmentId, level, members, works) {
  if (!members.length) return [];
  const rows = works.filter(w => !w.archivedAt && !w.retryAttempt && w.level === level && w.core);
  const loads = new Map(members.map(id => [id, rows.filter(w => w.userId === id).length]));
  const owners = new Map(rows.map(w => [w.slot, w.originalUserId]));
  const positions = new Set(rows.map(w => `${w.slot}:${w.taskIndex ?? 0}`));
  const tasks = [];
  // Round by round distributes both the workload and the missing seat roles.
  for (let taskIndex = 0; taskIndex < 5; taskIndex++)
    for (let slot = 0; slot < 5; slot++) {
      if (positions.has(`${slot}:${taskIndex}`)) continue;
      const userId = members.reduce((best, id) => loads.get(id) < loads.get(best) ? id : best, members[0]);
      loads.set(userId, loads.get(userId) + 1);
      tasks.push({slot, taskIndex, userId,
        originalUserId: owners.get(slot) || `${enrollmentId}:curriculum-seat:${slot}`});
    }
  return tasks;
}
