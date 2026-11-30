// Browser process output is displayed as plain text, with terminal control codes removed.
export function cleanRuntimeLog(text) {
  return String(text)
    .replace(/\x1b\[[0-?]*[ -/]*[@-~]/g, "")
    .replace(/\r\n?/g, "\n");
}
export function runtimeTestSummary(log) {
  const number = (name) =>
    Number(
      [...log.matchAll(new RegExp(`(?:^|\\n)# ${name} (\\d+)`, "g"))].at(
        -1,
      )?.[1] || 0,
    );
  return {
    total: number("tests"),
    passed: number("pass"),
    failed: number("fail"),
  };
}
