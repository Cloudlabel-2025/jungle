// Browser-safe curriculum metadata. Saved v1 enrollments never opt into v2.
export const foundationVersion = "fullstack-foundations-v2";
export const foundationRoles = ["FRONTEND", "BACKEND", "DATABASE"];
export const foundationRoleLabels = {
  FRONTEND: "Frontend · HTML, CSS, Bootstrap & browser JavaScript",
  BACKEND: "Backend · Node.js & Express",
  DATABASE: "Database · connection, schema & persistence",
};
export function foundationRole(level, taskIndex, offset = 0) {
  return foundationRoles[
    (Math.floor(((level - 1) * 5 + taskIndex) / 2) + offset) % 3
  ];
}
export function foundationLevels(levels) {
  return levels.map((level) =>
    level.number > 2
      ? level
      : {
          ...level,
          version: foundationVersion,
          kind: "FOUNDATION",
          tasksPerPlayer: 5,
          skills:
            "HTML · CSS · Bootstrap · JavaScript · Node.js · Express · MongoDB",
          mission:
            level.number === 1
              ? "Restore your own full-stack camp application through five individual investigations. Responsibilities rotate after every two tasks."
              : "Trace and repair integration, validation and ownership failures across your own full-stack application in five investigations.",
          lesson: [
            "Read the application from its HTML form through browser JavaScript, Express routes and the repository to the schema.",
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
