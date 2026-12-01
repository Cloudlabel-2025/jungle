import test from "node:test";
import assert from "node:assert/strict";
import {
  checkFoundation,
  foundationReference,
  foundationFiles,
  publicFoundation,
} from "../lib/academy-foundation-project.js";
import {
  teamFoundationVersion,
  assignmentRole,
} from "../lib/academy-foundation.js";
import { canonicalFoundationSource as canonical } from "../lib/foundation-source-contract.js";
const assignments = [];
for (const level of [1, 2])
  for (let slot = 0; slot < 5; slot++)
    for (let taskIndex = 0; taskIndex < 5; taskIndex++) {
      const work = {
        assignmentVersion: teamFoundationVersion,
        enrollmentId: "contract-tests",
        level,
        slot,
        taskIndex,
        seed: `${slot}-${taskIndex}`,
      };
      work.missionRole = assignmentRole(work);
      assignments.push(work);
    }
function task(id) {
  const work = assignments.find(
    (work) => foundationReference(work).task.id === id,
  );
  assert.ok(work);
  return { work, reference: foundationReference(work) };
}
test("all 50 tasks accept formatting-only changes and retain detailed, task-specific requirements", () => {
  for (const work of assignments) {
    const reference = foundationReference(work),
      path = reference.task.file,
      files = { ...reference.files };
    files[path] += /\.html$/.test(path)
      ? "\n<!-- formatting -->"
      : /\.css$/.test(path)
        ? "\n/* formatting */"
        : "\n// formatting\n";
    const result = checkFoundation(work, files);
    assert.equal(
      result.passed,
      true,
      reference.task.id +
        JSON.stringify(result.checks.filter((c) => !c.passed)),
    );
    assert.equal(publicFoundation(work).investigation.files[0].path, path);
    assert.equal(
      checkFoundation(work, foundationFiles(work)).passed,
      false,
      reference.task.id,
    );
  }
});
test("equivalent safe-text repairs, including the CHC return-chain style, pass without exposing source or executing callbacks", () => {
  const { work, reference } = task("safe-text"),
    path = reference.task.file;
  const source = `export default function repair(name) {
    if (name == null) return '';
    return String(name).replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  }`;
  const files = { ...reference.files, [path]: source };
  assert.equal(checkFoundation(work, files).passed, true);
  for (const incorrect of [
    source.replace("'&amp;'", "'&'"),
    source.replace("/[&<>\"']/g", "/[<>\"']/g"),
    source.replace(
      "return String(name)",
      "globalThis.__learnerExecuted=true; return String(name)",
    ),
  ])
    assert.equal(
      checkFoundation(work, { ...files, [path]: incorrect }).passed,
      false,
    );
  assert.equal(globalThis.__learnerExecuted, undefined);
});
test("local identifier names and immutable let declarations do not change a grade", () => {
  const { work, reference } = task("schema-defaults"),
    path = reference.task.file;
  const source =
    "export default function repair(document) { let hidden = document.archived ?? false; let state = document.status ?? 'open'; return {...document,archived:hidden,status:state}; }";
  assert.equal(
    checkFoundation(work, { ...reference.files, [path]: source }).passed,
    true,
  );
  const mutation =
    "export default function solve(input) {input.archived ??= false;input.status ??= 'open';return input;}";
  const result = checkFoundation(work, {
    ...reference.files,
    [path]: mutation,
  });
  assert.equal(result.passed, false);
  assert.equal(
    result.checks.flatMap((c) => c.errors).find((e) => e.file === path).field,
    "Input document immutability",
  );
  assert.match(
    publicFoundation(work).requirements.join(" "),
    /new document.*original input/i,
  );
});
test("CSS formatting/order is accepted without ignoring cascade, important flags, quoted strings or changed values", () => {
  assert.equal(
    canonical(
      "a.css",
      ".camp {gap: 1rem; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));}",
    ),
    canonical(
      "a.css",
      ".camp{ grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:1rem;}",
    ),
  );
  assert.notEqual(
    canonical("a.css", ".camp{gap:1rem}"),
    canonical("a.css", ".camp{gap:1rem!important}"),
  );
  assert.notEqual(
    canonical("a.css", '.camp{content:"a, b"}'),
    canonical("a.css", '.camp{content:"a,b"}'),
  );
  assert.notEqual(
    canonical("a.css", ".camp{margin:0;margin-left:1rem}"),
    canonical("a.css", ".camp{margin-left:1rem;margin:0}"),
  );
  assert.equal(
    canonical("a.json", '{"a":1,"b":2}'),
    canonical("a.json", '{"b":2,"a":1}'),
  );
});
test("real CHC error patterns explain the exact field, syntax failure and unrelated module", () => {
  const { work, reference } = task("express-params"),
    path = reference.task.file;
  const files = {
    ...reference.files,
    [path]: reference.files[path].replace(
      "res.json(body);",
      "res.json = body;",
    ),
  };
  let result = checkFoundation(work, files);
  let error = result.checks
    .flatMap((c) => c.errors)
    .find((e) => e.file === path);
  assert.equal(error.field, "JSON response method");
  assert.match(error.details.found, /instead of sending/);
  assert.match(error.details.expected, /surrounding spaces/);
  files[path] =
    "export default function solve(input) { const type = typeof input === 'string' ? input; Const ok = true; }";
  error = checkFoundation(work, files)
    .checks.flatMap((c) => c.errors)
    .find((e) => e.file === path);
  assert.equal(error.field, "File syntax");
  assert.match(error.details.found, /Unexpected token/);
  files[path] = reference.files[path];
  files["server/missions/backend/express-json.js"] +=
    "\nthrow Error('break unrelated task');";
  error = checkFoundation(work, files)
    .checks.flatMap((c) => c.errors)
    .find((e) => e.file !== path);
  assert.equal(error.field, "Unrelated project file");
  assert.match(error.details.fix, /Undo unrelated edits/);
  assert.equal(result.verification, "SOURCE_CONTRACT");
});
