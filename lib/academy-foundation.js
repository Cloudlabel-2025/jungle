// Browser-safe curriculum metadata. Saved v1 enrollments never opt into v2.
export const foundationVersion = "fullstack-foundations-v2";
export const individualVersion = "fullstack-individual-v3";
export const learningVersion = "fullstack-learning-v4";
export const isPrivateFoundation = (version) =>
  [individualVersion, learningVersion].includes(version);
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
  if (work.assignmentVersion !== learningVersion)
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
          skills:
            version === learningVersion
              ? level.number === 1
                ? "HTML · CSS · Bootstrap · JavaScript · Express · Schema basics"
                : "React · Node.js · Express · Database integration"
              : "HTML · CSS · Bootstrap · JavaScript · Node.js · Express · MongoDB",
          mission:
            level.number === 1
              ? "Restore your own full-stack camp application through five individual investigations. Responsibilities rotate after every two tasks."
              : "Trace and repair integration, validation and ownership failures across your own full-stack application in five investigations.",
          lesson: [
            version === learningVersion
              ? level.number === 1
                ? "Build the screen with HTML, CSS, Bootstrap and browser JavaScript; trace it into an Express route."
                : "Convert the familiar screen to React components, props, state, forms and effects; explore the Node.js runtime."
              : "Read the application from its HTML form through browser JavaScript, Express routes and the repository to the schema.",
            "Run the supplied Node tests in the isolated practice runner. Default persistence is private memory; Mongoose validates real schemas without needing a live connection.",
            "Work on the assigned responsibility for two tasks, then rotate. Inspect unmarked faults and explain the repaired behaviour.",
          ],
          criteria: [
            "Complete all five individually assigned investigations",
            "Repair the application without marked fault locations",
            "Verify UI, Express API and database contracts",
            "Explain each repair and preserve successful behaviour",
          ],
        },
  );
}
export function foundationPrerequisite(work, works) {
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
