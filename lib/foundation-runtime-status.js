import { runtimeSourceWarnings } from "./foundation-runtime-files.js";

// Browser process output is displayed as plain text, with terminal control codes removed.
export function cleanRuntimeLog(text) {
  return String(text)
    .replace(/\x1b\[[0-?]*[ -/]*[@-~]/g, "")
    .replace(/\r\n?/g, "\n");
}
export function runtimeTestSummary(log) {
  const number = (name) =>
    Number(
      [...cleanRuntimeLog(log).matchAll(new RegExp(`(?:^|\\n)\\s*(?:#|ℹ)\\s+${name} (\\d+)`, "g"))].at(
        -1,
      )?.[1] || 0,
    );
  return {
    total: number("tests"),
    passed: number("pass"),
    failed: number("fail"),
  };
}

export function runtimeErrorOutput(log) {
  const text = cleanRuntimeLog(log);
  const summary = text.lastIndexOf("✖ failing tests:");
  if (summary >= 0) return text.slice(summary).trim().slice(0, 12000);
  const failure = text.search(/^\s*not ok\s+/m);
  if (failure >= 0) return text.slice(failure).trim().slice(0, 12000);
  const exception = text.search(/(?:SyntaxError|ReferenceError|TypeError|RangeError|Error):/);
  if (exception >= 0) {
    const start = text.lastIndexOf("file:///", exception);
    return text.slice(start >= 0 ? start : exception).trim().slice(0, 12000);
  }
  return text.trim().slice(-12000);
}

// Recognize both Node TAP output and the browser's human-readable reporter.
export function runtimeFailure(log, { phase = "testing", files = {}, mode = "test", message = "" } = {}) {
  const text = cleanRuntimeLog(log);
  if (text.includes("VOW_RUNTIME_UNAVAILABLE:")) return {
    kind: "environment",
    title: "Runtime could not finish",
    message: "The private check tools could not start. Refresh Code Lab and retry Test runtime; your saved code is retained.",
    diagnostics: [],
  };
  const names = [...new Set(text.split("\n").flatMap(line => {
    const match = line.match(/^\s*(?:not ok\s+\d+\s*-\s*|[✖×]\s+)(.+?)(?:\s+\([\d.]+(?:ms|s)\))?\s*$/u);
    return match && !/^failing tests:?$/i.test(match[1].trim()) ? [match[1].trim()] : [];
  }))];
  const exception = text.match(/(?:SyntaxError|ReferenceError|TypeError|RangeError):[^\n]+/)?.[0];
  const codeFailure = !["preparing", "installing"].includes(phase) &&
    (names.length > 0 || runtimeTestSummary(text).failed > 0 || Boolean(exception));
  if (!codeFailure) return {
    kind: "environment",
    title: "Runtime could not finish",
    message: message || "The private environment could not start or finish. Retry the run; your saved code is retained.",
    diagnostics: [],
  };
  const warnings = runtimeSourceWarnings(files).map(warning => {
    const separator = warning.indexOf(": ");
    return { file: warning.slice(0, separator), message: warning.slice(separator + 2) };
  });
  const paths = Object.keys(files).filter(path => !path.startsWith("test/") && /\.[cm]?[jt]sx?$|\.(?:html|css)$/.test(path));
  const diagnostics = [];
  for (const name of names.length ? names : ["Application execution"]) {
    const offset = text.lastIndexOf(name);
    const block = offset < 0 ? text : text.slice(offset, offset + 3500).split(/\n\s*(?:test at |✖ |not ok )/)[0];
    const testException = block.match(/(?:SyntaxError|ReferenceError|TypeError|RangeError|AssertionError(?: \[[^\]]+\])?):[^\n]+/)?.[0] || (names.length ? "" : exception);
    const id = name.match(/^([a-z][\w-]+):/i)?.[1];
    const file = paths.find(path => id && path.split("/").at(-1).replace(/\.[^.]+$/, "") === id) ||
      paths.find(path => block.includes(path)) || "";
    const warning = warnings.find(row => row.file === file);
    const timeout = /No HTTP response within/.test(block) && /express|HTTP|request/i.test(name);
    let detail = warning?.message || testException ||
      (timeout ? "This request received no response. A middleware branch must send a response or call next()." : `The code did not satisfy this test: ${name}.`);
    let fix = warning
      ? "Keep return and its response expression on the same line, or wrap the expression in return (...). Then test again."
      : timeout ? "Check every middleware branch for a missing response or next() call. Then test again."
        : "Open the affected file, repair the failed behaviour and select Test runtime again. Full assertion details are available in Logs.";
    if (!warning && id === "express-middleware" && /A supplied x-owner-id must pass/.test(block)) {
      detail = "A request with x-owner-id was rejected instead of reaching the protected route.";
      fix = "Read the x-owner-id header, reject missing owners and call next() for a supplied owner.";
    }
    const existing = diagnostics.find(row => row.file === file && row.message === detail);
    if (existing) existing.tests.push(name);
    else diagnostics.push({ file, message: detail, fix, tests: [name] });
  }
  return {
    kind: "code",
    title: mode === "test" ? "Tests found code errors" : "Application code error",
    message: mode === "test" ? "The runtime ran your tests. Fix the code issues below, then test again." : "The application reported a code error. Fix the issue below, then run it again.",
    diagnostics: diagnostics.slice(0, 4),
  };
}
