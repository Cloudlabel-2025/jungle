// Shared handoffs keep a single accountable owner and a single completion.
export function sprintContributor(task, user) {
  if (task.data?.sharedWithTeam)
    return Boolean(
      user.role === "GAMER" &&
      user.active !== false &&
      user.teamMembershipStatus !== "DISCONTINUED" &&
      user.teamId &&
      user.teamId === task.teamId,
    );
  return task.userId === user._id || task.data?.coGamerId === user._id;
}
export function projectContributor(task, user) {
  if (task.sharedWithTeam)
    return Boolean(
      user.role === "GAMER" &&
      user.active !== false &&
      user.teamMembershipStatus !== "DISCONTINUED" &&
      user.teamId &&
      user.teamId === task.teamId,
    );
  return task.assigneeId === user._id;
}
export function sprintContributors(task) {
  return [
    ...new Set(
      [
        task.userId,
        task.data?.coGamerId,
        ...(task.data?.sharedWithTeam
          ? [
              ...(task.data.evidence || []).map((e) => e.by),
              ...(task.data.stages || []).map((e) => e.by),
              ...(task.data.stageHistory || []).map((e) => e.before?.by),
            ]
          : []),
      ].filter(Boolean),
    ),
  ];
}
export const evidenceCapacity = (task) => (task.data?.sharedWithTeam ? 15 : 3);
