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

test("Premothan's correct inline schema-default return and equivalent JSON record styles pass", () => {
  const { work, reference } = task("schema-defaults"),
    path = reference.task.file;
  const variants = [
    `export default function solve(input) { return { ...input, archived: input.archived ?? false, status: input.status ?? "open" }; }`,
    `export default (record) => ({...record,status:record.status ?? 'open',archived:record.archived ?? false});`,
    `export default function repair(document) { const source = document; const result = {...source, status: source.status ?? 'open', archived: source.archived ?? false}; return result; }`,
    `export default function solve(input) { const archived=input['archived'] ?? false, status=input['status'] ?? 'open'; return {...input,archived,status}; }`,
  ];
  for (const source of variants) {
    const files = { ...reference.files, [path]: source },
      before = JSON.stringify(files);
    const result = checkFoundation(work, files);
    assert.equal(
      result.passed,
      true,
      source + JSON.stringify(result.checks.filter((c) => !c.passed)),
    );
    assert.equal(
      JSON.stringify(files),
      before,
      "grading never rewrites a student's code",
    );
  }
  const other = task("express-params");
  assert.equal(
    checkFoundation(other.work, {
      ...other.reference.files,
      [path]: variants[0],
    }).passed,
    true,
    "an equivalent schema repair must not break another task's shared regression check",
  );
  // Trusted, hand-written fixture demonstrates the required plain-document
  // behaviour without executing downloaded learner code in the application.
  const solve = (input) => ({
    ...input,
    archived: input.archived ?? false,
    status: input.status ?? "open",
  });
  for (const input of [
    {},
    { archived: false },
    { archived: true, status: "closed", name: "Tent" },
    { archived: null, status: null },
    { archived: false, status: "" },
  ]) {
    const before = structuredClone(input),
      result = solve(Object.freeze(input));
    assert.deepEqual(input, before);
    assert.notEqual(result, input);
    assert.deepEqual(result, {
      ...before,
      archived: before.archived ?? false,
      status: before.status ?? "open",
    });
  }
});

test("schema-default equivalence does not accept wrong defaults, input mutation, lost fields or executable side effects", () => {
  const { work, reference } = task("schema-defaults"),
    path = reference.task.file;
  const invalid = [
    "export default function solve(input){return {...input,archived:input.archived||false,status:input.status||'open'};}",
    "export default function solve(input){return {archived:input.archived??false,status:input.status??'open'};}",
    "export default function solve(input){return {archived:input.archived??false,status:input.status??'open',...input};}",
    "export default function solve(input){input.archived??=false;input.status??='open';return input;}",
    "export default function solve(input){globalThis.__schemaLearnerRan=true;return {...input,archived:input.archived??false,status:input.status??'open'};}",
    "export default function solve(input){return {...input,archived:input.archived??true,status:input.status??'closed'};}",
  ];
  for (const source of invalid)
    assert.equal(
      checkFoundation(work, { ...reference.files, [path]: source }).passed,
      false,
      source,
    );
  assert.equal(globalThis.__schemaLearnerRan, undefined);
  const copy =
    "export default function solve(input){const result={...input};result.archived??=false;result.status??='open';return result;}";
  const errors = checkFoundation(work, {
    ...reference.files,
    [path]: copy,
  }).checks.flatMap((c) => c.errors);
  assert.equal(errors.length, 0, 'a correct repair made on a new copy is valid');
  assert.ok(
    errors.every((error) => error.field !== "Input document immutability"),
    "do not falsely accuse a new copy of mutating the original input",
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
  assert.match(error.field, /HTTP response/);
  assert.match(error.details.found, /"sent":false/);
  assert.match(error.details.expected, /"welcome":"Crew"/);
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
  assert.equal(error.field, "Task execution");
  assert.match(error.details.found, /break unrelated task/);
  assert.equal(result.verification, "BEHAVIOR_AND_INTEGRITY");
});
