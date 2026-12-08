import test from "node:test";
import assert from "node:assert/strict";
import {
  academyTeamScoreBreakdown,
  academyTeamStars,
  academyLevelResult,
} from "../lib/academy-results.js";
import {
  academyPersonalResult,
  academyReward,
} from "../lib/academy-rewards.js";

test("75 available team points are split into three inclusive score bands", () => {
  for (const [points, stars] of [
    [0, 0],
    [1, 1],
    [25, 1],
    [26, 2],
    [50, 2],
    [51, 3],
    [75, 3],
  ])
    assert.equal(academyTeamStars(points), stars);
  for (const invalid of [-1, 76, NaN, 2.5, "51", null])
    assert.equal(academyTeamStars(invalid), null);
});
const tasks = (points) =>
  Array.from({ length: 25 }, (_, i) => ({
    _id: `t${i}`,
    userId: "player",
    level: 1,
    core: true,
    expectedCoreTasks: 25,
    state: "ACCEPTED",
    staffApprovalRequired: true,
    levelReview: {
      decision: "ACCEPT",
      stars: 1 + Math.min(2, Math.max(0, points - 25 - i * 2)),
    },
  }));
test("team scores respect every band boundary and retain the 25-task and CC approval gates", () => {
  for (const [points, stars] of [
    [25, 1],
    [26, 2],
    [50, 2],
    [51, 3],
    [75, 3],
  ]) {
    const rows = tasks(points),
      before = JSON.stringify(rows),
      result = academyLevelResult(rows, 1);
    assert.equal(result.starPoints, points);
    assert.equal(result.maxStarPoints, 75);
    assert.equal(result.stars, stars);
    assert.equal(JSON.stringify(rows), before);
    const missing = academyLevelResult(rows.slice(1), 1);
    assert.equal(missing.complete, false);
    assert.equal(missing.starPoints, null);
    rows[0].levelReview = undefined;
    const pending = academyLevelResult(rows, 1);
    assert.equal(pending.approvalPending, true);
    assert.equal(pending.stars, null);
    assert.equal(pending.starPoints, null);
  }
});
test("retained former work and best approved retries count once; archived and unapproved retry grades cannot add points", () => {
  const rows = tasks(50);
  rows[0].userId = "former";
  rows.push({ ...rows[24], _id: "archived", archivedAt: new Date() });
  const retry = {
    ...rows[24],
    _id: "retry",
    retryOf: rows[24]._id,
    retryAttempt: 1,
    core: false,
    levelReview: { decision: "ACCEPT", stars: 3 },
  };
  rows.push(retry);
  assert.equal(academyLevelResult(rows, 1).starPoints, 52);
  assert.equal(academyLevelResult(rows, 1).stars, 3);
  retry.levelReview = undefined;
  assert.equal(academyLevelResult(rows, 1).starPoints, 50);
  retry.levelReview = { decision: "ACCEPT", stars: 3 };
  retry.archivedAt = new Date();
  assert.equal(academyLevelResult(rows, 1).starPoints, 50);
});
test("team score conversion does not change an individual's approved grade or payout", () => {
  const rows = tasks(25).map((row,i)=>({...row,userId:i<7?"other":"player",levelReview:{decision:"ACCEPT",stars:i<7?3:2}})),
    personal = academyPersonalResult(rows, 1, "player");
  assert.equal(academyLevelResult(rows,1).starPoints,57);
  assert.equal(academyLevelResult(rows,1).stars,3);
  assert.equal(personal.stars, 2);
  assert.deepEqual(academyReward(personal.stars, 1), {
    xp: 750,
    trophies: 150,
  });
});

test("the explanation ledger reconciles retained work and retry improvements to the official team total",()=>{
  const rows=tasks(50);
  rows[24].userId="former";
  rows.push({...rows[0],_id:"archived",archivedAt:new Date()});
  rows.push({...rows[24],_id:"retry",retryOf:rows[24]._id,retryAttempt:1,core:false,levelReview:{decision:"ACCEPT",stars:3}});
  const before=JSON.stringify(rows),breakdown=academyTeamScoreBreakdown(rows,1);
  assert.equal(breakdown.reduce((sum,row)=>sum+row.points,0),academyLevelResult(rows,1).starPoints);
  assert.equal(breakdown.reduce((sum,row)=>sum+row.taskCount,0),25);
  assert.deepEqual(breakdown.find(row=>row.userId==="former"),{userId:"former",taskCount:1,points:3,pending:false,improved:true,terms:[{stars:3,count:1}]});
  rows[0].levelReview=undefined;
  const pending=academyTeamScoreBreakdown(rows,1).find(row=>row.userId==="player");
  assert.equal(pending.pending,true);assert.equal(pending.points,null);
  rows[0].levelReview={decision:"ACCEPT",stars:3};
  assert.equal(JSON.stringify(rows),before);
});
