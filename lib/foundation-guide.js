export const foundationWalkthrough = [
  {
    target: "files",
    title: "Start with one file",
    text: "Start with your repair file. Then read the context files to follow the input, processing and output. Only the relevant files are shown at first; no faulty line is marked.",
  },
  {
    target: "required",
    title: "Understand the goal",
    text: "Required output describes what the repaired app must do. Compare the behaviour, limits and API contract before making changes.",
  },
  {
    target: "actual",
    title: "Observe the app",
    text: "Choose Run app in Actual output. It starts your private practice app. Try the controls and compare the result with the required output.",
  },
  {
    target: "editor",
    title: "Investigate and repair",
    text: "Trace the symptom through your assigned files. The missing lines are not marked. Type your repair, then run the app again to observe the change.",
  },
  {
    target: "check",
    title: "Check, explain, submit",
    text: "Choose Check solution for official validation. Open Checks to inspect failures and jump to a file. When checks pass, choose Submit task, explain your repair and complete it.",
  },
];

export function foundationFileGroup(path) {
  return path.startsWith("public/")
    ? "Frontend"
    : /^(server\/(model|database|repository)\.js|data\/)/.test(path) ||
        path.includes("/database/")
      ? "Database"
      : path.startsWith("server/")
        ? "Backend"
        : "Tests & setup";
}

export function foundationHintFiles(work, result) {
  return [
    ...new Set([
      ...(work.puzzle?.affectedFiles || []),
      ...(work.puzzle?.investigation?.files || []).map((file) => file.path),
      ...(result?.checks || [])
        .filter((check) => !check.passed)
        .flatMap((check) => (check.errors || []).map((error) => error.file)),
    ]),
  ].filter(
    (path) =>
      typeof path === "string" && Object.hasOwn(work.puzzle?.files || {}, path),
  );
}
