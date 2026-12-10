import test from "node:test";
import assert from "node:assert/strict";
import {
  academyWorkStars,
  academyLevelResult,
} from "../lib/academy-results.js";
import { buildAcademyMap } from "../lib/academy-map.js";
import { academyLevels } from "../lib/academy-curriculum.js";
import {
  defaultMapPoint,
  consecutiveMapPositions,
  missionMapPoint,
  missionMapWidth,
  validateMapPositions,
} from "../lib/mission-map.js";

const tasks = (grades) =>
  grades.map((stars, slot) => ({
    _id: `task-${slot}`,
    userId: "player",
    core: true,
    level: 3,
    slot,
    state: "ACCEPTED",
    review: { decision: "ACCEPT", checks: [true, true], stars },
  }));
test("stars require accepted evidence; previous verified reviews remain valid", () => {
  assert.equal(academyWorkStars({ state: "REVIEW", review: { stars: 3 } }), 0);
  assert.equal(academyWorkStars({ state: "ACCEPTED" }), null);
  assert.equal(
    academyWorkStars({
      state: "ACCEPTED",
      review: { decision: "ACCEPT", checks: [true, false] },
    }),
    null,
  );
  assert.equal(
    academyWorkStars({
      state: "ACCEPTED",
      review: { decision: "ACCEPT", checks: [true, true] },
    }),
    3,
  );
  assert.equal(academyWorkStars(tasks([2])[0]), 2);
  assert.equal(academyWorkStars({state:"ACCEPTED",staffApprovalRequired:false,review:{stars:3},levelReview:{decision:"ACCEPT",stars:1}}),1,"A discontinued player's staff grade is preserved");
});
test("team stars require five accepted core tasks; corrections never change clearance", () => {
  assert.equal(academyLevelResult(tasks([3, 3, 3, 3, 3]), 3).stars, 3);
  const work = tasks([3, 3, 3, 2, 1]);
  assert.deepEqual(academyLevelResult(work, 3), {
    complete: true,
    tasksComplete: true,
    approvalPending: false,
    pendingValidation: false,
    stars: 2,
  });
  assert.equal(academyLevelResult(work.slice(1), 3).complete, false);
  work[0].review = undefined;
  assert.deepEqual(academyLevelResult(work, 3), {
    complete: true,
    tasksComplete: true,
    approvalPending: false,
    pendingValidation: true,
    stars: null,
  });
  const map = buildAcademyMap({ _id: "player", teamId: "team" }, {definition:{levels:academyLevels}}, work);
  assert.equal(map[2].state, "CLEARED");
  assert.equal(map[3].state, "AVAILABLE");
  assert.equal(buildAcademyMap({_id:"player",teamId:"team"},null,work)[3].state,"AVAILABLE","The published next module becomes available after the preceding level clears");
  assert.ok(
    map[2].tasks.every(
      (task) => task.mine && task.objective.includes(map[2].goal),
    ),
  );
  assert.equal(map[1].tasks.length, 0);
  assert.ok(!JSON.stringify(map).includes('"checks"'));
});
test("full-stack trail stays long with consecutive levels and retains authored and legacy coordinates", () => {
  const levels = buildAcademyMap({ _id: "player" }, null);
  assert.ok(missionMapWidth(levels) > 10000);
  const points = levels.map((level, index) => defaultMapPoint(index, level));
  assert.ok(
    points.every(
      (point, index) => index === 0 || point.x > points[index - 1].x,
    ),
  );
  assert.ok(new Set(points.map((point) => point.y)).size >= 3);
  const positions = Object.fromEntries(
    levels.map((level, index) => [level._id, points[index]]),
  );
  assert.deepEqual(
    validateMapPositions(
      positions,
      levels.map((level) => level._id),
    ),
    positions,
  );
  const saved = { [levels[0]._id]: { x: 900, y: 40 } };
  assert.deepEqual(missionMapPoint(levels[0], saved, 0, 720), {
    x: 900,
    y: 364,
    labelPlacement: "below",
  });
  assert.deepEqual(defaultMapPoint(1), { x: 620, y: 28 });
  const authored = {
    [levels[0]._id]: { x: 1900, y: 30 },
    [levels[1]._id]: { x: 500, y: 80 },
  };
  const frozen = structuredClone(authored);
  const consecutive = consecutiveMapPositions(levels, authored);
  assert.ok(consecutive[levels[0]._id].x < consecutive[levels[1]._id].x);
  assert.equal(consecutive[levels[0]._id].y, 30);
  assert.deepEqual(authored, frozen);
});
