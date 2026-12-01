import test from "node:test";
import assert from "node:assert/strict";
import { learningCatalog } from "../lib/academy-learning-catalog.js";
import { academyTaskGuides } from "../lib/academy-task-guidance.js";
import {
  assignmentRole,
  teamFoundationVersion,
  individualVersion,
} from "../lib/academy-foundation.js";
import {
  foundationReference,
  publicFoundation,
  checkFoundation,
} from "../lib/academy-foundation-project.js";
import { foundationClue } from "../lib/foundation-conversation.js";

function assignments() {
  const rows = [];
  for (const level of [1, 2])
    for (let slot = 0; slot < 5; slot++)
      for (let taskIndex = 0; taskIndex < 5; taskIndex++) {
        const work = {
          enrollmentId: "current-guide-team",
          assignmentVersion: teamFoundationVersion,
          level,
          slot,
          taskIndex,
          seed: `saved-${slot}-${taskIndex}`,
        };
        work.missionRole = assignmentRole(work);
        work.puzzle = publicFoundation(work);
        rows.push(work);
      }
  return rows;
}

test("all 50 current assignments have their own requirements, observation and three gradual clues without changing their source or grading", () => {
  assert.deepEqual(
    Object.keys(academyTaskGuides).sort(),
    learningCatalog.map((task) => `${task.level}:${task.id}`).sort(),
  );
  const requirementSets = new Set(),
    clueSets = [new Set(), new Set(), new Set()];
  for (const work of assignments()) {
    const { puzzle } = work,
      reference = foundationReference(work),
      guide = puzzle.guidance;
    assert.equal(guide.assignmentId, reference.task.id);
    assert.equal(guide.file, reference.task.file);
    assert.deepEqual(
      Object.keys(guide).sort(),
      [
        "requirements",
        "clues",
        "observe",
        "file",
        "title",
        "assignmentId",
      ].sort(),
    );
    assert.equal(guide.clues.length, 3);
    assert.equal(new Set(guide.clues).size, 3);
    requirementSets.add(JSON.stringify(puzzle.requirements));
    for (let tier = 0; tier < 3; tier++) {
      const clue = foundationClue(work, undefined, tier);
      assert.equal(clue.text, guide.clues[tier]);
      assert.equal(clue.file, reference.task.file);
      clueSets[tier].add(clue.text);
      for (const repair of reference.task.repairs)
        if (repair.trim().length > 20)
          assert.equal(
            clue.text.includes(repair.trim()),
            false,
            "A clue must not disclose a repair statement",
          );
    }
    const result = checkFoundation(work, puzzle.files);
    const failed = result.checks.find(
      (check) =>
        !check.passed &&
        check.errors.some((error) => error.file === guide.file),
    );
    assert.ok(failed);
    const clue = foundationClue(work, result, 1);
    if (!failed.errors.some((error) => error.field === "File syntax"))
      assert.equal(clue.text, guide.clues[1]);
    assert.equal(checkFoundation(work, reference.files).passed, true);
    if (reference.task.request) {
      assert.equal(puzzle.output.status, reference.task.status);
      assert.equal(puzzle.output.input.method, reference.task.request.method);
      assert.equal(
        puzzle.output.input.path,
        `/api/mission/${reference.task.id}${reference.task.request.path}`,
      );
    }
    if (reference.task.expected === reference.task.goal) assert.deepEqual(puzzle.output.expected, guide.requirements);
  }
  assert.equal(requirementSets.size, 50);
  clueSets.forEach((set) => assert.equal(set.size, 50));
});

test("guidance follows the failing file and distinguishes React state, effect cleanup, Express middleware and Node configuration", () => {
  const works = assignments(),
    byId = (id) => works.find((work) => work.puzzle.assignmentId === id);
  assert.match(
    foundationClue(byId("react-state"), undefined, 1).text,
    /state|count/,
  );
  assert.match(
    foundationClue(byId("react-effect"), undefined, 1).text,
    /cleanup|pending/,
  );
  assert.match(
    foundationClue(byId("express-middleware"), undefined, 1).text,
    /Middleware|request/,
  );
  assert.match(
    foundationClue(byId("node-file"), undefined, 1).text,
    /module|fixture/,
  );
  const work = byId("react-state");
  assert.equal(
    foundationClue(work, {
      passed: false,
      checks: [{ passed: false, label: work.puzzle.guidance.title }],
    }).text,
    work.puzzle.guidance.clues[0],
  );
  const result = {
    passed: false,
    checks: [
      {
        passed: false,
        label: "Other crew contract",
        errors: [{ file: "server/repository.js" }],
      },
    ],
  };
  assert.match(foundationClue(work, result).text, /owner|records/);
  assert.notEqual(
    foundationClue(work, result).text,
    work.puzzle.guidance.clues[0],
  );
  const syntax = {
    passed: false,
    checks: [
      {
        passed: false,
        errors: [{ file: work.puzzle.guidance.file, field: "File syntax" }],
      },
    ],
  };
  assert.match(foundationClue(work, syntax).text, /couldn't be read/);
  assert.match(foundationClue(work, syntax).text, /supply counter/);
  assert.doesNotMatch(
    academyTaskGuides["2:react-recovery"].requirements.join(" "),
    /input|form/,
  );
  assert.doesNotMatch(academyTaskGuides["1:semantic-camp"].observe, /submit/);
});

test("older curriculum work retains its saved contracts and fallback clues", () => {
  const work = {
    assignmentVersion: individualVersion,
    level: 1,
    slot: 0,
    taskIndex: 0,
    enrollmentId: "old-team",
    seed: "old",
    missionRole: "FRONTEND",
  };
  work.puzzle = publicFoundation(work);
  assert.equal(work.puzzle.guidance, undefined);
  assert.equal(
    checkFoundation(work, foundationReference(work).files).passed,
    true,
  );
});
