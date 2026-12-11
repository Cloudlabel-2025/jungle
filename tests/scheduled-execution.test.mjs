import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { randomUUID } from "node:crypto";
import { models } from "../lib/db.js";
import { pilotFixture, sprintConfig } from "./pilot-fixture.mjs";
import { pilotAction, pilotSnapshot } from "../lib/pilot-engine.js";
import { SCHEDULED_EXECUTION_POLICY } from "../lib/scheduled-execution-rules.js";
import partA from "../lib/pilot-manifests.json" with { type: "json" };

test(
  "scheduled execution: frozen contracts, independent findings, current handovers/QA and seven current gates",
  {
    skip: !process.env.TEST_MONGODB_URI,
    timeout: 180000,
  },
  async (t) => {
    const uri = new URL(process.env.TEST_MONGODB_URI);
    uri.pathname = `/scheduled_execution_${Date.now()}`;
    process.env.MONGODB_URI = uri.toString();
    try {
      const { cc, cc2, mc, otherMC, gamers, teams, cohortId } =
        await pilotFixture(1);
      const teamId = teams[0].id,
        reason =
          "Fictional execution evidence in a disposable database, never learner UAT.",
        evidence = "https://example.invalid/execution";
      let now = new Date("2026-11-13T07:00:00Z");
      const call = (user, action, body = {}) =>
        pilotAction(
          user,
          action,
          { requestId: randomUUID(), reason, ...body },
          now,
        );
      const snap = (user = cc) => pilotSnapshot(user, now);
      const actor = (id) =>
        [cc, cc2, mc, ...gamers].find((user) => user._id === id);
      await models.PilotSprint.create({
        _id: "prior-legacy",
        cohortId,
        state: "CLOSED",
        version: 1,
        createdAt: new Date("2026-11-06T07:00:00Z"),
        data: {
          number: 1,
          teams: [
            { teamId, members: teams[0].members, leaderId: gamers[0]._id },
          ],
          acceptances: [{ teamId, decision: "ACCEPTED", key: "Key 1" }],
          gates: [],
        },
      });
      const prior = await models.PilotSprint.findById("prior-legacy").lean();
      await t.test(
        "new scheduled packages reject custom/fewer-card future manifests and pin the frozen contract",
        async () => {
          const custom = {
            ...sprintConfig(teams, mc, 2),
            number: 3,
            contentApproval: reason,
            template: { ...structuredClone(partA.sprints[1]), number: 3 },
          };
          await assert.rejects(
            call(cc, "draft", { config: custom }),
            /frozen 20-card manifest/,
          );
          await call(cc, "draft", { config: sprintConfig(teams, mc, 2) });
          const draft = await snap();
          assert.equal(
            draft.teams[0].executionPolicy,
            SCHEDULED_EXECUTION_POLICY,
          );
          assert.equal(draft.execution[0].manifest.taskCount, 20);
          await call(cc, "approve");
          now = new Date("2026-11-14T07:00:00Z");
          await call(cc, "load");
          assert.equal((await snap()).tasks.length, 20);
        },
      );
      now = new Date("2026-11-16T07:00:00Z");
      await call(mc, "kickoff", { teamId, evidence: reason });
      const initial = await snap(),
        sprintId = initial.sprint._id;
      const task = async (code) =>
        (await snap()).tasks.find((row) => row.data.code === code);
      const pending = async (card, kind, index) =>
        (await snap()).reviews.find(
          (row) =>
            row.data.taskId === card._id &&
            row.data.kind === kind &&
            row.state === "PENDING" &&
            (index === undefined || row.data.index === index),
        );
      let rootFinal;
      await t.test(
        "2/2/4 and eight-hour reviews respect breaks; final evidence is sealed and appeals are independent",
        async () => {
          const root = await task("BE-05"),
            owner = actor(root.userId);
          await call(owner, "task", { taskId: root._id, next: "Working" });
          await call(owner, "task", {
            taskId: root._id,
            evidence,
            summary: reason,
          });
          for (let index = 0; index < 5; index++) {
            await call(owner, "task", {
              taskId: root._id,
              stage: index,
              complete: true,
              note: reason,
            });
            if ([0, 1, 3].includes(index)) {
              const review = await pending(root, "STAGE", index);
              assert.equal(
                review.data.dueAt,
                index === 3
                  ? "2026-11-17T05:00:00.000Z"
                  : "2026-11-16T10:00:00.000Z",
              );
              await assert.rejects(
                call(owner, "review", { reviewId: review._id, decision: "OK" }),
                (error) => error.status === 403,
              );
              await call(actor(review.data.reviewerId), "review", {
                reviewId: review._id,
                decision: "OK",
              });
            }
          }
          await call(owner, "task", { taskId: root._id, next: "In Review" });
          rootFinal = await pending(root, "FINAL");
          assert.equal(rootFinal.data.dueAt, "2026-11-17T10:00:00.000Z");
          const sealed = await models.PilotTask.findById(root._id).lean();
          await models.PilotTask.updateOne(
            { _id: root._id },
            { $set: { userId: mc._id } },
          );
          const rerouted = (await snap()).reviews.find(
            (review) => review._id === rootFinal._id,
          );
          assert.equal(rerouted.data.reviewerRole, "CENTRE_COMMAND");
          assert.equal(rerouted.data.dueAt, rootFinal.data.dueAt);
          await assert.rejects(
            call(mc, "review", { reviewId: rootFinal._id, decision: "OK" }),
            (error) => error.status === 403,
          );
          await models.PilotTask.replaceOne({ _id: root._id }, sealed);
          await models.PilotTask.updateOne(
            { _id: root._id },
            {
              $push: {
                "data.evidence": {
                  url: "https://example.invalid/changed",
                  by: owner._id,
                },
              },
            },
          );
          await assert.rejects(
            call(mc, "review", { reviewId: rootFinal._id, decision: "OK" }),
            /Evidence changed/,
          );
          await models.PilotTask.replaceOne({ _id: root._id }, sealed);
          await call(mc, "review", {
            reviewId: rootFinal._id,
            decision: "REWORK",
          });
          await call(owner, "reassess", {
            reviewId: rootFinal._id,
            evidence: reason,
          });
          let appeal = await pending(root, "APPEAL");
          await assert.rejects(
            call(mc, "review", { reviewId: appeal._id, decision: "OK" }),
            (error) => error.status === 403,
          );
          await call(cc, "review", { reviewId: appeal._id, decision: "OK" });
          await call(cc, "audit-review", {
            reviewId: rootFinal._id,
            evidence: reason,
          });
          appeal = await pending(root, "APPEAL");
          await assert.rejects(
            call(cc, "review", { reviewId: appeal._id, decision: "OK" }),
            /independent of the original/,
          );
          await call(cc2, "review", { reviewId: appeal._id, decision: "OK" });
          assert.equal(
            await models.PilotEvent.countDocuments({
              userId: owner._id,
              state: "REASSESSMENT",
            }),
            1,
          );
          assert.equal(
            (await models.PilotReview.findById(rootFinal._id).lean()).data
              .history.length,
            2,
          );
        },
      );
      await t.test(
        "an overturned accepted checkpoint returns work to its owner and preserves the earlier acceptance",
        async () => {
          const root = await task("BE-05"),
            owner = actor(root.userId);
          const checkpoint = (await snap()).reviews.find(
            (row) =>
              row.data.taskId === root._id &&
              row.data.kind === "STAGE" &&
              row.data.index === 0 &&
              row.state === "DECIDED",
          );
          await call(cc, "audit-review", {
            reviewId: checkpoint._id,
            evidence: reason,
          });
          const appeal = await pending(root, "APPEAL");
          await call(cc2, "review", {
            reviewId: appeal._id,
            decision: "REWORK",
          });
          const returned = await task("BE-05");
          assert.equal(returned.state, "Rework");
          assert.equal(
            returned.data.reviewDispositionHistory.at(-1).state,
            "Accepted",
          );
          assert.equal(
            returned.data.reviewDispositionHistory.at(-1).acceptedAt,
            root.data.acceptedAt,
          );
          assert.equal(returned.userId, root.userId);
          assert.equal(returned.data.dueAt, root.data.dueAt);
          await call(owner, "task", { taskId: root._id, next: "Working" });
          await call(owner, "task", {
            taskId: root._id,
            stage: 0,
            complete: true,
            note: `${reason} Corrected understanding.`,
          });
          const revised = await pending(root, "STAGE", 0);
          await call(actor(revised.data.reviewerId), "review", {
            reviewId: revised._id,
            decision: "OK",
          });
          await call(owner, "task", { taskId: root._id, next: "In Review" });
          rootFinal = await pending(root, "FINAL");
          await call(mc, "review", { reviewId: rootFinal._id, decision: "OK" });
          assert.equal((await task("BE-05")).state, "Accepted");
        },
      );
      await t.test(
        "a new appeal cannot adopt revised evidence from an obsolete finding",
        async () => {
          const root = await task("BE-05"),
            old = await models.PilotTask.findById(root._id).lean();
          await models.PilotTask.updateOne(
            { _id: root._id },
            {
              $push: {
                "data.evidence": {
                  url: "https://example.invalid/new-subject",
                  by: root.userId,
                },
              },
            },
          );
          await assert.rejects(
            call(actor(root.userId), "reassess", {
              reviewId: rootFinal._id,
              evidence: reason,
            }),
            /original reviewed evidence changed/,
          );
          await models.PilotTask.replaceOne({ _id: root._id }, old);
        },
      );
      await t.test(
        "dependencies and cross-owner transit cannot use a stale source or receive early; saved targets remain intact",
        async () => {
          const target = await task("BE-06"),
            owner = actor(target.userId);
          await assert.rejects(
            call(owner, "task", { taskId: target._id, next: "Working" }),
            /Prerequisites/,
          );
          // Seed synthetic accepted prerequisites to isolate transit boundary checks.
          await models.PilotTask.updateMany(
            { sprintId, "data.code": { $in: ["BE-08", "DB-07"] } },
            {
              $set: { state: "Accepted", "data.acceptedAt": now.toISOString() },
            },
          );
          for (const code of target.data.depends)
            await call(mc, "handover", {
              fromId: (await task(code))._id,
              toId: target._id,
              evidence: reason,
            });
          await assert.rejects(
            call(owner, "task", { taskId: target._id, next: "Working" }),
            /handover/,
          );
          const transit = (await snap()).handovers.filter(
            (row) => row.data.to === target._id && row.state === "TRANSIT",
          );
          assert.ok(transit.length);
          const from = await models.PilotTask.findById(
            transit[0].data.from,
          ).lean();
          await models.PilotTask.updateOne(
            { _id: from._id },
            { $set: { "data.acceptedAt": "2026-11-16T07:01:00Z" } },
          );
          await assert.rejects(
            call(owner, "receive", { handoverId: transit[0]._id }),
            /source or recipient changed/,
          );
          await models.PilotTask.replaceOne({ _id: from._id }, from);
          await assert.rejects(
            call(owner, "receive", { handoverId: transit[0]._id }),
            /One working hour/,
          );
          now = new Date("2026-11-16T09:00:00Z");
          for (const handover of transit)
            await call(owner, "receive", { handoverId: handover._id });
          await call(owner, "task", { taskId: target._id, next: "Working" });
          assert.equal((await task("BE-06")).data.dueAt, target.data.dueAt);
        },
      );
      await t.test(
        "QA release gates bind their accepted evidence before start and while deployment is working",
        async () => {
          const deployment = await task("OP-07"),
            owner = actor(deployment.userId);
          await models.PilotTask.updateMany(
            {
              sprintId,
              "data.code": {
                $in: [...deployment.data.depends, "QA-06", "QA-08"],
              },
            },
            {
              $set: { state: "Accepted", "data.acceptedAt": now.toISOString() },
            },
          );
          for (const code of deployment.data.depends)
            await call(mc, "handover", {
              fromId: (await task(code))._id,
              toId: deployment._id,
              evidence: reason,
            });
          now = new Date("2026-11-16T10:00:00Z");
          for (const row of (await snap()).handovers.filter(
            (row) => row.data.to === deployment._id && row.state === "TRANSIT",
          ))
            await call(owner, "receive", { handoverId: row._id });
          await assert.rejects(
            call(owner, "task", { taskId: deployment._id, next: "Working" }),
            /repeat the QA release gate/,
          );
          for (const code of ["QA-06", "QA-08"])
            await call(cc, "gate", {
              teamId,
              code,
              decision: "PASS",
              evidence,
            });
          await models.PilotTask.updateOne(
            { _id: (await task("QA-06"))._id },
            {
              $push: { "data.evidence": { url: evidence, by: gamers[2]._id } },
            },
          );
          await assert.rejects(
            call(owner, "task", { taskId: deployment._id, next: "Working" }),
            /repeat the QA release gate/,
          );
          await call(cc, "gate", {
            teamId,
            code: "QA-06",
            decision: "PASS",
            evidence,
          });
          await call(owner, "task", {
            taskId: deployment._id,
            next: "Working",
          });
          await models.PilotTask.updateOne(
            { _id: (await task("QA-08"))._id },
            {
              $push: { "data.evidence": { url: evidence, by: gamers[4]._id } },
            },
          );
          await assert.rejects(
            call(owner, "task", {
              taskId: deployment._id,
              stage: 0,
              complete: false,
              note: reason,
            }),
            /repeat the QA release gate/,
          );
          await call(cc, "gate", {
            teamId,
            code: "QA-08",
            decision: "PASS",
            evidence,
          });
          await call(owner, "task", {
            taskId: deployment._id,
            stage: 0,
            complete: false,
            note: reason,
          });
        },
      );
      await t.test(
        "only current MC recommendations or explicit CC overrides release common client changes; two slots and review release hold",
        async () => {
          const bank = Array.from({ length: 35 }, (_, i) => ({
            id: `CL-${i}`,
            kind: i < 20 ? "CL1" : "CL2",
            title: `Synthetic client change ${i}`,
            instructions: reason,
            acceptance: reason,
            minutes: 60,
          }));
          await call(cc, "bank", {
            policyVersion: "phase-nine-bank",
            items: bank,
          });
          await assert.rejects(
            call(cc, "cl-propose", {
              teamId,
              itemCode: "CL-0",
              userId: gamers[0]._id,
            }),
            /assigned MC/,
          );
          await assert.rejects(
            call(otherMC, "cl-propose", { teamId, itemCode: "CL-0" }),
            (error) => error.status === 403,
          );
          for (let i = 0; i < 2; i++) {
            await call(mc, "cl-propose", {
              teamId,
              itemCode: `CL-${i}`,
              userId: gamers[0]._id,
            });
            await call(cc, "cl-release", {
              itemCode: `CL-${i}`,
              eventKey: `phase-nine-client-${i}`,
            });
          }
          await call(cc, "cl-release", {
            itemCode: "CL-2",
            eventKey: "phase-nine-client-blocked",
          });
          assert.equal(
            (await snap()).clients.filter((row) => row.state === "INELIGIBLE")
              .length,
            1,
          );
          const first = (await snap()).clients.find(
            (row) => row.state === "ASSIGNED",
          );
          await call(gamers[0], "cl-work", {
            clientId: first._id,
            next: "WORKING",
          });
          await call(gamers[0], "cl-work", {
            clientId: first._id,
            next: "IN_REVIEW",
            evidence,
          });
          await call(cc, "cl-release", {
            itemCode: "CL-2",
            eventKey: "phase-nine-client-override",
            assignments: [{ teamId, userId: gamers[1]._id, reason }],
          });
          assert.equal(
            (await snap()).clients.filter((row) =>
              ["ASSIGNED", "WORKING", "REWORK"].includes(row.state),
            ).length,
            2,
          );
          await assert.rejects(
            call(mc, "cl-work", { clientId: first._id, next: "REWORK" }),
            /active slot/,
          );
          for (const row of (await snap()).clients.filter((row) =>
            ["ASSIGNED", "IN_REVIEW"].includes(row.state),
          )) {
            if (row.state === "ASSIGNED") {
              await call(actor(row.userId), "cl-work", {
                clientId: row._id,
                next: "WORKING",
              });
              await call(actor(row.userId), "cl-work", {
                clientId: row._id,
                next: "IN_REVIEW",
                evidence,
              });
            }
            await call(mc, "cl-work", { clientId: row._id, next: "ACCEPTED" });
          }
        },
      );
      await t.test(
        "seven latest independent gates retain history, deny unresolved work and stale closure, and preserve source cohorts",
        async () => {
          const gates = async () => {
            for (let index = 1; index <= 7; index++)
              await call(cc, "gate", {
                teamId,
                index,
                decision: "PASS",
                evidence,
              });
          };
          await assert.rejects(
            call(cc, "gate", {
              teamId,
              index: 1,
              code: "QA-06",
              decision: "PASS",
              evidence,
            }),
            /Choose one/,
          );
          await assert.rejects(
            call(mc, "gate", { teamId, index: 1, decision: "PASS", evidence }),
            (error) => error.status === 403,
          );
          await gates();
          await call(cc, "gate", {
            teamId,
            index: 7,
            decision: "BLOCKED",
            evidence,
          });
          await assert.rejects(
            call(cc, "accept", { teamId, decision: "ACCEPTED" }),
            /seven latest/,
          );
          const probe = {
            _id: "pending-probe",
            cohortId,
            sprintId,
            teamId,
            userId: gamers[0]._id,
            state: "PENDING",
            createdAt: now,
            data: { kind: "APPEAL" },
          };
          await models.PilotReview.create(probe);
          await gates();
          await assert.rejects(
            call(cc, "accept", { teamId, decision: "ACCEPTED" }),
            /pending reviews, appeals/,
          );
          await models.PilotReview.updateOne(
            { _id: probe._id },
            { $set: { state: "SUPERSEDED" } },
          );
          await gates();
          await call(cc, "accept", { teamId, decision: "ACCEPTED" });
          assert.equal((await snap()).execution[0].keyCurrent, true);
          const gate7 = (await snap()).sprint.data.gates.find(
            (row) => row.code === "AC-7",
          );
          assert.ok(gate7.history.length >= 3);
          const playerView = await snap(gamers[0]);
          assert.ok(
            playerView.sprint.data.gates.every(
              (gate) =>
                !Object.hasOwn(gate, "reason") &&
                !Object.hasOwn(gate, "history"),
            ),
          );
          assert.ok(
            playerView.execution[0].gates.every(
              (gate) => !Object.hasOwn(gate, "reason"),
            ),
          );
          await models.PilotTask.updateOne(
            { _id: (await task("BE-05"))._id },
            { $set: { "data.blocker": { note: reason, by: gamers[0]._id } } },
          );
          assert.equal((await snap()).execution[0].keyCurrent, false);
          await assert.rejects(
            call(cc, "close"),
            /Accepted sprint evidence changed/,
          );
          await gates();
          await call(cc, "accept", { teamId, decision: "ACCEPTED" });
          await call(cc, "close");
          assert.deepEqual(
            await models.PilotSprint.findById("prior-legacy").lean(),
            prior,
          );
          const final = await snap();
          for (const row of final.tasks)
            assert.equal(
              row.data.dueAt,
              initial.tasks.find((original) => original._id === row._id).data
                .dueAt,
            );
        },
      );
      await t.test(
        "already loaded scheduled packages retain their saved execution contract, assignments and progress",
        async () => {
          const current = await snap();
          const saved = structuredClone(current.sprint);
          saved._id = "older-scheduled-package";
          saved.data.teams.forEach((team) => {
            delete team.executionPolicy;
            delete team.executionManifestHash;
          });
          await models.PilotSprint.create(saved);
          await models.PilotTask.insertMany(
            current.tasks.map((task) => ({
              ...task,
              _id: `${saved._id}:${task.data.code}`,
              sprintId: saved._id,
            })),
          );
          const before = await models.PilotSprint.findById(saved._id).lean();
          const tasksBefore = await models.PilotTask.find({
            sprintId: saved._id,
          })
            .sort({ _id: 1 })
            .lean();
          const usersBefore = await models.User.find({})
            .sort({ _id: 1 })
            .lean();
          const historical = await pilotSnapshot(cc, now, saved._id);
          assert.deepEqual(historical.execution, []);
          assert.equal(historical.tasks.length, 20);
          assert.deepEqual(
            await models.PilotSprint.findById(saved._id).lean(),
            before,
          );
          assert.deepEqual(
            await models.PilotTask.find({ sprintId: saved._id })
              .sort({ _id: 1 })
              .lean(),
            tasksBefore,
          );
          assert.deepEqual(
            await models.User.find({}).sort({ _id: 1 }).lean(),
            usersBefore,
          );
        },
      );
    } finally {
      await mongoose.disconnect();
    }
  },
);
