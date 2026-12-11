// Read-only presentation policy. It never assigns a programme, enrols a player,
// infers clearance from marks, or grants access to an activity.
export function programmeEntry(program, release) {
  if (program?.progressionMode === "COMPLETION") return "COMPLETION";
  const prepared = release?.days?.some(day => day.content || ["PREPARED", "OPEN", "CLOSED"].includes(day.state));
  return program?.progressionMode === "SCHEDULED" || prepared ||
    program?.rules?.length || program?.publications?.length || program?.recovery?.policy
    ? "SCHEDULED" : "UNCONFIGURED";
}

export function programmeFlow(data = {}) {
  const saved = data.programme;
  const entryMode = saved?.entryMode ||
    (data.weekOneProgram?.progression?.mode === "COMPLETION" ? "COMPLETION" :
      data.weekOneProgram?.days?.some(day => day.state !== "DRAFT") ? "SCHEDULED" : "UNCONFIGURED");
  const assigned = saved?.teams?.find(team => team.teamId === data.user?.teamId);
  const academyStarted = (data.academyMap || []).some(level => ["ACTIVE", "REVIEW", "CLEARED"].includes(level.state));
  const sprintSaved = Boolean(assigned?.sprints || (data.alumniMap || []).some(level => level.sprintId));
  const customSaved = (data.projectAttempts || []).length > 0 || (data.projectLevels || []).some(level => level.mapMission);
  const legacy = sprintSaved || customSaved;
  const academy = Boolean(assigned?.academy || academyStarted);
  const scheduledSprints = entryMode === "SCHEDULED" && !academy;
  // Keep the historical academy preview for completion accounts with no saved
  // second-stage assignment. A scheduled cohort defaults to its sprint route.
  const defaultTrail = academyStarted ? "academy" : legacy ? "legacy" : academy ? "academy" :
    scheduledSprints ? "legacy" : "academy";
  const trails = [];
  if (academy || (!legacy && !scheduledSprints)) trails.push("academy");
  if (legacy || scheduledSprints) trails.push("legacy");
  const teams = saved?.teams || [];
  const academyTeams = teams.filter(team => team.academy).length;
  const sprintTeams = teams.filter(team => team.sprints).length;
  const entryLabel = { COMPLETION: "Completion-based flight", SCHEDULED: "Scheduled six-week programme", UNCONFIGURED: "Programme setup pending" }[entryMode];
  const staff = data.user && data.user.role !== "GAMER";
  const label = staff && academyTeams && sprintTeams ? "Existing academy and sprint programmes" :
    staff && academyTeams ? "Ten-level academy" : staff && sprintTeams ? "Six-week sprint programme" :
    data.story?.flight ? entryLabel : academyStarted || academy && !legacy ? "Ten-level academy" :
    sprintSaved || entryMode === "SCHEDULED" ? "Six-week sprint programme" : customSaved ? "Saved project programme" : entryLabel;
  return {
    entryMode, entryLabel, label, trail: defaultTrail, trails,
    hasSprints: staff ? sprintTeams > 0 || (entryMode === "SCHEDULED" && (!teams.length || teams.some(team => !team.academy))) : sprintSaved || scheduledSprints,
    hasAcademy: staff ? academyTeams > 0 : academy || defaultTrail === "academy",
    assignedAcademy: academy, assignedSprints: sprintSaved,
    progression: staff && academyTeams && sprintTeams
      ? "Each team's saved programme determines its objectives and review queue. Existing assignments and progress are retained."
      : !data.story?.flight && (staff ? academyTeams > 0 : defaultTrail === "academy" && academy)
        ? "Complete assigned level tasks and individual staff reviews before the next checkpoint opens. Your saved curriculum and accepted work are retained."
      : !data.story?.flight && (staff ? sprintTeams > 0 : legacy)
        ? "Follow the approved sprint schedule, independent task reviews and seven CC acceptance gates. Existing assignments and progress are retained."
      : entryMode === "SCHEDULED"
      ? "Daily releases, readiness review and recovery follow the saved programme. Formal teams and sprint acceptance require their existing approvals."
      : entryMode === "COMPLETION"
        ? "Complete the five flight levels and follow the existing staff review and release process. Your saved programme and results are retained."
        : "CC must prepare this cohort's programme before learning activities are released.",
    objectivesHref: defaultTrail === "legacy" ? `/gamer/sprint-board?board=${sprintSaved || scheduledSprints ? "programme" : "project"}` : "/gamer/objectives",
  };
}
