// Public team briefings exclude staff reasons and performance data.
export function createTeamHandoffNotice(person, team, members, moves) {
  const tasks = moves.filter(move => move.from === person._id).map(move => ({
    id: move.id, title: move.title, kind: move.kind, level: move.level,
    assignedTo: move.to, assignedName: members.find(p => p._id === move.to)?.name || "Team",
    shared: (move.sharedWith || []).length > 1,
  }));
  return {playerName: person.name, teamName: team.name,
    recipientIds: members.map(p => p._id), tasks};
}

export function publicTeamHandoffNotice(event, user) {
  const notice = event.details?.teamNotice;
  if (user.role !== "GAMER" || event.action !== "DISCONTINUE" ||
      event.teamId !== user.teamId || event.cohortId !== (user.cohortId || "alpha") ||
      !notice?.recipientIds?.includes(user._id)) return null;
  const tasks = notice.tasks.map(({id, title, kind, level, assignedTo, assignedName, shared}) =>
    ({id, title, kind, level, assignedTo, assignedName, shared}));
  const own = tasks.filter(task => task.assignedTo === user._id || task.shared);
  const first = own[0];
  const href = first?.kind === "ACADEMY" ? `/gamer/ide?level=${first.level}&workId=${encodeURIComponent(first.id)}` :
    first ? `/gamer/sprint-board${first.kind === "SPRINT" ? "?board=programme" : ""}` : "/gamer/team-room";
  const counts = new Map();
  for (const task of tasks) counts.set(task.assignedName, (counts.get(task.assignedName) || 0) + 1);
  const assigned = [...counts].map(([name, count]) => `${name}: ${count}`).join("; ");
  const message = `${notice.playerName} has been discontinued and can no longer access the account. ` +
    (tasks.length ? `${tasks.length} pending ${tasks.length === 1 ? "task has" : "tasks have"} been reassigned (${assigned}). ${own.length ? `You have ${own.length} of these tasks to help complete. ` : ""}Please prioritize this work and complete it as soon as possible so your team can keep moving.` :
      "No pending tasks needed reassignment. Continue with your current tasks and support your teammates.");
  return {id: `team-handoff:${event._id}`, teamId: event.teamId, playerName: notice.playerName,
    teamName: notice.teamName, createdAt: event.createdAt, tasks, ownCount: own.length,
    href, message};
}
