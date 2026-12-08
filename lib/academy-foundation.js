// Browser-safe curriculum metadata. Saved v1 enrollments never opt into v2.
export const foundationVersion = "fullstack-foundations-v2";
export const individualVersion = "fullstack-individual-v3";
export const learningVersion = "fullstack-learning-v4";
export const teamFoundationVersion = "fullstack-team-v5";
export const guidedStarterMode = "guided-v1";
export const isLearningFoundation = (version) =>
  [learningVersion, teamFoundationVersion].includes(version);
export const isPrivateFoundation = (version) =>
  [individualVersion, learningVersion, teamFoundationVersion].includes(version);
export const individualRoles = [
  "FRONTEND",
  "BACKEND",
  "API",
  "DATABASE",
  "INTEGRATION",
];
export const foundationRoles = ["FRONTEND", "BACKEND", "DATABASE"];
export const foundationRoleLabels = {
  FRONTEND: "Frontend · HTML, CSS, Bootstrap & browser JavaScript",
  BACKEND: "Backend · Node.js & Express",
  DATABASE: "Database · connection, schema & persistence",
  API: "API · HTTP contracts & error handling",
  INTEGRATION: "Integration · browser, server & tests",
};
export function foundationRoleLabel(work) {
  if (!isLearningFoundation(work.assignmentVersion))
    return foundationRoleLabels[work.missionRole];
  if (work.missionRole === "FRONTEND")
    return work.level === 1
      ? "Frontend · HTML, CSS, Bootstrap & JavaScript"
      : "Frontend · React components & state";
  if (work.missionRole === "BACKEND")
    return work.level === 1
      ? "Backend · Express routes & middleware"
      : "Backend · Node.js modules & async work";
  if (work.missionRole === "DATABASE")
    return work.level === 1
      ? "Database · documents & schema basics"
      : "Database · connections, ownership & updates";
  if (work.missionRole === "INTEGRATION")
    return work.level === 1
      ? "Integration · browser requests & responses"
      : "Integration · React effects & Express";
  return foundationRoleLabels[work.missionRole];
}
export function individualRole(level, taskIndex, slot = 0) {
  return individualRoles[
    (Math.floor(((level - 1) * 5 + taskIndex) / 2) + slot) % 5
  ];
}
// A seeded Latin schedule: every learner visits all five roles, and teammates
// occupy different roles in each round. Saved older schedules stay pinned.
export function assignmentRole(work) {
  if (work.assignmentVersion !== teamFoundationVersion)
    return individualRole(work.level, work.taskIndex, work.slot);
  let seed = 2166136261;
  for (const char of `${work.enrollmentId}:${work.level}`)
    seed = Math.imul(seed ^ char.charCodeAt(0), 16777619) >>> 0;
  const order = [0, 1, 2, 3, 4];
  for (let i = 4; i > 0; i--) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const j = seed % (i + 1);
    [order[i], order[j]] = [order[j], order[i]];
  }
  if (
    work.level === 2 &&
    individualRoles[(order[0] + work.slot) % 5] ===
      assignmentRole({ ...work, level: 1, taskIndex: 4 })
  )
    [order[0], order[1]] = [order[1], order[0]];
  return individualRoles[(order[work.taskIndex] + work.slot) % 5];
}
export function individualSeat(roster, userId, works) {
  const occupied = new Map(
    works
      .filter((w) => isPrivateFoundation(w.assignmentVersion))
      .map((w) => [w.slot, w.originalUserId]),
  );
  const existing = [...occupied].find(([, id]) => id === userId);
  if (existing) return existing[0];
  const preferred = roster.indexOf(userId);
  if (preferred >= 0 && preferred < 5 && !occupied.has(preferred))
    return preferred;
  return [0, 1, 2, 3, 4].find((slot) => !occupied.has(slot));
}
export function foundationRole(level, taskIndex, offset = 0) {
  return foundationRoles[
    (Math.floor(((level - 1) * 5 + taskIndex) / 2) + offset) % 3
  ];
}
export function foundationLevels(levels, version = foundationVersion) {
  return levels.map((level) =>
    level.number > 2
      ? level
      : {
          ...level,
          version,
          kind: "FOUNDATION",
          tasksPerPlayer: 5,
          ...(version === teamFoundationVersion ? { tasksPerTeam: 25 } : {}),
          skills: isLearningFoundation(version)
            ? level.number === 1
              ? "HTML · CSS · Bootstrap · JavaScript · Express · Schema basics"
              : "React · Node.js · Express · Database integration"
            : "HTML · CSS · Bootstrap · JavaScript · Node.js · Express · MongoDB",
          mission:
            level.number === 1
              ? version === teamFoundationVersion
                ? "Repair one shared team project through 25 distinct investigations shared as evenly as possible among 1–5 active players. Complete every task assigned to you."
                : "Restore your own full-stack camp application through five individual investigations. Responsibilities rotate after every two tasks."
              : version === teamFoundationVersion
                ? "Integrate React, Node.js and database repairs through 25 distinct investigations shared as evenly as possible among 1–5 active players. Complete every task assigned to you."
                : "Trace and repair integration, validation and ownership failures across your own full-stack application in five investigations.",
          lesson: [
            "After completing your tasks, wait for CC or your assigned MC to review your code and learning explanations. Staff awards your overall stars; those stars determine your XP and trophies. The next level waits for the team's approvals.",
            isLearningFoundation(version)
              ? level.number === 1
                ? "Build the screen with HTML, CSS, Bootstrap and browser JavaScript; trace it into an Express route."
                : "Convert the familiar screen to React components, props, state, forms and effects; explore the Node.js runtime."
              : "Read the application from its HTML form through browser JavaScript, Express routes and the repository to the schema.",
            "Run the supplied Node tests in the isolated practice runner. Default persistence is private memory; Mongoose validates real schemas without needing a live connection.",
            version === teamFoundationVersion
              ? "Change responsibility every task. Keep a private device draft; validated repairs publish only your assigned file into the shared team build."
              : "Work on the assigned responsibility for two tasks, then rotate. Inspect unmarked faults and explain the repaired behaviour.",
          ],
          criteria: [
            version === teamFoundationVersion ? "Complete all investigations assigned to you; the team must finish all 25 tasks" : "Complete all five individually assigned investigations",
            "Repair the application without marked fault locations",
            "Verify UI, Express API and database contracts",
            "Explain each repair and preserve successful behaviour",
          ],
        },
  );
}
// Keep curriculum identity (slot/taskIndex/originalUserId) separate from the
// recipient's task list. A handoff must never wait on another player's queue.
export function foundationPlayerTasks(work, works) {
  return works.filter(row => !row.archivedAt &&
    (row.retryAttempt || 0) === (work.retryAttempt || 0) &&
    row.kind === "FOUNDATION" && row.level === work.level &&
    row.enrollmentId === work.enrollmentId && row.userId === work.userId)
    .sort((a, b) => {
      const inherited = row => row.originalUserId === row.userId ? 0 : 1;
      const transferTime = row => Date.parse(row.ownershipHistory?.at(-1)?.at) || 0;
      return inherited(a) - inherited(b) || transferTime(a) - transferTime(b) ||
        (a.taskIndex ?? 0) - (b.taskIndex ?? 0) || (a.slot ?? 0) - (b.slot ?? 0) ||
        a._id.localeCompare(b._id);
    });
}
export function foundationTaskPosition(work, works) {
  if (work.assignmentVersion !== teamFoundationVersion) return {taskNumber: (work.taskIndex ?? 0) + 1};
  const rows = foundationPlayerTasks(work, works);
  const index = rows.findIndex(row => row._id === work._id);
  return {taskNumber: index < 0 ? (work.taskIndex ?? 0) + 1 : index + 1, taskCount: rows.length};
}
export function foundationPrerequisite(work, works) {
  if (work.kind === "FOUNDATION" && work.assignmentVersion === teamFoundationVersion) {
    const rows = foundationPlayerTasks(work, works);
    const index = rows.findIndex(row => row._id === work._id);
    return index >= 0 && rows.slice(0, index).every(row => row.state === "ACCEPTED");
  }
  if (work.kind !== "FOUNDATION" || !work.taskIndex) return true;
  return works.some(
    (row) =>
      row.level === work.level &&
      row.originalUserId === work.originalUserId &&
      (row.retryAttempt || 0) === (work.retryAttempt || 0) &&
      row.taskIndex === work.taskIndex - 1 &&
      row.state === "ACCEPTED",
  );
}
