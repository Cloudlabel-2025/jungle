import test from "node:test";
import assert from "node:assert/strict";
import { programmeEntry, programmeFlow } from "../lib/programme-flow.js";
import { defaultPhaseTwoTrail } from "../lib/academy-map.js";
import { workspaceNavigation } from "../lib/workspace-navigation.js";
import { workflowGuidance } from "../lib/workflow-guidance.js";

const fixture = (entryMode = "COMPLETION") => ({
  user: { _id: "me", role: "GAMER", teamId: "crew" },
  programme: { entryMode, teams: [] }, story: { flight: false },
  academyMap: [{ number: 1, name: "Foundation", state: "AVAILABLE", canOpen: true, tasks: [] }],
  alumniMap: [], tasks: [], projectAttempts: [],
  weekOneProgram: { days: [], learners: [], rules: [], attempts: [] },
});

test("read-time default settings do not assign an unconfigured cohort to a programme", () => {
  assert.equal(programmeEntry({ settings: { clearance: 60 }, rules: [] }, { days: [{ state: "DRAFT" }] }), "UNCONFIGURED");
  assert.equal(programmeEntry({ progressionMode: "COMPLETION" }, { days: [{ state: "CLOSED" }] }), "COMPLETION");
  assert.equal(programmeEntry({}, { days: [{ state: "PREPARED", content: {} }] }), "SCHEDULED");
  assert.equal(programmeEntry({ progressionMode: "SCHEDULED" }), "SCHEDULED");
  const data = fixture("UNCONFIGURED");
  assert.equal(programmeFlow(data).label, "Programme setup pending");
  assert.match(programmeFlow(data).progression, /CC must prepare/);
});

test("scheduled programme does not switch to the unsaved academy preview", () => {
  const data = fixture("SCHEDULED"), before = structuredClone(data);
  assert.equal(defaultPhaseTwoTrail(data), "legacy");
  assert.deepEqual(programmeFlow(data).trails, ["legacy"]);
  assert.equal(programmeFlow(data).objectivesHref, "/gamer/sprint-board?board=programme");
  assert.deepEqual(data, before);
});

test("all-completed sprint history remains a sprint programme, including after completion-based flight", () => {
  const data = fixture();
  data.alumniMap = [{ number: 5, sprintId: "saved-sprint", state: "CLEARED", tasks: [] }];
  assert.equal(defaultPhaseTwoTrail(data), "legacy");
  assert.deepEqual(programmeFlow(data).trails, ["legacy"]);
});

test("existing academy enrollment is retained even before its first task, without creating a sprint route", () => {
  const data = fixture();
  data.programme.teams = [{ teamId: "crew", academy: true, curriculumVersion: "pinned-v1", sprints: false }];
  assert.equal(programmeFlow(data).label, "Ten-level academy");
  assert.deepEqual(programmeFlow(data).trails, ["academy"]);
  assert.equal(programmeFlow(data).hasSprints, false);
});

test("both saved programmes remain accessible and active academy work retains its default", () => {
  const data = fixture("SCHEDULED");
  data.programme.teams = [{ teamId: "crew", academy: true, sprints: true }];
  data.academyMap[0].state = "ACTIVE";
  data.alumniMap = [{ sprintId: "current-sprint", state: "ACTIVE" }];
  const before = structuredClone(data);
  assert.equal(defaultPhaseTwoTrail(data), "academy");
  assert.deepEqual(programmeFlow(data).trails, ["academy", "legacy"]);
  data.academyMap[0].state = "AVAILABLE";
  assert.equal(defaultPhaseTwoTrail(data), "legacy", "existing sprint work stays primary until academy work starts");
  assert.deepEqual({ ...data, academyMap: before.academyMap }, before);
});

test("a saved academy assignment takes precedence over its earlier scheduled entry policy", () => {
  const data = fixture("SCHEDULED");
  data.programme.teams = [{ teamId: "crew", academy: true, sprints: false }];
  const flow = programmeFlow(data);
  assert.equal(flow.trail, "academy");
  assert.equal(flow.hasSprints, false);
  assert.deepEqual(flow.trails, ["academy"]);
  assert.match(flow.progression, /assigned level tasks/);
  assert.ok(!workflowGuidance(data).actions.some(action => /sprint-board/.test(action.href)));
});

test("saved custom projects retain their own objectives rather than an empty sprint board", () => {
  const data = fixture();
  data.projectAttempts = [{ _id: "saved", status: "CLEARED" }];
  const flow = programmeFlow(data);
  assert.equal(flow.trail, "legacy");
  assert.equal(flow.hasSprints, false);
  assert.equal(flow.objectivesHref, "/gamer/sprint-board?board=project");
  assert.equal(flow.label, "Saved project programme");
});

test("player navigation has one programme-appropriate objectives entry and keeps direct URLs valid", () => {
  for (const [mode, label] of [["SCHEDULED", "Sprint objectives"], ["COMPLETION", "Level objectives"]]) {
    const entries = workspaceNavigation("GAMER", { data: fixture(mode) });
    assert.equal(entries.filter(row => row[1] === "objectives").length, 1);
    assert.equal(entries.find(row => row[1] === "objectives")[2], label);
    assert.ok(!entries.some(row => row[1] === "sprint-board"));
    assert.ok(workspaceNavigation("GAMER").some(row => row[1] === "sprint-board"), "route inventory remains backward compatible");
  }
});

test("academy next steps do not promote sprint work or stale Week 1 activities", () => {
  const data = fixture();
  data.programme.teams = [{ teamId: "crew", academy: true }];
  data.weekOneProgram.days = [{ day: 1, state: "OPEN" }];
  data.weekOneProgram.rules = [{ version: 1 }];
  const view = workflowGuidance(data);
  assert.match(view.actions[0].href, /phase2=fullstack&level=1/);
  assert.ok(view.actions.some(row => row.href === "/gamer/objectives"));
  assert.ok(!view.actions.some(row => /sprint-board|week-one/.test(row.href)));
});

test("flight guidance prioritizes a running attempt and never sends a flight player to team work", () => {
  const data = fixture("SCHEDULED");
  data.story.flight = true;
  data.weekOneProgram.attempts = [{ data: { startedAt: "2026-12-11T04:00:00Z", deadline: "2026-12-11T05:00:00Z" } }];
  const view = workflowGuidance(data, new Date("2026-12-11T04:30:00Z"));
  assert.equal(view.actions[0].title, "Continue timed activity");
  assert.ok(!view.actions.some(row => /sprint-board|team-room|phase2=/.test(row.href)));
});

test("academy staff guidance keeps existing authority and offers academy reviews instead of sprint setup", () => {
  const data = fixture();
  data.user.role = "CENTRE_COMMAND";
  data.programme.teams = [{ teamId: "crew", academy: true }];
  data.weekOneProgram.graduation = { enabled: true, eligibleCount: 0, counts: { ready: 0, reviewed: 0 } };
  const view = workflowGuidance(data);
  assert.ok(view.actions.some(row => row.href === "/centre-command/ide"));
  assert.ok(!view.actions.some(row => /sprint|Approve all/.test(row.title)));
  data.weekOneProgram.graduation.eligibleCount = 1;
  data.user.role = "MISSION_COMMANDER";
  assert.equal(workflowGuidance(data).actions[0].title, "Approve all & release Phase 2", "D02 is pending; existing completion-route authority is unchanged");
});

test("another team's curriculum does not influence a player's own trail", () => {
  const data = fixture("SCHEDULED");
  data.programme.teams = [{ teamId: "other", academy: true, sprints: false }];
  assert.equal(programmeFlow(data).assignedAcademy, false);
  assert.equal(programmeFlow(data).trail, "legacy");
});
