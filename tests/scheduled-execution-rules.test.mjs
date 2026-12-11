import test from "node:test";
import assert from "node:assert/strict";
import {
  executionGateStatus,
  latestGates,
  reviewEvidence,
  releaseEvidence,
} from "../lib/scheduled-execution-rules.js";
import { graph, workingAt } from "../lib/pilot-rules.js";
import partA from "../lib/pilot-manifests.json" with { type: "json" };
import partB from "../lib/pilot-part-b.json" with { type: "json" };
test("all five frozen sprint contracts contain 20 unique connected cards and seven client criteria", () => {
  for (const sprint of [...partA.sprints, ...partB.sprints]) {
    assert.equal(sprint.tasks.length, 20);
    assert.equal(sprint.acceptance.length, 7);
    assert.equal(new Set(sprint.tasks.map((task) => task.id)).size, 20);
    assert.equal(graph(sprint.tasks), true);
  }
});
test("latest gate finding wins even when timestamps tie; only matching source evidence is current", () => {
  const sprint = {
    data: {
      template: { acceptance: [{ text: "Executed client criterion" }] },
      gates: [
        {
          teamId: "one",
          code: "AC-1",
          decision: "PASS",
          evidenceDigest: "base",
        },
        {
          teamId: "other",
          code: "AC-1",
          decision: "PASS",
          evidenceDigest: "base",
        },
        {
          teamId: "one",
          code: "AC-1",
          decision: "BLOCKED",
          evidenceDigest: "base",
        },
        {
          teamId: "one",
          code: "AC-5",
          decision: "PASS",
          evidenceDigest: "outdated",
        },
      ],
    },
  };
  const before = structuredClone(sprint),
    status = executionGateStatus(
      sprint,
      { teamId: "one" },
      { base: "base", final: "final" },
    );
  assert.equal(status.length, 7);
  assert.equal(status[0].decision, "BLOCKED");
  assert.equal(status[0].current, true);
  assert.equal(status[0].label, "Executed client criterion");
  assert.equal(status[4].current, false);
  assert.equal(status[6].decision, "NOT_RECORDED");
  assert.equal(latestGates(sprint.data.gates, "one").length, 2);
  assert.deepEqual(sprint, before);
});
test("review evidence ignores a stage's decision but seals its content; release proof includes acceptance and ownership", () => {
  const card = {
    userId: "one",
    state: "Accepted",
    data: {
      stages: [{ note: "Original evidence", state: "Complete" }],
      evidence: [],
      acceptedAt: "2026-11-16T07:00:00Z",
    },
  };
  const stage = reviewEvidence(card, "STAGE", 0),
    release = releaseEvidence(card);
  card.data.stages[0].review = "OK";
  assert.equal(reviewEvidence(card, "STAGE", 0), stage);
  const final = reviewEvidence(card, "FINAL");
  card.data.evidence.push({ url: "https://example.invalid/new" });
  assert.notEqual(reviewEvidence(card, "FINAL"), final);
  assert.notEqual(releaseEvidence(card), release);
  card.data.stages[0].note = "Changed evidence";
  assert.notEqual(reviewEvidence(card, "STAGE", 0), stage);
});
test("review clocks respect dated working overrides as well as breaks and weekends", () => {
  const calendar = {
    timeZone: "Asia/Kolkata",
    intervals: [
      { startMinute: 600, endMinute: 780 },
      { startMinute: 840, endMinute: 1020 },
    ],
    weekdays: [1, 2, 3, 4, 5],
    holidays: ["2026-11-23"],
    dateOverrides: [],
  };
  assert.equal(
    workingAt("2026-11-20T11:00:00Z", calendar, 120),
    "2026-11-24T06:00:00.000Z",
  );
  calendar.dateOverrides = [
    {
      date: "2026-11-21",
      status: "WORKING",
      label: "Approved institutional working Saturday",
    },
  ];
  assert.equal(
    workingAt("2026-11-20T11:00:00Z", calendar, 120),
    "2026-11-21T06:00:00.000Z",
  );
});
