import { sprintRoleAssignments } from "./role-rotation.js";

export const SCHEDULED_TEAM_POLICY = "scheduled-teams-tl-preview-v1";
export const scheduledTeam = team => team?.teamPolicy === SCHEDULED_TEAM_POLICY;
export const sharedSupportAllowance = size => size === 3 ? 2 : size === 4 ? 1 : 0;
export const scheduledFormationTeams = teams => teams.map(team => ({ ...team, credits: sharedSupportAllowance(team.members.length) }));

export function technicalRole(role) {
  return { ...role,
    code: role.code === "TEAM_LEAD" ? "FULL_STACK" : role.code,
    label: role.code === "TEAM_LEAD" ? "Full Stack" : role.label,
    roleCodes: role.roleCodes.map(code => code === "TEAM_LEAD" ? "FULL_STACK" : code),
    responsibilityLabels: role.responsibilityLabels.map(label => label === "Team Lead / Full Stack" ? "Full Stack" : label),
  };
}
export const technicalRoles = (members, number) => sprintRoleAssignments(members, number).map(technicalRole);

// Persist the result of this draw; the supplied chooser lets tests exercise each
// candidate without relying on statistical guesses about random output.
export function chooseUnservedLeader(members, history, choose) {
  let cycle = 1, served = new Set();
  for (const record of history) {
    if (record.cycle && record.cycle > cycle) { cycle = record.cycle; served = new Set(); }
    else if (!record.cycle && members.every(id => served.has(id))) { cycle++; served = new Set(); }
    served.add(record.leaderId);
  }
  let candidates = members.filter(id => !served.has(id));
  if (!candidates.length) { cycle++; candidates = [...members]; }
  if (!candidates.length) throw new Error("An active team member is required for TL selection.");
  return { cycle, candidates, leaderId: candidates[choose(candidates.length)] };
}

export function previewDate(kickoffDate) {
  const date = new Date(`${kickoffDate}T12:00:00Z`);
  // The Saturday preceding activation, including non-Monday exception dates.
  const back = (date.getUTCDay() + 1) % 7 || 7;
  date.setUTCDate(date.getUTCDate() - back);
  return date.toISOString().slice(0, 10);
}
