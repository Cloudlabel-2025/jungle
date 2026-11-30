import test from "node:test";
import assert from "node:assert/strict";
import { missionDialogue } from "../lib/mission-dialogue.js";

const work = Object.freeze({
  _id: "own-task",
  kind: "FOUNDATION",
  state: "WORKING",
  level: 1,
  taskIndex: 2,
  missionRole: "DATABASE",
  puzzle: {
    title: "Restore camp persistence",
    goal: "Repair the schema.",
    requirements: ["Validate the name", "Persist the record"],
  },
});

test("mission dialogue bases validation guidance on actual checks and field diagnostics", () => {
  const unchecked = missionDialogue(work, { topic: "status" });
  assert.match(unchecked.text, /haven't checked/);
  assert.equal(unchecked.mood, "ready");
  const result = {
    passed: false,
    checks: [
      {
        passed: false,
        label: "Schema",
        errors: [
          {
            field: "server/model.js",
            details: {
              found: "Name accepts empty text.",
              fix: "Require a nonempty name.",
            },
          },
        ],
      },
    ],
  };
  const failure = missionDialogue(work, { topic: "status", result });
  assert.equal(failure.mood, "sad");
  for (const text of [
    "server/model.js",
    "Name accepts empty text.",
    "Require a nonempty name.",
  ])
    assert.ok(failure.text.includes(text));
  const pass = missionDialogue(work, {
    topic: "status",
    result: { passed: true },
    explanation: "I made the schema require a nonempty name.",
  });
  assert.equal(pass.mood, "cheer");
  assert.match(pass.text, /explanation is ready/);
  assert.doesNotMatch(pass.text, /work is accepted|earned.*XP/);
});

test("requirements paginate, and a role-switch celebration only uses an accepted task cue", () => {
  const second = missionDialogue(work, { topic: "checklist", step: 1 });
  assert.equal(second.total, 2);
  assert.equal(second.page, 2);
  assert.match(second.text, /Persist the record/);
  assert.equal(
    missionDialogue(work, { cue: { targetWorkId: "another-task" } }).mood,
    "wave",
  );
  const cue = {
    targetWorkId: "own-task",
    taskName: "task 2",
    role: "BACKEND",
    reward: { xp: 20, trophies: 3 },
  };
  const reaction = missionDialogue(work, { cue });
  assert.equal(reaction.mood, "celebrate");
  assert.match(reaction.text, /20 XP and 3 trophies/);
  assert.match(reaction.text, /switching to Database/);
  assert.equal(missionDialogue(work, { cue, busy: true }).topic, "working");
  assert.equal(work.state, "WORKING");
});

test("build missions explain staff review rather than offering nonexistent code checks", () => {
  const build = { ...work, kind: "BUILD", state: "REVIEW" };
  assert.match(missionDialogue(build).text, /Guide will verify/);
  const returned = missionDialogue(
    {
      ...build,
      state: "WORKING",
      review: { decision: "RETURN", reason: "Add a real API test." },
    },
    { topic: "status" },
  );
  assert.match(returned.text, /Add a real API test/);
  assert.doesNotMatch(returned.text, /Run checks/);
  assert.equal(returned.mood, "sad");
  assert.equal(
    missionDialogue({ ...work, state: "ACCEPTED" }).mood,
    "celebrate",
  );
});
