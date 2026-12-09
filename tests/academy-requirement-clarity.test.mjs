import test from "node:test";
import assert from "node:assert/strict";
import { learningCatalog } from "../lib/academy-learning-catalog.js";
import { teamFoundationVersion } from "../lib/academy-foundation.js";
import { foundationReference, publicFoundation, checkFoundation } from "../lib/academy-foundation-project.js";
import { checkRuntimeContract } from "../lib/foundation-runtime-checker.js";
import { taskRequirementDetails } from "../lib/academy-task-requirements.js";
import { alumniCheckpoints } from "../lib/alumni-curriculum.js";

function assignments() {
  return [1, 2].flatMap(level => Array.from({ length: 25 }, (_, i) => ({
    assignmentVersion: teamFoundationVersion, enrollmentId: "clarity-audit", seed: "clarity",
    level, slot: Math.floor(i / 5), taskIndex: i % 5,
  })));
}

test("all 50 task instructions publish the same detailed requirements as their executable runtime contract", () => {
  const seen = new Set();
  for (const work of assignments()) {
    const reference = foundationReference(work), brief = publicFoundation(work);
    const id = reference.task.id;
    seen.add(id);
    const runtimeRules = brief.runtimeContract.files[reference.task.file].requirements;
    for (const requirement of taskRequirementDetails[id]) {
      assert.ok(brief.requirements.includes(requirement), `${id}: Objectives requirement missing`);
      assert.ok(brief.guidance.requirements.includes(requirement), `${id}: Guide requirement missing`);
      assert.ok(runtimeRules.includes(requirement), `${id}: runtime requirement missing`);
    }
    assert.doesNotMatch(brief.requirements.join(" "), /inside the Crew label/);
  }
  assert.equal(seen.size, learningCatalog.length);
  assert.equal(seen.size, 50);
});

test("crew form accepts nested and linked labels and rejects the actual label-only mistake in both checks", () => {
  const work = assignments().find(work => foundationReference(work).task.id === "react-form");
  const reference = foundationReference(work), brief = publicFoundation(work), file = reference.task.file;
  const start = "import React,{useState} from 'react';export default function Form(){const [name,set]=useState('Crew');return ";
  const input = '<input id="crew-name" value={name} onChange={e=>set(e.target.value)}/>';
  const cases = [
    [true, `<label>Crew${input}<output>{name}</output></label>`],
    [true, `<div><label htmlFor="crew-name">Crew</label>${input}<output>{name}</output></div>`],
    [false, `<div><label htmlFor="crew-name">Crew {name}</label>${input}</div>`],
    [false, `<label>Crew${input}<output>Crew {name}</output></label>`],
  ];
  for (const [expected, jsx] of cases) {
    const files = { ...reference.files, [file]: `${start}${jsx};}` };
    assert.equal(checkFoundation(work, files).passed, expected, jsx);
    assert.equal(checkRuntimeContract(brief.runtimeContract, files).length === 0, expected, jsx);
  }
});

test("level 3 exposes its submission integrity rules and the request/response interfaces used by published tests", () => {
  for (const checkpoint of alumniCheckpoints) {
    const text = checkpoint.requirements.join(" ");
    assert.match(text, /course-tests\/ unchanged/);
    assert.match(text, /test, test:mongo and test:all/);
    assert.match(text, /30–4000/);
    assert.match(text, /20–8000/);
  }
  const byFile = Object.fromEntries(alumniCheckpoints.map(t => [t.artifacts[0], t.requirements.join(" ")]));
  assert.match(byFile["server/services/session.js"], /hashPassword\(password\)/);
  assert.match(byFile["server/routes/registration.js"], /account:\{id,email/);
  assert.match(byFile["server/routes/session.js"], /token,account:/);
  assert.match(byFile["server/routes/recovery.js"], /\{token,password\}/);
});
