export const teamRoles = [
  { code: "TEAM_LEAD", label: "Team Lead / Full Stack" },
  { code: "FRONTEND", label: "Frontend Specialist" },
  { code: "BACKEND", label: "Backend Architect" },
  { code: "DATABASE_QA", label: "Database / QA" },
  { code: "DEVOPS", label: "DevOps / Reliability" },
];
export function playerRole(user) {
  if (user?.story?.flight) return null;
  return (
    user.teamRoleCode ||
    teamRoles.find((r) => r.label === user.assignment)?.code ||
    null
  );
}
export function playerRoleCodes(user){return user?.story?.flight?[]:user?.teamRoleCodes?.length?user.teamRoleCodes:[playerRole(user)].filter(Boolean);}
export const hasTeamRole=(user,code)=>playerRoleCodes(user).includes(code);
export function planRecipients(definitions, teams, players) {
  const recipients = [],
    errors = [];
  if (!teams.length)
    errors.push("Create at least one team before publication.");
  for (const task of definitions) {
    for (const team of teams) {
      const active=players.filter(p=>p.role==="GAMER"&&p.active!==false&&p.teamId===team._id);
      if(!active.length)continue;
      const matches = players.filter(
        (p) =>
          p.role === "GAMER" &&
          p.active !== false &&
          p.teamId === team._id &&
          hasTeamRole(p,task.targetRole),
      );
      if(!matches.length&&active.length<=5){const index=teamRoles.findIndex(r=>r.code===task.targetRole);if(index>=0)matches.push(active[index%active.length]);}
      if (matches.length !== 1)
        errors.push(
          `${team.name} / ${task.title}: expected one active ${teamRoles.find((r) => r.code === task.targetRole)?.label || task.targetRole}; found ${matches.length}.`,
        );
      else
        recipients.push({
          definitionId: task._id,
          taskTitle: task.title,
          targetRole: task.targetRole,
          teamId: team._id,
          teamName: team.name,
          userId: matches[0]._id,
          userName: matches[0].name,
        });
    }
  }
  if(!recipients.length&&!errors.length)errors.push("At least one active team member is required.");
  return { recipients, errors, canPublish: errors.length === 0 };
}
