export function academyAssignmentSummary(data, level) {
  const members = data.members || [],
    ids = new Set(members.map((p) => p._id));
  const rows = (data.works || []).filter(
    (w) => !w.archivedAt && !w.retryAttempt && w.level === level,
  );
  const definition = data.levels?.find((l) => l.number === level);
  const total =
    definition?.tasksPerTeam ||
    Math.max(rows.length, ...rows.map((w) => w.expectedCoreTasks || 0), 0);
  const retained = rows.filter(
    (w) => !ids.has(w.userId) && w.state === "ACCEPTED",
  ).length;
  const prepared = rows.length > 0;
  const available = Math.max(0, total - retained);
  const split = members
    .map((p, i) =>
      prepared
        ? rows.filter((w) => w.userId === p._id).length
        : Math.floor(available / members.length) +
          (i < available % members.length ? 1 : 0),
    )
    .sort((a, b) => b - a);
  return {
    activePlayers: members.length,
    total,
    retained,
    split,
    prepared,
    text:
      members.length && total
        ? `${members.length} active players · ${total} team tasks · ${prepared ? "Assigned" : "Planned"} split: ${split.join(", ")}.${retained ? ` ${retained} completed ${retained === 1 ? "task is" : "tasks are"} retained from former teammates and already count toward the total.` : ""}`
        : "",
  };
}
