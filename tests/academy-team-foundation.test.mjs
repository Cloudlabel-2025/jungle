import test from "node:test";
import assert from "node:assert/strict";
import {
  assignmentRole,
  individualRole,
  teamFoundationVersion,
  learningVersion,
  individualRoles,
} from "../lib/academy-foundation.js";
import {
  foundationReference,
  foundationFiles,
  checkFoundation,
} from "../lib/academy-foundation-project.js";
import { individualTask } from "../lib/academy-individual-project.js";
import {
  initialFoundationProject,
  publishFoundationRepair,
  foundationProjectId,
} from "../lib/academy-team-foundation.js";
import { playerLevelGuide } from "../lib/academy-player-guide.js";

function roster(level = 1, count = 5) {
  return Array.from({ length: count * 5 }, (_, i) => {
    const work = {
      _id: `work-${level}-${i}`,
      enrollmentId: "academy:crew",
      level,
      slot: Math.floor(i / 5),
      taskIndex: i % 5,
      seed: `seed-${i}`,
      assignmentVersion: teamFoundationVersion,
      userId: `player-${Math.floor(i / 5)}`,
      originalUserId: `player-${Math.floor(i / 5)}`,
      kind: "FOUNDATION",
      state: "WORKING",
    };
    return { ...work, missionRole: assignmentRole(work) };
  });
}

test("each player visits five roles; each round has five different tasks and roles; old schedules remain pinned", () => {
  for (let slot = 0; slot < 5; slot++)
    assert.notEqual(assignmentRole({ ...roster(1)[0], slot, taskIndex: 4 }),
      assignmentRole({ ...roster(2)[0], slot, taskIndex: 0 }),
      "Crossing into Level 2 also changes responsibility");
  for (const level of [1, 2]) {
    const works = roster(level);
    assert.equal(new Set(works.map((w) => individualTask(w).id)).size, 25);
    assert.equal(new Set(works.map((w) => individualTask(w).file)).size, 25);
    for (let slot = 0; slot < 5; slot++)
      assert.deepEqual(
        works
          .filter((w) => w.slot === slot)
          .map(assignmentRole)
          .sort(),
        [...individualRoles].sort(),
      );
    for (let taskIndex = 0; taskIndex < 5; taskIndex++)
      assert.equal(
        new Set(
          works.filter((w) => w.taskIndex === taskIndex).map(assignmentRole),
        ).size,
        5,
      );
    for (const work of works) {
      assert.equal(
        assignmentRole({ ...work, seed: "new-retry" }),
        assignmentRole(work),
      );
      assert.equal(
        assignmentRole({ ...work, assignmentVersion: learningVersion }),
        individualRole(work.level, work.taskIndex, work.slot),
      );
      assert.equal(
        checkFoundation(work, foundationReference(work).files).passed,
        true,
      );
    }
    const guide=playerLevelGuide(level, "academy", teamFoundationVersion).steps.join(" ");
    assert.match(guide,/changing role across the curriculum/);
    assert.match(guide,/25 distinct team tasks/);
    assert.match(guide,/actual assignment split/);
    assert.match(guide,/one overall grade across all your tasks/);
  }
});

test("only verified assigned files enter the shared build; private saves, resets and retries cannot replace teammate contributions", () => {
  for (const count of [1, 2, 5]) {
    const works = roster(1, count),
      first = works[0],
      other = works[1];
    works[0].projectFiles = {
      ...foundationReference(first).files,
      "private-note.txt": "SECRET DRAFT",
    };
    const initial = initialFoundationProject(works, 1),
      before = structuredClone(initial);
    assert.equal(initial.files["private-note.txt"], undefined);
    assert.equal(Object.keys(initial.contributions).length, 0);
    assert.equal(
      initial.files[individualTask(first).file],
      foundationFiles({ ...first, projectFiles: undefined })[
        individualTask(first).file
      ],
    );
    const submitted = {
      ...foundationReference(first).files,
      "private-note.txt": "NOT PUBLISHED",
    };
    const merged = publishFoundationRepair(initial, first, submitted);
    assert.equal(merged.version, 1);
    assert.equal(
      merged.files[individualTask(first).file],
      submitted[individualTask(first).file],
    );
    assert.equal(
      merged.files[individualTask(other).file],
      initial.files[individualTask(other).file],
    );
    assert.equal(merged.files["private-note.txt"], undefined);
    assert.deepEqual(initial, before);
    // Reset generates a private starter and never touches the shared checkpoint.
    foundationFiles({ ...first, projectFiles: undefined });
    assert.equal(merged.version, 1);
    const retry = publishFoundationRepair(
      merged,
      { ...first, _id: "retry", retryAttempt: 1 },
      foundationFiles(first),
    );
    assert.equal(retry.published, false);
    assert.deepEqual(retry.files, merged.files);
    assert.notEqual(
      foundationProjectId("academy:crew", 1),
      foundationProjectId("academy:crew", 2),
    );
    assert.notEqual(foundationProjectId("academy:crew", 1), "academy:crew");
  }
});

test("25 published repairs converge to the same complete project for every teammate", () => {
  for (const level of [1, 2]) {
    const works = roster(level);
    let project = initialFoundationProject(works, level);
    for (const work of works)
      project = publishFoundationRepair(
        project,
        work,
        foundationReference(work).files,
      );
    assert.equal(project.version, 25);
    assert.equal(Object.keys(project.contributions).length, 25);
    for (const work of works) {
      const expected = foundationReference(work).files;
      for (const path of Object.keys(expected))
        if (path !== "public/assignment.json")
          assert.equal(project.files[path], expected[path], path);
    }
  }
});
