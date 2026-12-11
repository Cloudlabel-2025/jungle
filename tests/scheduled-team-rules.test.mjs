import test from "node:test";
import assert from "node:assert/strict";
import { chooseUnservedLeader, technicalRoles, previewDate, sharedSupportAllowance } from "../lib/scheduled-team-rules.js";
test("unserved draws exhaust a cycle before resetting and retain legacy/newcomer service history", () => {
  const members = ["a", "b", "c"], history = [{ leaderId: "a" }];
  const draw = chooseUnservedLeader(members, history, () => 0);
  assert.equal(draw.leaderId, "b"); assert.deepEqual(draw.candidates, ["b", "c"]);
  const next = chooseUnservedLeader(members, [...history, draw], () => 0);
  assert.equal(next.leaderId, "c");
  const reset = chooseUnservedLeader(members, [...history, draw, next], () => 2);
  assert.equal(reset.cycle, 2); assert.equal(reset.leaderId, "c");
  const newcomer = chooseUnservedLeader([...members, "d"], [...history, draw, next], () => 0);
  assert.equal(newcomer.cycle, 1); assert.equal(newcomer.leaderId, "d");
});
test("technical ownership rotates without granting temporary TL and support quotas are team-wide", () => {
  for (const count of [3, 4, 5]) for (let sprint = 1; sprint <= 5; sprint++) {
    const rows = technicalRoles(["a", "b", "c", "d", "e"].slice(0, count), sprint);
    assert.ok(rows.every(row => !row.roleCodes.includes("TEAM_LEAD")));
    assert.ok(rows.some(row => row.roleCodes.includes("FULL_STACK")));
  }
  assert.deepEqual([5, 4, 3, 2, 1].map(sharedSupportAllowance), [0, 1, 2, 0, 0]);
  assert.equal(previewDate("2026-11-16"), "2026-11-14");
});
