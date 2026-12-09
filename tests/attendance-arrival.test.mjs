import test from "node:test";
import assert from "node:assert/strict";
import {
  attendanceArrivalKey,
  attendanceIsLate,
  attendanceCheckInCharge,
} from "../lib/attendance-arrival.js";

const data = (state, extra = {}) => ({
  user: { _id: "player", role: "GAMER" },
  playSession: { day: "2026-12-09", state, ...extra },
});
test("arrival depends on the current shift rather than tutorial history, and is scoped to player and day", () => {
  const key = attendanceArrivalKey(data("NOT_IN", { hasClockedIn: true }));
  assert.ok(key);
  assert.equal(attendanceArrivalKey(data("OUT")), key);
  assert.notEqual(
    attendanceArrivalKey(data("NOT_IN", { day: "2026-12-10" })),
    key,
  );
  assert.notEqual(
    attendanceArrivalKey({
      ...data("NOT_IN"),
      user: { _id: "other", role: "GAMER" },
    }),
    key,
  );
  for (const state of ["ACTIVE", "EXTRA", "FREE_PLAY", undefined])
    assert.equal(attendanceArrivalKey(data(state)), null);
  assert.equal(
    attendanceArrivalKey(data("NOT_IN", { attendanceRequired: false })),
    null,
  );
  assert.equal(
    attendanceArrivalKey(data("NOT_IN", { gameplayUnrestricted: true })),
    null,
  );
  assert.equal(
    attendanceArrivalKey({
      ...data("NOT_IN"),
      user: { role: "CENTRE_COMMAND" },
    }),
    null,
  );
  assert.ok(
    attendanceArrivalKey(
      data("NOT_IN", { available: false, reason: "Holiday" }),
    ),
  );
  const choice = attendanceArrivalKey(
    data("CHOICE", { responseDeadline: "2026-12-09T12:00:00Z" }),
  );
  assert.match(choice, /choice:/);
});
test("late arrival follows the shift grace boundary and the legacy clock uses exact local time", () => {
  const session = { schedule: { lateAt: "2026-12-09T03:45:00Z" } };
  assert.equal(attendanceIsLate(session, "2026-12-09T03:45:00Z"), false);
  assert.equal(attendanceIsLate(session, "2026-12-09T03:45:00.001Z"), true);
  assert.equal(attendanceIsLate({}, "2026-12-09T03:30:00Z"), false);
  assert.equal(attendanceIsLate({}, "2026-12-09T03:30:00.001Z"), true);
  assert.equal(attendanceIsLate({}, "2026-12-09T12:00:00Z", true), false);
});
test("only confirmed deductions animate, and replays or refunds cannot invent a loss", () => {
  assert.equal(attendanceCheckInCharge({}), null);
  const result = {
    attendanceEnergy: {
      steps: [{ change: -2 }],
      energyAfter: 3,
      livesBefore: 5,
      livesAfter: 4,
    },
  };
  assert.deepEqual(attendanceCheckInCharge(result), {
    energySpent: 2,
    lifeChange: -1,
    balance: { energy: 3, hp: 4 },
  });
  result.attendanceEnergy.steps = [{ change: 1 }];
  result.attendanceEnergy.livesAfter = 5;
  assert.equal(attendanceCheckInCharge(result), null);
});
