import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { connect, models, createModels } from "../lib/db.js";
import { runWithCollege } from "../lib/college-context.js";
import { questAction, questSnapshot } from "../lib/question-quest.js";
import { baselineReady, questJudgement } from "../lib/question-quest-rules.js";
import { SCHEDULED_BASELINE_POLICY } from "../lib/day-one-policy.js";
import { dayOneAction } from "../lib/day-one.js";
import { fixtureConfig } from "./day-one-fixture.mjs";
import { blankProgram } from "../lib/week-one-program-rules.js";

test("Quest rubric and baseline clearance are independent from core marks", () => {
  const d = {
    submissions: [{ id: "revision" }],
    questSeal: { revision: "revision" },
    verification: { revision: "revision", status: "VERIFIED" },
  };
  assert.equal(baselineReady(d), true);
  assert.equal(baselineReady({ ...d, submissions: [{ id: "new" }] }), false);
  for (let week = 1; week <= 6; week++) {
    assert.equal(
      questJudgement(week, {
        grade: "ZERO",
        sincere: true,
        reason: "Sincere question with supporting review evidence",
      }).points,
      0,
    );
    assert.throws(() =>
      questJudgement(week, {
        grade: "GOOD",
        sincere: false,
        reason: "Spam is not eligible for points",
      }),
    );
  }
});

test(
  "Private Quest lifecycle, concurrency, access and preservation",
  { skip: !process.env.TEST_MONGODB_URI, timeout: 120000 },
  async (t) => {
    const uri = new URL(process.env.TEST_MONGODB_URI);
    uri.pathname = `/quest_${Date.now()}`;
    process.env.MONGODB_URI = uri.toString();
    await connect();
    for (const name of [
      "User",
      "Cohort",
      "Team",
      "WeekOneProgram",
      "WeekOneRelease",
      "DayOneSetup",
      "DayOneRecord",
      "WeekOneEvent",
      "QuestWeek",
      "QuestQuestion",
      "PilotSprint",
    ])
      await models[name].init();
    const cohortId = "quest-cohort",
      at = new Date("2026-11-02T06:00:00Z"),
      why = "Synthetic fixture review, with preserved source and evidence.";
    const account = (id, role) => ({
      _id: id,
      name: id,
      email: `${id}@quest.invalid`,
      cohortId,
      role,
      rewardVersion: 2,
    });
    const cc = account("cc", "CENTRE_COMMAND"),
      mc = account("mc", "MISSION_COMMANDER"),
      other = account("other-mc", "MISSION_COMMANDER");
    const players = [0, 1, 2, 3].map((i) => account(`g${i}`, "GAMER")),
      [g0, g1] = players;
    const outsider = { ...account("outside", "GAMER"), cohortId: "outside" };
    const config = {
      ...fixtureConfig(),
      baselinePolicy: SCHEDULED_BASELINE_POLICY,
      version: 1,
      durationMinutes: 90,
    };
    const call = (u, action, body = {}, when = at) =>
      questAction(u, action, { week: 1, ...body }, when);
    const view = (u, query = {}) => questSnapshot(u, { week: 1, ...query }, at);
    const question = (id) => models.QuestQuestion.findById(id).lean();
    const snapshot = async () =>
      JSON.stringify(
        await Promise.all([
          models.WeekOneProgram.find().sort({ _id: 1 }).lean(),
          models.WeekOneRelease.find().sort({ _id: 1 }).lean(),
          models.User.find().sort({ _id: 1 }).lean(),
          models.PilotSprint.find().sort({ _id: 1 }).lean(),
        ]),
      );
    let q1, q2, before;
    try {
      await models.User.insertMany([cc, mc, other, ...players, outsider]);
      await models.Cohort.create({
        _id: cohortId,
        name: "Quest fixtures",
        college: "Synthetic",
        startDate: config.day,
      });
      await models.WeekOneProgram.create({
        _id: cohortId,
        version: 1,
        data: {
          ...blankProgram(),
          progressionMode: "SCHEDULED",
          groups: [
            { id: "temp-a", name: "Temporary A", members: ["g0", "g1", "g2"] },
            { id: "temp-b", name: "Temporary B", members: ["g3"] },
          ],
        },
      });
      await models.WeekOneRelease.create({
        _id: cohortId,
        revision: 1,
        days: [{ day: 1, state: "OPEN", content: config }],
      });
      await models.DayOneSetup.create({
        _id: cohortId,
        revision: 1,
        released: config,
      });
      for (const player of players)
        await models.DayOneRecord.create({
          _id: `${cohortId}:${player._id}`,
          cohortId,
          userId: player._id,
          version: 1,
          data: {
            config,
            startedAt: "2026-11-02T05:30:00Z",
            deadline: "2026-11-02T07:00:00Z",
            submissions: [
              {
                id: `baseline-${player._id}`,
                at: "2026-11-02T05:40:00Z",
                url: "https://example.invalid/baseline",
              },
            ],
            verification: {
              status: "VERIFIED",
              revision: `baseline-${player._id}`,
              actorId: cc._id,
            },
            assessment: { total: 0, max: 33 },
            extensions: [],
            ledger: [],
          },
        });
      before = await snapshot();
      await t.test(
        "completion/academy cohorts do not inherit Quest policy",
        async () => {
          await models.WeekOneProgram.updateOne(
            { _id: cohortId },
            { $set: { "data.progressionMode": "COMPLETION" } },
          );
          assert.equal((await view(cc)).canPrepare, false);
          await assert.rejects(
            call(cc, "prepare", {
              groupMCs: { "temp-a": "mc", "temp-b": "other-mc" },
            }),
            /explicitly scheduled/,
          );
          await models.WeekOneProgram.updateOne(
            { _id: cohortId },
            { $set: { "data.progressionMode": "SCHEDULED" } },
          );
        },
      );
      await t.test(
        "unconfigured cohorts stay disabled; only CC pins saved groups",
        async () => {
          assert.equal((await view(g0)).state, "UNCONFIGURED");
          await assert.rejects(
            call(g0, "seal-baseline", { version: 1 }),
            /configure Quest/,
          );
          await assert.rejects(
            call(mc, "prepare", {
              groupMCs: { "temp-a": "mc", "temp-b": "other-mc" },
            }),
            (e) => e.status === 403,
          );
          await assert.rejects(
            call(cc, "prepare", {
              groupMCs: { "temp-a": "outside", "temp-b": "mc" },
            }),
            (e) => e.status === 403,
          );
          await call(cc, "prepare", {
            groupMCs: { "temp-a": "mc", "temp-b": "other-mc" },
          });
          assert.equal((await view(g0)).state, "BASELINE_PENDING");
          assert.deepEqual((await view(g0)).questions, []);
          await assert.rejects(
            call(g0, "submit", {
              entryKind: "HELP",
              text: why,
              requestId: "blocked-before-seal",
            }),
            (e) => e.status === 403,
          );
        },
      );
      await t.test(
        "sealing pins evidence and never changes marks/deadline; no minimum score",
        async () => {
          const original = await models.DayOneRecord.findOne({
            userId: "g0",
          }).lean();
          await assert.rejects(
            call(g0, "seal-baseline", { version: 0 }),
            /changed/,
          );
          await call(g0, "seal-baseline", { version: 1 });
          await call(g0, "seal-baseline", { version: 1 });
          const sealed = await models.DayOneRecord.findOne({
            userId: "g0",
          }).lean();
          assert.deepEqual(sealed.data.assessment, original.data.assessment);
          assert.equal(sealed.data.deadline, original.data.deadline);
          assert.deepEqual(sealed.data.submissions, original.data.submissions);
          assert.equal((await view(g0)).baseline.ready, true);
          await assert.rejects(
            dayOneAction(
              g0,
              "submit",
              {
                url: "https://example.invalid/changed",
                version: sealed.version,
              },
              at,
            ),
            /sealed/,
          );
          await call(g1, "seal-baseline", { version: 1 });
          const w = await view(cc);
          await assert.rejects(
            call(mc, "open", { version: w.version, reason: why }),
            (e) => e.status === 403,
          );
          await call(cc, "open", { version: w.version, reason: why });
        },
      );
      await t.test(
        "invalid and failed submissions consume no slots; concurrent submissions consume exactly two",
        async () => {
          const events = models.WeekOneEvent,
            create = events.create;
          const originalWeek = await models.QuestWeek.findOne({
            cohortId,
            week: 1,
          }).lean();
          try {
            events.create = async () => {
              throw new Error("Synthetic audit persistence failure");
            };
            await assert.rejects(
              call(g1, "submit", {
                entryKind: "COMPETITION",
                text: why,
                requestId: "transaction-must-rollback",
              }),
              /audit persistence failure/,
            );
          } finally {
            events.create = create;
          }
          assert.equal((await view(g1)).slotsUsed, 0);
          assert.deepEqual(
            await models.QuestWeek.findOne({ cohortId, week: 1 }).lean(),
            originalWeek,
          );
          await assert.rejects(
            call(g0, "submit", {
              entryKind: "COMPETITION",
              text: "short",
              requestId: "bad-question",
            }),
            (e) => e.status === 400,
          );
          assert.equal((await view(g0)).slotsUsed, 0);
          const results = await Promise.allSettled(
            [0, 1, 2].map((i) =>
              call(g0, "submit", {
                entryKind: "COMPETITION",
                text: `A sincere original competition question number ${i}?`,
                requestId: `competition-${i}`,
              }),
            ),
          );
          assert.equal(
            results.filter((r) => r.status === "fulfilled").length,
            2,
          );
          const rows = await models.QuestQuestion.find({
            gamerId: "g0",
            entryKind: "COMPETITION",
          })
            .sort({ slot: 1 })
            .lean();
          assert.deepEqual(
            rows.map((q) => q.slot),
            [1, 2],
          );
          [q1, q2] = rows.map((q) => q._id);
          const retry = rows[0];
          assert.equal(
            (
              await call(g0, "submit", {
                entryKind: retry.entryKind,
                text: retry.data.text,
                requestId: retry.requestId,
              })
            ).id,
            retry._id,
          );
          await assert.rejects(
            call(g0, "submit", {
              entryKind: "COMPETITION",
              text: "Changed retry payload with a different question?",
              requestId: retry.requestId,
            }),
            /already used/,
          );
          await assert.rejects(
            call(g0, "submit", {
              entryKind: "COMPETITION",
              text: why,
              requestId: "third-slot-request",
            }),
            /slots/,
          );
          for (let i = 0; i < 3; i++)
            await call(g0, "submit", {
              entryKind: "HELP",
              text: `A legitimate private help request ${i} with explanation.`,
              requestId: `help-request-${i}`,
            });
          assert.equal((await view(g0)).slotsUsed, 2);
          assert.equal((await view(g0)).questions.length, 5);
          await assert.rejects(
            call(
              g1,
              "submit",
              { entryKind: "HELP", text: why, requestId: "off-day-request" },
              new Date("2026-11-08T06:00:00Z"),
            ),
            /working date/,
          );
          assert.equal((await view(g1)).slotsUsed, 0);
        },
      );
      await t.test(
        "only author/current assigned MC/CC access private question; TL is not a scoring role",
        async () => {
          assert.equal((await view(g1)).questions.length, 0);
          assert.equal((await view(other)).questions.length, 0);
          assert.equal((await view(mc)).questions.length, 5);
          await assert.rejects(
            call(g1, "reply", {
              id: q1,
              version: 0,
              text: "Try to read another player's question",
            }),
            (e) => e.status === 403,
          );
          await assert.rejects(
            call(other, "judge", {
              id: q1,
              version: 0,
              grade: "OUTSTANDING",
              sincere: true,
              reason: why,
            }),
            (e) => e.status === 403,
          );
          await assert.rejects(
            call(outsider, "reply", { id: q1, version: 0, text: why }),
            (e) => [403, 404].includes(e.status),
          );
          await assert.rejects(
            call(g0, "judge", {
              id: q1,
              version: 0,
              grade: "GOOD",
              sincere: true,
              reason: why,
            }),
            (e) => e.status === 403,
          );
          await assert.rejects(
            view(g0, { before: q2 + "-invalid" }),
            (e) => e.status === 404,
          );
          await models.User.updateOne(
            { _id: "mc" },
            { $set: { permissions: [] } },
          );
          await assert.rejects(view(mc), (e) => e.status === 403);
          await models.User.updateOne(
            { _id: "mc" },
            { $unset: { permissions: 1 } },
          );
        },
      );
      await t.test(
        "MC judgements, sincere zero, CC corrections and follow-ups preserve history and slots",
        async () => {
          for (let i = 1; i <= 32; i++)
            await call(
              g0,
              "submit",
              {
                entryKind: "HELP",
                text: `Legitimate ongoing private help question ${i} with context.`,
                requestId: `pagination-help-${i}`,
              },
              new Date(+at + i * 60000),
            );
          const firstPage = await view(g0),
            older = await view(g0, { before: firstPage.next });
          assert.equal(firstPage.questions.length, 30);
          assert.equal(older.questions.length, 7);
          assert.equal(
            new Set(
              [...firstPage.questions, ...older.questions].map((q) => q.id),
            ).size,
            37,
          );
          assert.equal(
            firstPage.slotsUsed,
            2,
            "unlimited weekly help remains separate from competition slots",
          );
          await call(mc, "judge", {
            id: q1,
            version: 0,
            grade: "ZERO",
            sincere: true,
            reason: why,
          });
          assert.equal((await question(q1)).data.award.sincere, true);
          await assert.rejects(
            call(mc, "judge", {
              id: q1,
              version: 1,
              grade: "GOOD",
              sincere: true,
              reason: why,
            }),
            /correction/,
          );
          await assert.rejects(
            call(cc, "judge", {
              id: q2,
              version: 0,
              grade: "GOOD",
              sincere: true,
              reason: why,
            }),
            (e) => e.status === 403,
          );
          await assert.rejects(
            call(cc, "correct", {
              id: q1,
              version: 0,
              grade: "STRONG",
              sincere: true,
              reason: why,
            }),
            /changed/,
          );
          await call(cc, "correct", {
            id: q1,
            version: 1,
            grade: "STRONG",
            sincere: true,
            reason: why,
          });
          const q = await question(q1);
          assert.equal(q.data.award.points, 20);
          assert.equal(q.data.judgements.length, 2);
          await call(g0, "reply", {
            id: q1,
            version: 2,
            text: "My private follow-up explaining the remaining uncertainty.",
          });
          await call(mc, "reply", {
            id: q1,
            version: 3,
            text: "Documented private discussion and next coaching action.",
            mode: "ONE_TO_ONE_NOTE",
          });
          assert.equal((await question(q1)).data.replies.length, 2);
          assert.equal((await view(g1)).questions.length, 0);
          assert.equal((await view(g0)).slotsUsed, 2);
          const w = await view(cc);
          const racing = await Promise.allSettled([
            call(
              cc,
              "close",
              { version: w.version, reason: why },
              new Date(+at + 60 * 60000),
            ),
            call(
              g0,
              "submit",
              {
                entryKind: "HELP",
                text: why,
                requestId: "racing-week-closure",
              },
              new Date(+at + 60 * 60000),
            ),
          ]);
          assert.equal(
            racing.filter((r) => r.status === "fulfilled").length,
            1,
            "closure and an earlier-version submission cannot both commit",
          );
          const afterRace = await view(cc);
          if (afterRace.state === "OPEN")
            await call(cc, "close", {
              version: afterRace.version,
              reason: why,
            });
          await assert.rejects(
            call(g0, "submit", {
              entryKind: "HELP",
              text: why,
              requestId: "closed-new-request",
            }),
            /not open/,
          );
          await call(mc, "reply", {
            id: q1,
            version: 4,
            text: "Closed-week private follow-up is retained.",
          });
          await models.QuestWeek.updateOne(
            { cohortId, week: 1 },
            { $set: { state: "FINALIZED" } },
          );
          await assert.rejects(
            call(cc, "correct", {
              id: q1,
              version: 5,
              grade: "GOOD",
              sincere: true,
              reason: why,
            }),
            /Finalized/,
          );
          await models.QuestWeek.updateOne(
            { cohortId, week: 1 },
            { $set: { state: "CLOSED" } },
          );
        },
      );
      await t.test(
        "baseline verification revocation and staffing revocation close access",
        async () => {
          await models.DayOneRecord.updateOne(
            { userId: "g0" },
            { $set: { "data.verification.status": "INACCESSIBLE" } },
          );
          assert.deepEqual((await view(g0)).questions, []);
          await assert.rejects(
            call(g0, "reply", { id: q1, version: 5, text: why }),
            (e) => e.status === 403,
          );
          await models.DayOneRecord.updateOne(
            { userId: "g0" },
            { $set: { "data.verification.status": "VERIFIED" } },
          );
          await models.User.updateOne(
            { _id: "cc" },
            { $set: { active: false } },
          );
          assert.equal((await view(g0)).state, "BASELINE_PENDING");
          await models.User.updateOne(
            { _id: "cc" },
            { $set: { active: true } },
          );
        },
      );
      await t.test(
        "Week 2 uses saved formal/sprint roster; earlier temporary history remains unchanged",
        async () => {
          const history = await models.QuestWeek.findOne({
            cohortId,
            week: 1,
          }).lean();
          await models.WeekOneProgram.updateOne(
            { _id: cohortId },
            {
              $set: {
                "data.recovery.published": {
                  version: 1,
                  teams: [
                    {
                      id: "formal",
                      name: "Formal",
                      members: players.map((p) => p._id),
                    },
                  ],
                },
              },
            },
          );
          await models.PilotSprint.create({
            _id: "sprint-1",
            cohortId,
            state: "PREVIEW",
            version: 1,
            data: {
              number: 1,
              calendar: {
                timeZone: "Asia/Kolkata",
                weekdays: [1, 2, 3, 4, 5],
                holidays: [],
              },
              kickoffStart: "2026-11-09T04:30:00Z",
              dueAt: "2026-11-13T11:30:00Z",
              teams: [
                {
                  teamId: "formal",
                  members: players.map((p) => p._id),
                  commanderId: "mc",
                },
              ],
            },
          });
          await call(cc, "prepare", { week: 2, sprintId: "sprint-1" });
          const next = await questSnapshot(cc, { week: 2 }, at);
          await call(cc, "open", {
            week: 2,
            version: next.version,
            reason: why,
          });
          await assert.rejects(
            call(g0, "submit", {
              week: 2,
              entryKind: "HELP",
              text: why,
              requestId: "preview-too-early",
            }),
            /working date/,
          );
          await call(
            g0,
            "submit",
            {
              week: 2,
              entryKind: "COMPETITION",
              text: why,
              requestId: "formal-week-two",
            },
            new Date("2026-11-09T06:00:00Z"),
          );
          await models.Team.create({
            _id: "formal",
            cohortId,
            name: "Formal",
            code: "F",
            commanderId: "mc",
          });
          assert.equal(
            (await questSnapshot(mc, { week: 2 }, at)).questions.length,
            1,
          );
          await models.Team.updateOne(
            { _id: "formal" },
            { $set: { commanderId: "other-mc" } },
          );
          await assert.rejects(
            questSnapshot(mc, { week: 2 }, at),
            (e) => e.status === 403,
          );
          const staffing = await questSnapshot(cc, { week: 2 }, at);
          await call(cc, "assign-mc", {
            week: 2,
            version: staffing.version,
            groupId: "formal",
            commanderId: "other-mc",
            reason: why,
          });
          assert.equal(
            (await questSnapshot(other, { week: 2 }, at)).questions.length,
            1,
          );
          await models.Team.deleteMany({ _id: "formal" });
          assert.deepEqual(
            await models.QuestWeek.findOne({ cohortId, week: 1 }).lean(),
            history,
          );
          await models.WeekOneProgram.updateOne(
            { _id: cohortId },
            { $unset: { "data.recovery": 1 } },
          );
          await models.PilotSprint.deleteMany({});
        },
      );
      await t.test(
        "unrelated persisted policies, assignments, results and deadlines remain unchanged",
        async () => {
          assert.equal(await snapshot(), before);
          const untouched = await models.DayOneRecord.findOne({
            userId: "g2",
          }).lean();
          assert.equal(untouched.version, 1);
          assert.equal(untouched.data.questSeal, undefined);
          const audits = await models.WeekOneEvent.find({
            kind: /^QUEST_/,
          }).lean();
          assert.ok(audits.length > 10);
          assert.ok(
            !JSON.stringify(audits).includes(
              "A sincere original competition question",
            ),
            "general audit metadata never carries question text",
          );
        },
      );
    } finally {
      await mongoose.connection.dropDatabase();
      await mongoose.disconnect();
    }
  },
);

test(
  "Quest duplicate IDs remain isolated in parallel tenant contexts",
  { skip: !process.env.TEST_MONGODB_URI, timeout: 60000 },
  async () => {
    const connections = await Promise.all(
      [0, 1].map((i) =>
        mongoose
          .createConnection(process.env.TEST_MONGODB_URI, {
            dbName: `quest_tenant_${i}_${Date.now()}`,
          })
          .asPromise(),
      ),
    );
    const contexts = connections.map((connection, i) => ({
      college: { _id: `college-${i}` },
      connection,
      models: createModels(connection),
    }));
    try {
      await Promise.all(
        contexts.map(async (ctx, i) =>
          runWithCollege(ctx, async () => {
            await models.User.create({
              _id: "same",
              cohortId: "same",
              role: "GAMER",
              name: "Same",
              email: "same@quest.invalid",
              rewardVersion: 2,
            });
            await models.QuestWeek.create({
              _id: "same-week",
              cohortId: "same",
              week: 1,
              state: "OPEN",
              version: 0,
              data: {
                policy: "scheduled-quest-v1",
                groups: [{ id: "same", members: ["same"], commanderId: "mc" }],
                calendar: {
                  timeZone: "Asia/Kolkata",
                  weekdays: [1, 2, 3, 4, 5],
                },
                from: "2026-11-02",
                to: "2026-11-08",
              },
            });
            await models.User.create({
              _id: "cc",
              cohortId: "same",
              role: "CENTRE_COMMAND",
              name: "CC",
              email: "cc@quest.invalid",
              rewardVersion: 2,
            });
            await models.DayOneRecord.create({
              _id: "same-baseline",
              cohortId: "same",
              userId: "same",
              data: {
                submissions: [{ id: "revision" }],
                questSeal: { revision: "revision" },
                verification: {
                  revision: "revision",
                  status: "VERIFIED",
                  actorId: "cc",
                },
              },
            });
            const user = await models.User.findById("same").lean();
            await questAction(
              user,
              "submit",
              {
                week: 1,
                entryKind: "HELP",
                text: `Private tenant ${i} question and context.`,
                requestId: "same-request",
              },
              new Date("2026-11-02T06:00:00Z"),
            );
            const view = await questSnapshot(user, { week: 1 });
            assert.equal(view.questions.length, 1);
            assert.equal(
              view.questions[0].text,
              `Private tenant ${i} question and context.`,
            );
          }),
        ),
      );
    } finally {
      await Promise.all(
        connections.map(async (c) => {
          await c.dropDatabase();
          await c.close();
        }),
      );
    }
  },
);
