import test from "node:test";
import assert from "node:assert/strict";
import { readFile, mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { spawn } from "node:child_process";
import { resolve, join, sep } from "node:path";
import { teamFoundationVersion, assignmentRole } from "../lib/academy-foundation.js";
import { foundationReference, publicFoundation, checkFoundation } from "../lib/academy-foundation-project.js";
import { checkRuntimeContract } from "../lib/foundation-runtime-checker.js";
import { foundationRuntimeFiles } from "../lib/foundation-runtime-files.js";
import { foundationProjectRuntimeContract } from "../lib/academy-team-foundation.js";
import { taskRequirementDetails } from "../lib/academy-task-requirements.js";
import { runtimeFailure } from "../lib/foundation-runtime-status.js";

function workAt(level, slot, taskIndex) {
  const work = { assignmentVersion: teamFoundationVersion, enrollmentId: "runtime-parity", seed: "parity", level, slot, taskIndex };
  return { ...work, missionRole: assignmentRole(work) };
}

test("all 50 visible task contracts agree with runtime and official checks for solved and unfinished code", () => {
  const ids = new Set();
  for (const level of [1, 2]) for (let slot = 0; slot < 5; slot++) for (let index = 0; index < 5; index++) {
    const work = workAt(level, slot, index);
    const reference = foundationReference(work), puzzle = publicFoundation(work);
    ids.add(reference.task.id);
    assert.ok(taskRequirementDetails[reference.task.id]?.length, reference.task.id);
    assert.ok(puzzle.runtimeContract, reference.task.id);
    for (const files of [reference.files, puzzle.files]) {
      assert.equal(checkRuntimeContract(puzzle.runtimeContract, files).length === 0, checkFoundation(work, files).passed, reference.task.id);
    }
    for (const rule of Object.values(puzzle.runtimeContract.files)) {
      if (!rule.behavior) continue;
      assert.equal(Object.hasOwn(rule.behavior.task, "source"), false, "Never publish reference solutions");
      assert.equal(Object.hasOwn(rule.behavior, "source"), false);
    }
    assert.match(puzzle.requirements.join(" "), /original inputs unchanged/);
  }
  assert.equal(ids.size, 50);
});

test("team runtime uses the shared build's assignment metadata rather than another player's private task", () => {
  const works = [workAt(1, 0, 0), workAt(1, 0, 1)];
  const reference = foundationReference(works[0]);
  const contract = foundationProjectRuntimeContract({ files: reference.files }, works, 1);
  assert.ok(contract);
  assert.equal(contract.task.id, reference.task.id);
  assert.deepEqual(checkRuntimeContract(contract, reference.files), []);
});

test("private checker initialization failures are environment problems, not learner failures", () => {
  const result = runtimeFailure("VOW_RUNTIME_UNAVAILABLE: WebAssembly initialization failed\nnot ok 1 - .vow-runtime/check.test.mjs\n# fail 1", { phase: "testing" });
  assert.equal(result.kind, "environment");
  assert.deepEqual(result.diagnostics, []);
});

test("runtime rejects unstated-before edge cases and accepts valid alternative implementations exactly like the grader", () => {
  const mutations = {
    "owner-header": "export default input=>{const owner=typeof input==='string'?input.trim():'';return owner&&!owner.includes(',')?{ok:true,status:200,owner}:{ok:false,status:401,owner:null};}",
    "retry-after": "export default x=>({status:429,headers:{'Retry-After':String(Math.max(0,Math.ceil((x.resetAt-x.now)/1000)))}});",
    "owner-filter": "export default x=>x.rows.filter(row=>row.ownerId===x.ownerId);",
    "react-form": "import React,{useState} from 'react';export default function Form(){const [name,set]=useState('');return <label>Crew<input value={name} onChange={e=>set(e.target.value)}/><output>{name}</output></label>;}",
  };
  for (const level of [1, 2]) for (let slot = 0; slot < 5; slot++) for (let index = 0; index < 5; index++) {
    const work = workAt(level, slot, index), reference = foundationReference(work);
    const replacement = mutations[reference.task.id];
    if (!replacement) continue;
    const contract = publicFoundation(work).runtimeContract;
    const bad = { ...reference.files, [reference.task.file]: replacement };
    assert.equal(checkFoundation(work, bad).passed, false);
    assert.ok(checkRuntimeContract(contract, bad).some(error => error.file === reference.task.file));
    if (reference.task.id === "owner-header") {
      assert.match(publicFoundation(work).requirements.join(" "), /1–80/);
      const good = { ...bad, [reference.task.file]: replacement.replace("owner&&!owner", "owner&&owner.length<=80&&!owner") };
      assert.equal(checkFoundation(work, good).passed, true);
      assert.deepEqual(checkRuntimeContract(contract, good), []);
    }
    const shared = { ...reference.files, "package.json": reference.files["package.json"].replace('"scripts"', '"changed":true,"scripts"') };
    assert.equal(checkFoundation(work, shared).passed, false);
    assert.ok(checkRuntimeContract(contract, shared).length);
  }
});

test("the bundled private Node runner displays the actual owner boundary failure without modifying learner files", { timeout: 30000 }, async () => {
  let work, reference;
  outer: for (let slot = 0; slot < 5; slot++) for (let index = 0; index < 5; index++) {
    work = workAt(1, slot, index); reference = foundationReference(work);
    if (reference.task.id === "owner-header") break outer;
  }
  const files = { ...reference.files, [reference.task.file]: "export default x=>{const owner=typeof x==='string'?x.trim():'';const ok=!!owner&&!owner.includes(',');return {ok,status:ok?200:401,owner:ok?owner:null};}" };
  const before = JSON.stringify(files);
  const options = { contract: publicFoundation(work).runtimeContract, checkerSource: await readFile("public/vendor/foundation-runtime-checker.mjs", "utf8") };
  const runtime = foundationRuntimeFiles(files, options);
  assert.equal(JSON.stringify(files), before);
  const parent = resolve("tmp"), directory = await mkdtemp(join(parent, "parity-runner-"));
  try {
    for (const [path, source] of Object.entries(runtime).filter(([path]) => path.startsWith(".vow-runtime/") || path === "package.json")) {
      const target = join(directory, path);
      await mkdir(resolve(target, ".."), { recursive: true });
      await writeFile(target, source);
    }
    const env = { ...process.env }; delete env.NODE_TEST_CONTEXT;
    const child = spawn(process.execPath, ["--test", ".vow-runtime/check.test.mjs"], { cwd: directory, env, windowsHide: true });
    let output = "";
    child.stdout.on("data", chunk => output += chunk); child.stderr.on("data", chunk => output += chunk);
    const timer = setTimeout(() => child.kill(), 25000);
    const code = await new Promise((done, reject) => { child.once("exit", done); child.once("error", reject); });
    clearTimeout(timer);
    assert.equal(code, 1, output);
    assert.match(output, /owner-header/);
    assert.match(output, /Task behaviour · case 7/);
    assert.match(output, /Expected:/);
    assert.doesNotMatch(output, /ERR_MODULE_NOT_FOUND/);
  } finally {
    if (!resolve(directory).startsWith(parent + sep)) throw Error("Unexpected test directory");
    await rm(directory, { recursive: true, force: true });
  }
});
