import { models } from "./db.js";
import { programmeEntry } from "./programme-flow.js";

// The caller supplies its already-authorized college/cohort/team scope. Use only
// projections of existing assignments; this read never creates or updates them.
export async function programmeFlowSnapshot(user, access, shared, { flight = false } = {}) {
  const entryMode = programmeEntry(shared.program?.data, shared.release);
  if (flight) return { entryMode, teams: [] };
  const teamIds = user.role === "GAMER"
    ? access.teamIds.filter(id => id === user.teamId) : access.teamIds;
  if (!teamIds.length) return { entryMode, teams: [] };
  const [enrollments, sprints] = await Promise.all([
    models.AcademyEnrollment.find({ cohortId: shared.cohortId, teamId: { $in: teamIds } })
      .select("teamId curriculumVersion definition.projectVersion").lean(),
    models.PilotSprint.find({ cohortId: shared.cohortId, state: { $ne: "DRAFT" }, "data.teams.teamId": { $in: teamIds } })
      .select("data.teams.teamId").lean(),
  ]);
  return { entryMode, teams: teamIds.map(teamId => {
    const enrollment = enrollments.find(row => row.teamId === teamId);
    return { teamId, academy: Boolean(enrollment),
      ...(enrollment ? { curriculumVersion: enrollment.curriculumVersion, projectVersion: enrollment.definition?.projectVersion } : {}),
      sprints: sprints.some(row => row.data.teams.some(team => team.teamId === teamId)) };
  }) };
}
