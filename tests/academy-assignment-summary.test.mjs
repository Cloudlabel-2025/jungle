import test from "node:test";
import assert from "node:assert/strict";
import { academyAssignmentSummary } from "../lib/academy-assignment-summary.js";
import {
  academyOwnsWork,
  requestedAcademyWork,
} from "../lib/academy-workspace.js";
import { preferredAcademyWork } from "../lib/academy-navigation.js";

const members = Array.from({ length: 4 }, (_, i) => ({ _id: `p${i}` }));
test("assignment guidance uses the current team rather than a fixed three-player example", () => {
  const data = {
    members,
    levels: [{ number: 2, tasksPerTeam: 25 }],
    works: [],
  };
  assert.deepEqual(academyAssignmentSummary(data, 2).split, [7, 6, 6, 6]);
  assert.deepEqual(
    academyAssignmentSummary({ ...data, members: members.slice(0, 3) }, 2)
      .split,
    [9, 8, 8],
  );
});
test("completed former contributions count once and preserve the actual six-task personal workloads", () => {
  const works = members.flatMap((p) =>
    Array.from({ length: 6 }, (_, i) => ({
      _id: `${p._id}-${i}`,
      userId: p._id,
      level: 1,
      state: "ACCEPTED",
    })),
  );
  works.push({
    _id: "former",
    userId: "departed",
    level: 1,
    state: "ACCEPTED",
  });
  works.push(
    { ...works[0], _id: "retry", retryAttempt: 1 },
    { ...works[0], _id: "archived", archivedAt: new Date() },
  );
  const before = JSON.stringify(works);
  const result = academyAssignmentSummary(
    { members, works, levels: [{ number: 1, tasksPerTeam: 25 }] },
    1,
  );
  assert.deepEqual(result.split, [6, 6, 6, 6]);
  assert.equal(result.retained, 1);
  assert.equal(result.total, 25);
  assert.match(result.text, /Assigned split: 6, 6, 6, 6/);
  assert.match(result.text, /1 completed task is retained/);
  assert.equal(JSON.stringify(works), before);
});
test("a departed player's completed or submitted work never becomes someone else's editable task", () => {
  for (const state of ["ACCEPTED", "REVIEW"]) {
    const work = {
      _id: "former",
      userId: "departed",
      level: 1,
      state,
      canWork: true,
    };
    assert.equal(academyOwnsWork("p0", work, ["p0"]), false);
    assert.equal(requestedAcademyWork([work], "former", 1, "p0"), null);
    assert.equal(preferredAcademyWork([work], 1, "p0"), null);
    assert.equal(
      requestedAcademyWork([work], "former", 1, "staff", true),
      work,
    );
  }
  assert.equal(
    academyOwnsWork("p0", { userId: "p0", state: "ACCEPTED" }, ["p0"]),
    true,
  );
  assert.equal(
    academyOwnsWork("p0", { userId: "departed", state: "WORKING" }, ["p0"]),
    true,
  );
  assert.equal(
    academyOwnsWork(
      "p0",
      { userId: "departed", state: "WORKING", membershipPaused: true },
      ["p0"],
    ),
    false,
  );
  assert.equal(
    academyOwnsWork("p0", { userId: "p1", state: "WORKING" }, ["p0", "p1"]),
    false,
  );
});
