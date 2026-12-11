import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { randomUUID } from "node:crypto";
import { pilotFixture, sprintConfig } from "./pilot-fixture.mjs";
import { pilotAction, pilotSnapshot } from "../lib/pilot-engine.js";

test("scheduled calendar exceptions retain activation boundaries", {
  skip: !process.env.TEST_MONGODB_URI, timeout: 120000,
}, async t => {
  const uri = new URL(process.env.TEST_MONGODB_URI); uri.pathname = `/scheduled_calendar_${Date.now()}`;
  process.env.MONGODB_URI = uri.toString();
  try {
    for (const sunday of [false, true]) await t.test(sunday ? "Sunday needs an institutional dated override" : "nonstandard preview and activation need a reasoned CC exception", async () => {
    const { cc, mc, teams } = await pilotFixture(1);
    let now = new Date(sunday ? "2026-11-14T07:00:00Z" : "2026-11-07T07:00:00Z");
    const reason = "Synthetic institution-approved calendar exception.";
    const call = (user, action, body = {}) => pilotAction(user, action, { requestId: randomUUID(), reason, ...body }, now);
    const config = sprintConfig(teams, mc);
    const activationDate = sunday ? "2026-11-15" : "2026-11-10";
    config.kickoffStart = `${activationDate}T04:30:00Z`; config.kickoffEnd = `${activationDate}T06:30:00Z`;
    config.dueAt = "2026-11-20T11:30:00Z";
    if (sunday) config.calendar.weekdays.push(0);
    await call(cc, "draft", { config }); await call(cc, "approve");
    await assert.rejects(call(cc, "load"), /schedule exception/);
    const exception = { loadDate: sunday ? "2026-11-14" : "2026-11-09", activationDate, reference: reason };
    await assert.rejects(call(mc, "schedule-exception", exception), e => e.status === 403);
    await call(cc, "schedule-exception", exception); await call(cc, "approve");
    if (sunday) {
      await assert.rejects(call(cc, "load"), /Sunday activation/);
      config.calendar.dateOverrides = [{ date: activationDate, status: "WORKING", label: "Institution-approved Sunday class" }];
      await call(cc, "draft", { config }); await call(cc, "schedule-exception", exception); await call(cc, "approve");
    } else {
      await assert.rejects(call(cc, "load"), /Saturday preview/);
      now = new Date("2026-11-09T07:00:00Z");
    }
    await call(cc, "load");
    const before = await pilotSnapshot(cc, now);
    await assert.rejects(call(cc, "schedule-exception", exception), /before preview/);
    now = new Date(`${activationDate}T07:00:00Z`);
    await call(mc, "kickoff", { teamId: teams[0].id, evidence: reason });
    const after = await pilotSnapshot(cc, now);
    assert.equal(after.sprint.state, "ACTIVE");
    assert.equal(after.sprint.data.dueAt, before.sprint.data.dueAt);
    assert.deepEqual(after.sprint.data.scheduleException, before.sprint.data.scheduleException);
    await mongoose.connection.dropDatabase();
    });
  } finally { await mongoose.connection.dropDatabase(); await mongoose.disconnect(); }
});
