import test from "node:test";
import assert from "node:assert/strict";
import { scheduledDailyFlow } from "../lib/scheduled-daily-flow.js";

const user = { _id: "a", role: "GAMER", teamId: "one" };
const team = { teamId: "one", kickoff: {}, members: ["a", "b"] };
const base = () => ({
  sprint: {
    state: "ACTIVE",
    data: { kickoffEnd: "2026-11-16T06:30:00Z", dueAt: "2026-11-20T11:30:00Z" },
  },
  scheduledDaily: {
    teamIds: ["one"],
    day: "2026-11-17",
    now: "2026-11-17T07:00:00Z",
    timeZone: "Asia/Kolkata",
    working: true,
    rescue: false,
    help: [
      { _id: "own", teamId: "one", createdBy: "a" },
      { _id: "private", teamId: "one", createdBy: "b" },
      { _id: "outside", teamId: "two", createdBy: "a" },
    ],
  },
  daily: [
    { teamId: "two", userId: "a", state: "SOD", data: { day: "2026-11-17" } },
    { teamId: "one", userId: "b", state: "SOD", data: { day: "2026-11-17" } },
    { teamId: "one", userId: "a", state: "SOD", data: { day: "2026-11-16" } },
  ],
  tasks: [
    {
      _id: "shared",
      teamId: "one",
      userId: "b",
      state: "Working",
      data: { sharedWithTeam: true },
    },
    {
      _id: "co",
      teamId: "one",
      userId: "b",
      state: "Working",
      data: { coGamerId: "a" },
    },
    { _id: "private", teamId: "one", userId: "b", state: "Working", data: {} },
  ],
  recoveries: [],
});
test("daily guidance scopes records by server day, team and owner, includes actual co/shared work and does not mutate evidence", () => {
  const data = base(),
    before = structuredClone(data);
  const flow = scheduledDailyFlow(data, team, user);
  assert.equal(flow.today.length, 0);
  assert.match(flow.next, /SOD plan/);
  assert.deepEqual(
    flow.help.map((row) => row._id),
    ["own"],
  );
  assert.deepEqual(
    flow.tasks.map((row) => row._id),
    ["shared", "co"],
  );
  assert.deepEqual(data, before);
  assert.equal(scheduledDailyFlow(data, { teamId: "two" }, user), null);
  assert.equal(scheduledDailyFlow({}, team, user), null);
});
test("preview, closed, off-hours and energy/midpoint recovery retain distinct next actions", () => {
  const data = base();
  assert.match(
    scheduledDailyFlow(data, { ...team, kickoff: null }, user).next,
    /Read-only preview/,
  );
  data.sprint.state = "CLOSED";
  assert.equal(scheduledDailyFlow(data, team, user).active, false);
  data.sprint.state = "ACTIVE";
  data.scheduledDaily.working = false;
  assert.equal(scheduledDailyFlow(data, team, user).sparkAvailable, false);
  assert.equal(scheduledDailyFlow(data, team, user).active, true);
  for (const [state, message] of [
    ["OPEN", /Submit evidence/],
    ["PENDING", /awaiting independent/],
    ["HUMAN_DISPOSITION_REQUIRED", /does not automatically remove/],
  ]) {
    data.recoveries = [
      { teamId: "one", userId: "a", state, data: { attempts: [] } },
    ];
    assert.match(scheduledDailyFlow(data, team, user).next, message);
  }
  data.scheduledDaily.rescue = true;
  assert.match(
    scheduledDailyFlow(data, team, user).next,
    /Help and daily reporting remain available/,
  );
  data.scheduledDaily.rescue = false;
  data.recoveries[0].state = "DISPOSED";
  assert.match(scheduledDailyFlow(data, team, user).next, /SOD plan/);
});
