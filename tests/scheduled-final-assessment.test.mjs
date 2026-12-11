import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { randomUUID } from "node:crypto";
import { models } from "../lib/db.js";
import { pilotFixture, sprintConfig } from "./pilot-fixture.mjs";
import { pilotAction, pilotSnapshot } from "../lib/pilot-engine.js";
import { authorisedFile } from "../lib/pilot-storage.js";
import {
  DELIVERY_POLICY,
  regressionCriteria,
} from "../lib/scheduled-delivery-rules.js";
import partB from "../lib/pilot-part-b.json" with { type: "json" };

test(
  "scheduled final assessment: 28 observed regressions, staffed defences and private MC/CC document issuance",
  { skip: !process.env.TEST_MONGODB_URI, timeout: 180000 },
  async (t) => {
    const uri = new URL(process.env.TEST_MONGODB_URI);
    uri.pathname = `/scheduled_final_${Date.now()}`;
    process.env.MONGODB_URI = uri.toString();
    try {
      const { cc, cc2, mc, gamers, teams, cohortId } = await pilotFixture(1),
        teamId = teams[0].id;
      await models.WeekOneProgram.updateOne(
        { _id: cohortId },
        { $set: { "data.scheduledDeliveryPolicy": DELIVERY_POLICY } },
      );
      const reason =
          "Synthetic independent assessment observations, not actual learner acceptance or production UAT.",
        evidence = "https://example.invalid/final-evidence",
        commit = "a".repeat(40);
      const extras = [1, 2].map((i) => ({
        ...mc,
        _id: `arena-extra-${i}`,
        email: `arena-${i}@test.invalid`,
      }));
      await models.User.insertMany(extras);
      const assessors = [mc, cc, cc2, ...extras];
      let now = new Date("2026-12-04T07:00:00Z");
      const call = (u, action, body = {}) =>
        pilotAction(
          u,
          action,
          { requestId: randomUUID(), reason, ...body },
          now,
        );
      const act = (u, action, body = {}) =>
        call(u, action, { teamId, ...body });
      const snap = (u = cc) => pilotSnapshot(u, now);
      for (let number = 1; number < 5; number++)
        await models.PilotSprint.create({
          _id: `historical-${number}`,
          cohortId,
          state: "CLOSED",
          version: 1,
          createdAt: new Date(`2026-11-0${number}T07:00:00Z`),
          data: {
            number,
            teams: [
              { teamId, members: teams[0].members, leaderId: gamers[0]._id },
            ],
            gates: [],
            acceptances: [
              { teamId, decision: "ACCEPTED", key: `Key ${number}` },
            ],
          },
        });
      const old = await models.PilotSprint.find({ _id: /^historical/ })
        .sort({ _id: 1 })
        .lean();
      const template = partB.sprints.find((row) => row.number === 5),
        config = {
          ...sprintConfig(teams, mc, 2),
          number: 5,
          template,
          contentApproval: reason,
          kickoffStart: "2026-12-07T04:30:00Z",
          kickoffEnd: "2026-12-07T04:30:00Z",
          dueAt: "2026-12-11T11:30:00Z",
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
      now = new Date("2026-12-05T07:00:00Z");
      await call(cc, "load");
      now = new Date("2026-12-07T07:00:00Z");
      await act(mc, "kickoff", { evidence: reason });
      let state = await snap();
      const sprintId = state.sprint._id;
      now = new Date("2026-12-11T08:00:00Z");
      // Synthetic prerequisite completion isolates the final-evidence guards. It
      // does not claim a full learner rehearsal or execution of their application.
      for (const task of state.tasks)
        await models.PilotTask.updateOne(
          { _id: task._id },
          {
            $set: {
              state: "Accepted",
              "data.acceptedAt": now.toISOString(),
              "data.stages": task.data.stages.map((row) => ({
                ...row,
                state: "Complete",
                review: "OK",
                by: task.userId,
                note: reason,
                at: now,
              })),
              "data.evidence": [
                { url: evidence, summary: reason, by: task.userId, at: now },
              ],
            },
          },
        );
      const release = await models.PilotTask.findOne({
          sprintId,
          "data.code": "OP-18",
        }).lean(),
        owner = gamers.find((row) => row._id === release.userId);
      await models.PilotTask.updateOne(
        { _id: release._id },
        { $set: { state: "Working" } },
      );
      for (const code of release.data.depends) {
        const from = await models.PilotTask.findOne({
          sprintId,
          "data.code": code,
        }).lean();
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
              to: release._id,
              sourceAcceptedAt: from.data.acceptedAt,
              readyAt: now.toISOString(),
            },
          });
      }
      await models.TeamRepository.create({
        _id: teamId,
        teamId,
        cohortId,
        url: "https://github.com/qa/final",
        version: 1,
        createdBy: cc._id,
        createdAt: now,
        updatedBy: cc._id,
        updatedAt: now,
      });
      await models.TeamLab.create({
        _id: JSON.stringify([cohortId, teamId]),
        cohortId,
        teamId,
        version: 1,
        updatedAt: now,
        files: [
          { path: "src/app.js", content: "export const release = 'fixture';" },
        ],
      });
      await act(owner, "delivery-capture", {
        taskId: release._id,
        cardVersion: release.version,
        sourceVersion: 1,
        commit,
        contributionUrl: `https://github.com/qa/final/commit/${commit}`,
        contribution: reason,
        tests: reason,
        runtimeEvidence: evidence,
      });
      await act(owner, "task", { taskId: release._id, next: "In Review" });
      const review = (await snap()).reviews.find(
        (row) => row.data.taskId === release._id && row.state === "PENDING",
      );
      await act(mc, "review", {
        reviewId: review._id,
        decision: "OK",
        sourceVerified: true,
        runtimeVerified: true,
        runtimeEvidence: evidence,
      });
      const common = {
        commit,
        target: evidence,
        evidence,
        findings: reason,
        environment: "ISOLATED_STAGING",
        sharedReleaseUnchanged: true,
      };
      await t.test(
        "unrun/failed regressions cannot become passing and changed records require new CC verification",
        async () => {
          await assert.rejects(
            act(mc, "assessment-record", {
              ...common,
              kind: "REGRESSION_28",
              checks: [],
            }),
            /28 frozen/,
          );
          const checks = regressionCriteria.map((row) => ({
            id: row.id,
            outcome: "PASS",
            evidence,
            observed: reason,
          }));
          checks[0].outcome = "BLOCKED";
          const first = await act(mc, "assessment-record", {
            ...common,
            kind: "REGRESSION_28",
            checks,
          });
          await assert.rejects(
            act(mc, "assessment-verify", {
              kind: "REGRESSION_28",
              evidenceId: first.assessment.id,
              decision: "PASS",
            }),
            (error) => error.status === 403,
          );
          await assert.rejects(
            act(cc, "assessment-verify", {
              kind: "REGRESSION_28",
              evidenceId: first.assessment.id,
              decision: "PASS",
            }),
            /Failed\/blocked/,
          );
          await act(cc, "assessment-verify", {
            kind: "REGRESSION_28",
            evidenceId: first.assessment.id,
            decision: "BLOCKED",
          });
          checks[0].outcome = "PASS";
          const second = await act(mc, "assessment-record", {
            ...common,
            kind: "REGRESSION_28",
            checks,
          });
          await assert.rejects(
            act(cc, "assessment-verify", {
              kind: "REGRESSION_28",
              evidenceId: first.assessment.id,
              decision: "PASS",
            }),
            /evidence changed/,
          );
          await act(cc, "assessment-verify", {
            kind: "REGRESSION_28",
            evidenceId: second.assessment.id,
            decision: "PASS",
          });
          const failedRollback = await act(mc, "assessment-record", {
            ...common,
            kind: "RELEASE_ROLLBACK",
            baseline: evidence,
            rollback: evidence,
            rollbackVerified: false,
          });
          await assert.rejects(
            act(cc, "assessment-verify", {
              kind: "RELEASE_ROLLBACK",
              evidenceId: failedRollback.assessment.id,
              decision: "PASS",
            }),
            /Failed safety/,
          );
          const rollback = await act(mc, "assessment-record", {
            ...common,
            kind: "RELEASE_ROLLBACK",
            baseline: evidence,
            rollback: evidence,
            rollbackVerified: true,
          });
          await act(cc, "assessment-verify", {
            kind: "RELEASE_ROLLBACK",
            evidenceId: rollback.assessment.id,
            decision: "PASS",
          });
          assert.equal(
            await models.PilotDaily.countDocuments({
              state: "ASSESSMENT_EVIDENCE",
            }),
            4,
          );
          const player = await snap(gamers[0]);
          assert.ok(!player.teams[0].assessmentHistory);
          assert.ok(
            !player.teams[0].assessmentEvidence.REGRESSION_28.verification,
          );
        },
      );
      let advisoryId, questionVersion;
      await t.test(
        "five assigned human arenas bind witnessed defences to the approved release commit and retain findings",
        async () => {
          await act(cc, "final-friday-plan", {
            policyVersion: "arena-current",
            startAt: "2026-12-11T04:30:00Z",
            assessorIds: assessors.map((row) => row._id),
          });
          const exported = (
            await act(mc, "final-friday-export", {
              commit,
              sanitised: true,
              sourceArtifactLink: evidence,
              deployedTestUrl: evidence,
            })
          ).export;
          const payload = {
            schema_version: partB.finalFriday.advisoryOutput.schema_version,
            run_metadata: {
              export_id: exported.export_id,
              source_snapshots: [{ team_id: "T01", commit_sha: commit }],
            },
            gamer_question_sets: exported.individual_gamer_dossiers.map(
              (row) => ({
                gamer_id: row.gamer_id,
                team_id: "T01",
                questions: structuredClone(
                  partB.finalFriday.advisoryOutput.gamer_question_sets[0]
                    .questions,
                ),
              }),
            ),
            team_reviews: [],
            provisional_assessments: [],
          };
          const imported = await act(mc, "final-friday-import", { payload });
          advisoryId = imported.advisoryId;
          await act(mc, "final-question-review", {
            advisoryId,
            questionVersion: 1,
            questionSets: payload.gamer_question_sets,
          });
          questionVersion = (
            await models.PilotEvent.findById(advisoryId).lean()
          ).data.version;
          await act(cc, "final-question-approve", {
            advisoryId,
            questionVersion,
          });
          const demos = (await snap()).tasks
            .filter((row) => row.data.technicalRole === "Business persona")
            .sort((a, b) => a.data.code.localeCompare(b.data.code));
          const body = {
            taskId: demos[0]._id,
            decision: "PASS",
            defenceMinutes: 5,
            observedAt: "2026-12-11T04:35:00Z",
            evidence,
            advisoryId,
            questionVersion,
          };
          await assert.rejects(
            act(cc, "final-demo-witness", body),
            /assigned persona-arena/,
          );
          await assert.rejects(
            act(mc, "final-demo-witness", {
              ...body,
              observedAt: "2026-12-11T02:00:00Z",
            }),
            /arena window/,
          );
          await act(mc, "final-demo-witness", { ...body, decision: "BLOCKED" });
          for (let i = 0; i < demos.length; i++)
            await act(assessors[i], "final-demo-witness", {
              ...body,
              taskId: demos[i]._id,
            });
          const witness = await models.PilotDaily.findById(
            `${demos[0]._id}:final-witness`,
          ).lean();
          assert.equal(witness.data.history[0].decision, "BLOCKED");
          assert.equal(witness.data.commit, undefined);
          assert.equal(witness.data.assessorId, mc._id);
        },
      );
      let files;
      await t.test(
        "core key and private report issuance do not require optional bonuses; stale staff or evidence blocks issue",
        async () => {
          for (const gamer of gamers)
            await act(cc, "final-profile", {
              userId: gamer._id,
              rubricVersion: "Existing final rubric",
              criteria: partB.finalFriday.passport.page1.criterion_scores.map(
                (row) => ({
                  criterion_id: row.criterion_id,
                  approved_score: row.max_score,
                  evidence_refs: [evidence],
                }),
              ),
            });
          await act(cc, "core-results", {
            results: gamers.map((row) => ({
              userId: row._id,
              score: 100,
              evidence,
            })),
          });
          for (let index = 1; index <= 7; index++)
            await act(cc, "gate", { index, decision: "PASS", evidence });
          await models.User.updateOne(
            { _id: extras[1]._id },
            { $set: { active: false } },
          );
          await assert.rejects(
            act(cc, "accept", { decision: "ACCEPTED" }),
            /Current authorised staff/,
          );
          await models.User.updateOne(
            { _id: extras[1]._id },
            { $set: { active: true } },
          );
          await act(cc, "accept", { decision: "ACCEPTED" });
          assert.equal(
            await models.PilotLedger.countDocuments({ state: "ADMIN_CHAIR" }),
            0,
          );
          const generated = await act(cc, "final-report-generate", {
            userId: gamers[0]._id,
            course: "Synthetic course",
            projectId: "Alumni Connect",
            commit,
            sanitised: true,
            sourceArtifactLink: evidence,
            deployedTestUrl: evidence,
          });
          files = generated.files;
          assert.equal(files.length, 2);
          const pair = {
            userId: gamers[0]._id,
            passportId: files.find((row) => row.kind === "PASSPORT").id,
            certificateId: files.find((row) => row.kind === "CERTIFICATE").id,
            passportPages: 2,
            certificateWordingVerified: true,
            evidenceVerified: true,
          };
          await assert.rejects(
            authorisedFile(gamers[0], pair.passportId),
            (error) => error.status === 403,
          );
          await act(mc, "final-report-review", pair);
          await models.User.updateOne(
            { _id: mc._id },
            { $set: { permissions: [] } },
          );
          await assert.rejects(
            act(cc, "final-report-issue", { userId: gamers[0]._id }),
            /Current authorised staff/,
          );
          await models.User.updateOne(
            { _id: mc._id },
            { $unset: { permissions: 1 } },
          );
          await act(cc, "final-report-issue", { userId: gamers[0]._id });
          assert.equal(
            (await authorisedFile(gamers[0], pair.passportId))._id,
            pair.passportId,
          );
          await assert.rejects(
            authorisedFile(gamers[1], pair.passportId),
            (error) => error.status === 403,
          );
          if (process.env.P20_DOCUMENT_JOURNEY === 'true') {
            const { finalDocumentJourney } = await import('./local-final-document-journey.mjs');
            await finalDocumentJourney({ owner: gamers[0], peer: gamers[1], mc, cc, unassigned: { ...mc, _id: 'pilot-other-mc', email: 'other-mc@pilot.invalid' }, ...pair });
          }
          await act(cc, "final-report-reopen", { userId: gamers[0]._id });
          await assert.rejects(
            authorisedFile(gamers[0], pair.passportId),
            (error) => error.status === 403,
          );
          assert.deepEqual(
            await models.PilotSprint.find({ _id: /^historical/ })
              .sort({ _id: 1 })
              .lean(),
            old,
          );
          assert.ok(
            (
              await models.PilotDaily.findById(
                `${sprintId}:private-final-report:${gamers[0]._id}`,
              ).lean()
            ).data.history.some((row) => row.state === "FINAL_REPORT_ISSUED"),
          );
        },
      );
    } finally {
      await mongoose.disconnect();
    }
  },
);
