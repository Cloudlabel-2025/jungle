import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { randomUUID } from "node:crypto";
import { models } from "../lib/db.js";
import { pilotFixture, sprintConfig } from "./pilot-fixture.mjs";
import { pilotAction, pilotSnapshot } from "../lib/pilot-engine.js";
import { deliverySource } from "../lib/scheduled-delivery-store.js";
import { DELIVERY_POLICY } from "../lib/scheduled-delivery-rules.js";

test(
  "scheduled delivery: saved source, immutable Git claims, independent runtime verification and resubmission",
  { skip: !process.env.TEST_MONGODB_URI, timeout: 120000 },
  async (t) => {
    const uri = new URL(process.env.TEST_MONGODB_URI);
    uri.pathname = `/delivery_${Date.now()}`;
    process.env.MONGODB_URI = uri.toString();
    try {
      const { cc, mc, otherMC, gamers, teams, cohortId } =
        await pilotFixture(2);
      await models.WeekOneProgram.updateOne(
        { _id: cohortId },
        { $set: { "data.scheduledDeliveryPolicy": DELIVERY_POLICY } },
      );
      let now = new Date("2026-11-07T07:00:00Z");
      const reason =
        "Synthetic source handoff evidence in a disposable database, not learner UAT.";
      const evidence = "https://example.invalid/executed-tests",
        commit = "a".repeat(40),
        teamId = teams[0].id;
      const call = (u, action, body = {}) =>
        pilotAction(
          u,
          action,
          { requestId: randomUUID(), reason, ...body },
          now,
        );
      const snap = (u = cc) => pilotSnapshot(u, now);
      await call(cc, "draft", { config: sprintConfig(teams, mc) });
      await call(cc, "approve");
      await call(cc, "load");
      assert.equal((await snap()).teams[0].deliveryPolicy, DELIVERY_POLICY);
      now = new Date("2026-11-09T07:00:00Z");
      for (const team of teams)
        await call(mc, "kickoff", { teamId: team.id, evidence: reason });
      const initial = await snap(),
        originalUsers = await models.User.find({}).sort({ _id: 1 }).lean();
      const code = initial.tasks.find(
          (row) => row.teamId === teamId && row.data.code === "FE-01",
        ),
        owner = gamers.find((row) => row._id === code.userId);
      const current = async () =>
        (await snap()).tasks.find((row) => row._id === code._id);
      const actor = (id) => [cc, mc, ...gamers].find((row) => row._id === id);
      await call(owner, "task", { taskId: code._id, next: "Working" });
      const proof = {
        teamId,
        taskId: code._id,
        commit,
        contributionUrl: `https://github.com/qa/crew/commit/${commit}`,
        contribution: reason,
        tests:
          "Ran the real application tests; expected accepted requests and observed the expected response.",
        runtimeEvidence: evidence,
      };
      let captured, firstFinal;
      await t.test(
        "source cannot be invented from request files or stale lab versions and repository claims stay unverified",
        async () => {
          await assert.rejects(
            call(owner, "task", { taskId: code._id, next: "In Review" }),
            /Capture the saved source/,
          );
          await assert.rejects(
            call(owner, "delivery-capture", {
              ...proof,
              cardVersion: (await current()).version,
              sourceVersion: 1,
              files: { "fake.js": "forged" },
            }),
            /Save the team Code Lab/,
          );
          await models.TeamLab.create({
            _id: JSON.stringify([cohortId, teamId]),
            cohortId,
            teamId,
            version: 1,
            updatedAt: now,
            files: [
              { path: "src/App.jsx", content: "export const value = 1;" },
              {
                path: "tests/app.test.js",
                content: "test('fixture',()=>assert.equal(1,1));",
              },
            ],
          });
          await assert.rejects(
            call(owner, "delivery-capture", {
              ...proof,
              cardVersion: (await current()).version,
              sourceVersion: 1,
            }),
            /assign the team repository/,
          );
          await models.TeamRepository.create({
            _id: teamId,
            teamId,
            cohortId,
            url: "https://github.com/qa/crew",
            version: 1,
            createdBy: cc._id,
            createdAt: now,
            updatedBy: cc._id,
            updatedAt: now,
          });
          await assert.rejects(
            call(owner, "delivery-capture", {
              ...proof,
              cardVersion: (await current()).version,
              sourceVersion: 0,
            }),
            /current source version/,
          );
          await assert.rejects(
            call(owner, "delivery-capture", {
              ...proof,
              commit: "b".repeat(40),
              cardVersion: (await current()).version,
              sourceVersion: 1,
            }),
            /same commit/,
          );
          const output = await call(owner, "delivery-capture", {
            ...proof,
            cardVersion: (await current()).version,
            sourceVersion: 1,
            sourceVerified: true,
            runtimeVerified: true,
          });
          captured = output.checkpoint;
          const source = await deliverySource(owner, captured.id);
          assert.equal(
            source.proof.status,
            "CLAIMED_AWAITING_INDEPENDENT_VERIFICATION",
          );
          assert.equal(source.files[0].content, "export const value = 1;");
          const view = await snap(owner);
          assert.equal(
            view.daily.find((row) => row.state === "SOURCE_CHECKPOINT").data
              .files,
            undefined,
          );
          await assert.rejects(
            deliverySource(gamers[5], captured.id),
            (error) => error.status === 403,
          );
          await assert.rejects(
            deliverySource(otherMC, captured.id),
            (error) => error.status === 403,
          );
          await call(owner, "delivery-capture", {
            ...proof,
            cardVersion: (await current()).version,
            sourceVersion: 1,
          });
          assert.equal(
            await models.PilotDaily.countDocuments({
              state: "SOURCE_CHECKPOINT",
            }),
            1,
          );
          await models.TeamLab.updateOne(
            { teamId },
            {
              $set: {
                version: 2,
                "files.0.content": "export const value = 2;",
              },
            },
          );
          assert.equal(
            (await deliverySource(mc, captured.id)).files[0].content,
            "export const value = 1;",
          );
        },
      );
      await t.test(
        "final reviews seal the captured source and require independent explicit Git/runtime verification",
        async () => {
          await call(owner, "task", {
            taskId: code._id,
            evidence,
            summary: reason,
          });
          for (let stage = 0; stage < 5; stage++) {
            await call(owner, "task", {
              taskId: code._id,
              stage,
              complete: true,
              note: reason,
            });
            if ([0, 1, 3].includes(stage)) {
              const review = (await snap()).reviews.find(
                (row) =>
                  row.data.taskId === code._id &&
                  row.data.index === stage &&
                  row.state === "PENDING",
              );
              await call(actor(review.data.reviewerId), "review", {
                reviewId: review._id,
                decision: "OK",
              });
            }
          }
          await call(owner, "task", { taskId: code._id, next: "In Review" });
          firstFinal = (await snap()).reviews.find(
            (row) =>
              row.data.taskId === code._id &&
              row.data.kind === "FINAL" &&
              row.state === "PENDING",
          );
          assert.equal(firstFinal.data.deliverySubmission.id, captured.id);
          await assert.rejects(
            call(owner, "delivery-capture", {
              ...proof,
              cardVersion: (await current()).version,
              sourceVersion: 2,
            }),
            /working scheduled task/,
          );
          await assert.rejects(
            call(mc, "review", { reviewId: firstFinal._id, decision: "OK" }),
            /Independently verify/,
          );
          await call(mc, "review", {
            reviewId: firstFinal._id,
            decision: "REWORK",
          });
          assert.equal((await current()).state, "Rework");
        },
      );
      await t.test(
        "source corrections supersede obsolete appeals, preserve old files and bind new approval to the new submission",
        async () => {
          await call(owner, "reassess", {
            reviewId: firstFinal._id,
            evidence: reason,
          });
          const appeal = (await snap()).reviews.find(
            (row) => row.data.kind === "APPEAL" && row.state === "PENDING",
          );
          await call(owner, "task", { taskId: code._id, next: "Working" });
          await call(owner, "delivery-capture", {
            ...proof,
            commit: "b".repeat(40),
            contributionUrl: "https://github.com/qa/crew/pull/12",
            cardVersion: (await current()).version,
            sourceVersion: 2,
          });
          assert.equal(
            (await models.PilotReview.findById(appeal._id).lean()).state,
            "SUPERSEDED",
          );
          const card = await current();
          assert.equal(card.data.deliveryHistory[0].id, captured.id);
          await call(owner, "task", { taskId: code._id, next: "In Review" });
          const review = (await snap()).reviews.find(
            (row) =>
              row.data.taskId === code._id &&
              row.data.kind === "FINAL" &&
              row.state === "PENDING",
          );
          await call(mc, "review", {
            reviewId: review._id,
            decision: "OK",
            sourceVerified: true,
            runtimeVerified: true,
            runtimeEvidence: evidence,
          });
          const accepted = await current();
          assert.equal(accepted.state, "Accepted");
          assert.equal(accepted.data.dueAt, code.data.dueAt);
          const decided = await models.PilotReview.findById(review._id).lean();
          assert.equal(
            decided.data.deliveryVerification.method,
            "HUMAN_VERIFIED",
          );
          assert.equal(
            decided.data.deliveryVerification.checkpointId,
            accepted.data.deliverySubmission.id,
          );
          assert.equal(
            (await deliverySource(owner, captured.id)).sourceVersion,
            1,
          );
          assert.deepEqual(
            await models.User.find({}).sort({ _id: 1 }).lean(),
            originalUsers,
          );
        },
      );
    } finally {
      await mongoose.disconnect();
    }
  },
);
