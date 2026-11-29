// The approved release is separate from legacy readiness marks and recovery.
export function phaseTwoRoster(program) {
  const g = program?.flightGraduation;
  if (g?.policy !== "FIVE_LEVEL_COMPLETION" || !g.releases?.length) return null;
  const teams = g.releases.flatMap((r) => r.teams);
  return { policy: g.policy, version: g.releases.length, teams };
}
export function releasedToPhaseTwo(program, userId) {
  const roster = phaseTwoRoster(program),
    entry = program?.flightGraduation?.entries?.[userId];
  return Boolean(
    entry?.releasedAt &&
    roster?.teams.some(
      (t) => t.id === entry.teamId && t.members.includes(userId),
    ),
  );
}
