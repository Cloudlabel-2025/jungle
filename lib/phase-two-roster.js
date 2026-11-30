// The approved release is separate from legacy readiness marks and recovery.
export function phaseTwoRoster(program) {
  const g = program?.flightGraduation;
  if (g?.policy !== "FIVE_LEVEL_COMPLETION" || !g.releases?.length) return null;
  const teams = g.releases.flatMap((r) => r.teams).map(t=>({...t,...(program.teamMembershipOverrides?.[t.id]?{members:program.teamMembershipOverrides[t.id].members}: {})})).filter(t=>t.members.length);
  return { policy: g.policy, version: g.releases.length, teams };
}
export function releasedToPhaseTwo(program, userId) {
  const roster = phaseTwoRoster(program),
    entry = program?.flightGraduation?.entries?.[userId];
  return Boolean(
    roster && entry?.releasedAt &&
    program?.flightGraduation?.releases?.flatMap(r=>r.teams).some(
      (t) => t.id === entry.teamId && t.members.includes(userId),
    ),
  );
}
export function publishedTeamRoster(program){
  const completion=phaseTwoRoster(program);if(completion)return completion;
  const legacy=program?.recovery?.published;if(!legacy)return null;
  return {...legacy,teams:legacy.teams.map(t=>({...t,...(program.teamMembershipOverrides?.[t.id]?{members:program.teamMembershipOverrides[t.id].members}: {})})).filter(t=>t.members.length)};
}
