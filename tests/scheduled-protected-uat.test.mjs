import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { randomUUID } from "node:crypto";
import { models } from "../lib/db.js";
import { pilotFixture, sprintConfig } from "./pilot-fixture.mjs";
import { pilotAction, pilotSnapshot } from "../lib/pilot-engine.js";
import { DELIVERY_POLICY } from "../lib/scheduled-delivery-rules.js";
import partB from "../lib/pilot-part-b.json" with { type: "json" };

test(
  "new scheduled Client's Chair reserves 150 working minutes and excludes client interruptions without changing targets",
  { skip: !process.env.TEST_MONGODB_URI, timeout: 120000 },
  async () => {
    const uri = new URL(process.env.TEST_MONGODB_URI);
    uri.pathname = `/protected_uat_${Date.now()}`;
    process.env.MONGODB_URI = uri.toString();
    try {
      const { cc, mc, gamers, teams, cohortId } = await pilotFixture(1),
        teamId = teams[0].id;
      await models.WeekOneProgram.updateOne(
        { _id: cohortId },
        { $set: { "data.scheduledDeliveryPolicy": DELIVERY_POLICY } },
      );
      const reason =
          "Synthetic protected window verification in a disposable fixture.",
        evidence = "https://example.invalid/executed";
      let now = new Date("2026-11-27T07:00:00Z");
      const call = (u, action, body = {}) =>
          pilotAction(
            u,
            action,
            { requestId: randomUUID(), reason, ...body },
            now,
          ),
        act = (u, action, body = {}) => call(u, action, { teamId, ...body }),
        snap = () => pilotSnapshot(cc, now);
      for (let number = 1; number < 4; number++)
        await models.PilotSprint.create({
          _id: `past-${number}`,
          cohortId,
          state: "CLOSED",
          version: 1,
          createdAt: new Date(`2026-11-0${number}T00:00:00Z`),
          data: {
            number,
            teams: [{ teamId, members: teams[0].members }],
            acceptances: [
              { teamId, decision: "ACCEPTED", key: `Key ${number}` },
            ],
            gates: [],
          },
        });
      const template = partB.sprints.find((row) => row.number === 4),
        config = {
          ...sprintConfig(teams, mc, 2),
          number: 4,
          template,
          contentApproval: reason,
          kickoffStart: "2026-11-30T04:30:00Z",
          kickoffEnd: "2026-11-30T04:30:00Z",
          dueAt: "2026-12-04T11:30:00Z",
          resources: Object.fromEntries(
            template.tasks.map((row) => [
              row.id,
              {
                author: "CURRICULUM",
                url: evidence,
                approval: reason,
                version: "QA",
              },
            ]),
          ),
        };
      await call(cc, "draft", { config });
      await call(cc, "approve");
      now = new Date("2026-11-28T07:00:00Z");
      await call(cc, "load");
      now = new Date("2026-11-30T07:00:00Z");
      await act(mc, "kickoff", { evidence: reason });
      const initial = await snap(),
        task = initial.tasks.find((row) => row.data.code === "UAT-01"),
        owner = gamers.find((row) => row._id === task.userId),
        sprintId = initial.sprint._id;
      // Isolate the reservation from prerequisite delivery, which is covered by
      // the source/review and sprint lifecycle fixtures.
      for (const code of task.data.depends) {
        const from = initial.tasks.find((row) => row.data.code === code);
        await models.PilotTask.updateOne(
          { _id: from._id },
          { $set: { state: "Accepted", "data.acceptedAt": now.toISOString() } },
        );
        if (from.userId !== owner._id)
          await models.PilotHandover.create({
            _id: randomUUID(),
            cohortId,
            sprintId,
            teamId,
            userId: owner._id,
            state: "RECEIVED",
            createdAt: now,
            data: {
              from: from._id,
              to: task._id,
              sourceAcceptedAt: now.toISOString(),
              readyAt: now.toISOString(),
            },
          });
      }
      const bank = Array.from({ length: 35 }, (_, i) => ({
        id: `CL-${i}`,
        kind: i < 20 ? "CL1" : "CL2",
        title: `Synthetic client ${i}`,
        instructions: reason,
        acceptance: reason,
        minutes: 60,
      }));
      await call(cc, "bank", {
        policyVersion: "protected-uat-bank",
        items: bank,
      });
      await act(mc, "cl-propose", { itemCode: "CL-0", userId: owner._id });
      await call(cc, "cl-release", {
        itemCode: "CL-0",
        eventKey: "before-protected-window",
      });
      await act(owner, "task", { taskId: task._id, next: "Working" });
      let state = await snap();
      const working = state.tasks.find((row) => row._id === task._id);
      assert.equal(
        working.data.uatSession.protectedUntil,
        "2026-11-30T10:30:00.000Z",
      );
      assert.equal(working.data.dueAt, task.data.dueAt);
      await assert.rejects(
        act(mc, "cl-propose", { itemCode: "CL-1", userId: owner._id }),
        /protected Client's Chair/,
      );
      const client = state.clients.find((row) => row.state === "ASSIGNED");
      await assert.rejects(
        act(owner, "cl-work", { clientId: client._id, next: "WORKING" }),
        /protected Client's Chair/,
      );
      await call(cc, "cl-release", {
        itemCode: "CL-0",
        eventKey: "during-protected-window",
      });
      assert.equal(
        (await snap()).clients.find((row) =>
          row.data.eventId?.endsWith("during-protected-window"),
        ).state,
        "INELIGIBLE",
      );
      now = new Date("2026-11-30T10:30:00Z");
      await act(owner, "cl-work", { clientId: client._id, next: "WORKING" });
      assert.equal(
        (await snap()).tasks.find((row) => row._id === task._id).data.dueAt,
        task.data.dueAt,
      );
    } finally {
      await mongoose.disconnect();
    }
  },
);
