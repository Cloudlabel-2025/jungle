import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { connect, models } from "../lib/db.js";
import { questAction, questSnapshot } from "../lib/question-quest.js";
import { questNotices } from "../lib/question-quest-results.js";
import {
  weeklyQuestStandings,
  cumulativeQuestStandings,
  questFraction,
} from "../lib/question-quest-standings.js";
import { buildNotifications } from "../lib/notifications.js";
import { blankProgram } from "../lib/week-one-program-rules.js";
import { fixtureConfig } from "./day-one-fixture.mjs";
import { SCHEDULED_BASELINE_POLICY } from "../lib/day-one-policy.js";

test("exact Small-Crew ties, sincere-zero participation and Week 1 history stay separate", () => {
  assert.equal(
    questFraction({ points: 150, maximum: 180 }, { points: 200, maximum: 240 }),
    0,
  );
  assert.equal(
    questFraction({ points: 149, maximum: 180 }, { points: 200, maximum: 240 }),
    -1,
  );
  const groups = [{ id: "small", name: "Small", members: ["a", "b", "c"] }];
  const entries = groups[0].members.map((id, i) => ({
    _id: id,
    gamerId: id,
    groupId: "small",
    data: {
      award: { grade: "ZERO", points: 0, sincere: i !== 2 },
      judgements: [{}],
    },
  }));
  let result = weeklyQuestStandings(1, groups, entries);
  assert.equal(result.teams[0].genuine, 2);
  assert.deepEqual(result.winners.smallCrew, []);
  entries[2].data.award.sincere = true;
  result = weeklyQuestStandings(1, groups, entries);
  assert.deepEqual(result.winners.smallCrew, ["small"]);
  assert.equal(result.teams[0].maximum, 180);
  const cumulative = cumulativeQuestStandings([
    result,
    {
      ...result,
      week: 2,
      teams: [{ ...result.teams[0], id: "formal", points: 40 }],
    },
  ]);
  assert.equal(cumulative.formalTeams.length, 1);
  assert.equal(cumulative.formalTeams[0].id, "formal");
  assert.equal(cumulative.formalTeams[0].points, 40);
});

test(
  "wall, reviewed finalization and reasoned replacements preserve privacy and previous results",
  { skip: !process.env.TEST_MONGODB_URI, timeout: 120000 },
  async (t) => {
    const uri = new URL(process.env.TEST_MONGODB_URI);
    uri.pathname = `/quest_results_${Date.now()}`;
    process.env.MONGODB_URI = uri.toString();
    await connect();
    for (const name of [
      "User",
      "WeekOneProgram",
      "WeekOneRelease",
      "DayOneRecord",
      "WeekOneEvent",
      "QuestWeek",
      "QuestQuestion",
      "QuestWall",
    ])
      await models[name].init();
    const cohortId = "results",
      now = new Date("2026-11-02T06:00:00Z"),
      why = "Synthetic CC review with retained source and decision history.";
    const actor = (id, role = "GAMER") => ({
      _id: id,
      name: id,
      email: `${id}@results.invalid`,
      role,
      cohortId,
      rewardVersion: 2,
    });
    const cc = actor("cc", "CENTRE_COMMAND"),
      mc = actor("mc", "MISSION_COMMANDER"),
      unassigned = actor("unassigned", "MISSION_COMMANDER");
    const groups = [5, 5, 3, 4].map((size, i) => ({
      id: `crew-${i}`,
      name: `Crew ${i}`,
      members: Array.from({ length: size }, (_, j) => `g${i}-${j}`),
    }));
    const players = groups.flatMap((g) => g.members.map((id) => actor(id))),
      viewer = players[4];
    const config = {
      ...fixtureConfig(),
      baselinePolicy: SCHEDULED_BASELINE_POLICY,
      version: 1,
    };
    const record = () => models.QuestWeek.findOne({ cohortId, week: 1 }).lean();
    const q = (id) => models.QuestQuestion.findById(id).lean();
    const call = async (u, action, body = {}) =>
      questAction(
        u,
        action,
        { week: 1, version: (await record())?.version, ...body },
        now,
      );
    const view = (u) => questSnapshot(u, { week: 1, resultsOnly: true }, now);
    const privateView = (u) => questSnapshot(u, { week: 1 }, now);
    let preservation, firstDecision;
    const target = "g0-1-a";
    try {
      await models.User.insertMany([
        cc,
        mc,
        unassigned,
        ...players,
        { ...actor("outsider"), cohortId: "other" },
      ]);
      await models.WeekOneProgram.create({
        _id: cohortId,
        version: 1,
        data: { ...blankProgram(), progressionMode: "SCHEDULED", groups },
      });
      await models.WeekOneRelease.create({
        _id: cohortId,
        revision: 1,
        days: [{ state: "OPEN", day: 1, content: config }],
      });
      for (const player of players)
        await models.DayOneRecord.create({
          _id: `baseline:${player._id}`,
          cohortId,
          userId: player._id,
          version: 1,
          data: {
            config,
            submissions: [
              { id: "submitted", url: "https://example.invalid/baseline" },
            ],
            questSeal: { revision: "submitted" },
            verification: {
              revision: "submitted",
              status: "VERIFIED",
              actorId: "cc",
            },
            deadline: "2026-11-02T07:00:00Z",
            assessment: { total: 0, max: 33 },
          },
        });
      await call(cc, "prepare", {
        groupMCs: Object.fromEntries(groups.map((g) => [g.id, "mc"])),
      });
      await call(cc, "open", { reason: why });
      const rows = [];
      for (const group of groups)
        for (const id of group.members)
          for (const [suffix, slot, grade, points] of [
            ["a", 1, "OUTSTANDING", 30],
            ["b", 2, "STRONG", 20],
          ]) {
            const pending = id === "g0-0" && slot === 2;
            const award = {
              grade,
              points,
              sincere: true,
              by: "mc",
              at: now.toISOString(),
              reason: "PRIVATE_JUDGEMENT_NOTE",
              operation: "judge",
            };
            rows.push({
              _id: `${id}-${suffix}`,
              cohortId,
              week: 1,
              gamerId: id,
              groupId: group.id,
              entryKind: "COMPETITION",
              slot,
              requestId: `${id}-${suffix}`,
              payloadHash: "fixture",
              version: pending ? 0 : 1,
              createdAt: now,
              data: {
                text: `PRIVATE_QUESTION_${id}_${suffix} meaningful learner question.`,
                replies: [{ id: "reply", text: "PRIVATE_REPLY" }],
                judgements: pending ? [] : [award],
                ...(pending ? {} : { award }),
              },
            });
          }
      rows.push({
        _id: "private-help",
        cohortId,
        week: 1,
        gamerId: viewer._id,
        groupId: "crew-0",
        entryKind: "HELP",
        requestId: "private-help",
        payloadHash: "fixture",
        createdAt: now,
        data: { text: "HELP_ONLY_PRIVATE_TEXT", replies: [], judgements: [] },
      });
      await models.QuestQuestion.insertMany(rows);
      preservation = JSON.stringify(
        await Promise.all([
          models.User.find().sort({ _id: 1 }).lean(),
          models.DayOneRecord.find().sort({ _id: 1 }).lean(),
          models.WeekOneProgram.find().lean(),
          models.WeekOneRelease.find().lean(),
        ]),
      );

      await t.test(
        "only the assigned MC selects one current daily wall entry; other question content stays private",
        async () => {
          await assert.rejects(
            call(cc, "select-wall", {
              id: target,
              questionVersion: 1,
              reason: why,
            }),
            (e) => e.status === 403,
          );
          await assert.rejects(
            call(unassigned, "select-wall", {
              id: target,
              questionVersion: 1,
              reason: why,
            }),
            (e) => e.status === 403,
          );
          await assert.rejects(
            call(mc, "select-wall", {
              id: "private-help",
              questionVersion: 0,
              reason: why,
            }),
            /competition/,
          );
          await call(mc, "select-wall", {
            id: "g0-0-a",
            questionVersion: 1,
            reason: why,
          });
          await assert.rejects(
            call(mc, "select-wall", {
              id: target,
              questionVersion: 1,
              reason: why,
            }),
            /daily selection changed/,
          );
          await call(mc, "select-wall", {
            id: target,
            questionVersion: 1,
            wallVersion: 0,
            reason: why,
          });
          const wall = await models.QuestWall.findOne({ cohortId }).lean();
          assert.equal(wall.data.history.length, 1);
          assert.equal(await models.QuestWall.countDocuments({ cohortId }), 1);
          const publicView = await view(viewer),
            json = JSON.stringify(publicView);
          assert.equal(
            publicView.results.wall[0].text,
            `PRIVATE_QUESTION_g0-1_a meaningful learner question.`,
          );
          assert.ok(!json.includes("PRIVATE_QUESTION_g0-0_a"));
          assert.ok(!json.includes("PRIVATE_JUDGEMENT_NOTE"));
          assert.ok(!json.includes("PRIVATE_REPLY"));
          assert.ok(!json.includes("HELP_ONLY_PRIVATE_TEXT"));
          await models.DayOneRecord.updateOne(
            { userId: viewer._id },
            { $set: { "data.verification.status": "INACCESSIBLE" } },
          );
          assert.equal((await view(viewer)).results, undefined);
          await models.DayOneRecord.updateOne(
            { userId: viewer._id },
            { $set: { "data.verification.status": "VERIFIED" } },
          );
          const outside = await models.User.findById("outsider").lean();
          assert.equal((await view(outside)).results, undefined);
        },
      );
      await t.test(
        "closed-week review requires every competition judgement and explicit roster-change acceptance",
        async () => {
          await assert.rejects(
            call(cc, "review-results", { reason: why }),
            /Close submissions/,
          );
          await call(cc, "close", { reason: why });
          await assert.rejects(
            call(cc, "review-results", { reason: why }),
            /Judge all/,
          );
          await call(mc, "judge", {
            id: "g0-0-b",
            version: 0,
            grade: "STRONG",
            sincere: true,
            reason: why,
          });
          await assert.rejects(
            call(mc, "finalize", { reason: why }),
            (e) => e.status === 403,
          );
          await assert.rejects(
            call(cc, "finalize", { reason: why }),
            /review current/,
          );
          await models.WeekOneProgram.updateOne(
            { _id: cohortId },
            { $set: { "data.groups.0.members": groups[0].members.slice(1) } },
          );
          await assert.rejects(
            call(cc, "review-results", { reason: why }),
            /Membership changed/,
          );
          await call(cc, "review-results", {
            reason: why,
            acceptPinnedRoster: true,
          });
          assert.equal((await record()).data.groups[0].members.length, 5);
          await models.WeekOneProgram.updateOne(
            { _id: cohortId },
            { $set: { "data.groups.0.members": groups[0].members } },
          );
          await assert.rejects(
            call(cc, "finalize", { reason: why }),
            /fresh review/,
          );
          await call(cc, "review-results", { reason: why });
        },
      );
      await t.test(
        "finalization, winners and notification metadata commit together; exact ties are joint",
        async () => {
          const events = models.WeekOneEvent,
            create = events.create;
          try {
            events.create = async () => {
              throw new Error(
                "Synthetic failed notification/audit persistence",
              );
            };
            await assert.rejects(
              call(cc, "finalize", { reason: why }),
              /failed notification/,
            );
          } finally {
            events.create = create;
          }
          assert.equal((await record()).state, "CLOSED");
          assert.equal((await record()).data.finalizations, undefined);
          const w = await record(),
            commands = await Promise.allSettled(
              [0, 1].map(() =>
                questAction(
                  cc,
                  "finalize",
                  { week: 1, version: w.version, reason: why },
                  now,
                ),
              ),
            );
          assert.equal(
            commands.filter((r) => r.status === "fulfilled").length,
            1,
          );
          firstDecision = (await record()).data.finalizations[0];
          assert.deepEqual(firstDecision.result.winners.standard, [
            "crew-0",
            "crew-1",
          ]);
          assert.deepEqual(firstDecision.result.winners.smallCrew, [
            "crew-2",
            "crew-3",
          ]);
          assert.equal(
            firstDecision.result.teams.find((g) => g.id === "crew-2").maximum,
            180,
          );
          assert.equal(
            firstDecision.result.teams.find((g) => g.id === "crew-3").maximum,
            240,
          );
          await assert.rejects(
            call(cc, "correct", {
              id: target,
              version: 1,
              grade: "ZERO",
              sincere: true,
              reason: why,
            }),
            /Finalized/,
          );
          const notices = await questNotices(viewer);
          assert.equal(notices.length, 1);
          const notificationData = { user: viewer, questNotices: notices };
          const notice = buildNotifications(notificationData).items[0];
          assert.match(notice.title, /finalized/);
          assert.ok(!JSON.stringify(notice).includes("PRIVATE_"));
          assert.equal(
            buildNotifications(notificationData, [
              { notificationId: notice.id },
            ]).items[0].read,
            true,
          );
          assert.equal(
            (
              await questNotices({
                ...viewer,
                _id: "outsider",
                cohortId: "other",
              })
            ).length,
            0,
          );
        },
      );
      await t.test(
        "reopening names affected entries, preserves the announcement and never restores submission slots",
        async () => {
          await assert.rejects(
            call(mc, "reopen-results", { questionIds: [target], reason: why }),
            (e) => e.status === 403,
          );
          await assert.rejects(
            call(cc, "reopen-results", {
              questionIds: ["private-help"],
              reason: why,
            }),
            /Affected entries/,
          );
          await call(cc, "reopen-results", {
            questionIds: [target],
            reason: why,
          });
          const reopened = await record();
          assert.equal(reopened.state, "UNDER_REVIEW");
          assert.deepEqual(reopened.data.finalizations[0], firstDecision);
          const visible = await view(viewer);
          assert.equal(visible.results.status, "UNDER_REVIEW");
          assert.equal(visible.results.finalizations[0].revision, 1);
          await assert.rejects(
            call(viewer, "submit", {
              entryKind: "COMPETITION",
              text: why,
              requestId: "no-third-slot",
            }),
            /not open/,
          );
          await assert.rejects(
            call(cc, "correct", {
              id: "g0-0-a",
              version: 1,
              grade: "ZERO",
              sincere: true,
              reason: why,
            }),
            /named affected/,
          );
          await call(cc, "correct", {
            id: target,
            version: 1,
            grade: "ZERO",
            sincere: true,
            reason: why,
          });
          const updated = await view(viewer);
          assert.equal(updated.results.wall[0].points, 0);
          assert.deepEqual(updated.results.weekly.winners.standard, ["crew-1"]);
          assert.deepEqual(
            updated.results.finalizations[0].result.winners.standard,
            ["crew-0", "crew-1"],
          );
          assert.equal((await privateView(viewer)).slotsUsed, 2);
          await assert.rejects(
            call(cc, "finalize", { reason: why }),
            /review current/,
          );
          await call(cc, "review-results", { reason: why });
          await call(cc, "finalize", { reason: why });
          const final = await record();
          assert.equal(final.data.finalizations.length, 2);
          assert.deepEqual(final.data.finalizations[0], firstDecision);
          assert.deepEqual(
            final.data.finalizations[1].result.winners.standard,
            ["crew-1"],
          );
          assert.equal((await q(target)).data.judgements.length, 2);
          assert.equal((await questNotices(viewer)).length, 3);
          const publicJson = JSON.stringify((await view(viewer)).results);
          assert.ok(!publicJson.includes("PRIVATE_JUDGEMENT_NOTE"));
          assert.ok(!publicJson.includes("questionIds"));
        },
      );
      await t.test(
        "six-week championships keep formal points from Week 2 and append history after an earlier-week correction",
        async () => {
          const formal = groups.map((g) => ({
            ...g,
            id: `formal-${g.id}`,
            commanderId: "mc",
          }));
          await models.WeekOneProgram.updateOne(
            { _id: cohortId },
            {
              $set: {
                "data.recovery.published": { version: 1, teams: formal },
              },
            },
          );
          for (let week = 2; week <= 6; week++) {
            const entries = formal.flatMap((g) =>
              g.members.map((id) => {
                const points = [0, 0, 20, 20, 30, 30, 40][week],
                  award = {
                    grade: "GOOD",
                    points,
                    sincere: true,
                    by: "mc",
                    at: now.toISOString(),
                    reason: why,
                  };
                return {
                  _id: `w${week}-${id}`,
                  cohortId,
                  week,
                  gamerId: id,
                  groupId: g.id,
                  slot: 1,
                  entryKind: "COMPETITION",
                  requestId: `w${week}-${id}`,
                  payloadHash: "synthetic",
                  version: 1,
                  createdAt: now,
                  data: {
                    text: `Synthetic week ${week} competition question.`,
                    award,
                    judgements: [award],
                    replies: [],
                  },
                };
              }),
            );
            await models.QuestQuestion.insertMany(entries);
            const result = weeklyQuestStandings(week, formal, entries);
            delete result.evidence;
            await models.QuestWeek.create({
              _id: `week-${week}`,
              cohortId,
              week,
              state: week === 6 ? "CLOSED" : "FINALIZED",
              version: 0,
              data: {
                policy: "scheduled-quest-v1",
                groups: formal,
                reference: { kind: "FORMAL_TEAMS" },
                calendar: {
                  timeZone: "Asia/Kolkata",
                  weekdays: [1, 2, 3, 4, 5],
                },
                from: "2026-11-02",
                to: "2026-12-20",
                ...(week === 6
                  ? {}
                  : {
                      finalizations: [
                        {
                          revision: 1,
                          at: now.toISOString(),
                          by: "cc",
                          result,
                        },
                      ],
                    }),
              },
            });
          }
          const w6 = () =>
            models.QuestWeek.findOne({ cohortId, week: 6 }).lean();
          await questAction(
            cc,
            "review-results",
            { week: 6, version: (await w6()).version, reason: why },
            now,
          );
          await questAction(
            cc,
            "finalize",
            { week: 6, version: (await w6()).version, reason: why },
            now,
          );
          const original = JSON.parse(
            JSON.stringify((await w6()).data.championships[0]),
          );
          assert.equal(
            original.standings.formalTeams.find((g) => g.id === "formal-crew-0")
              .points,
            700,
          );
          assert.ok(
            !original.standings.formalTeams.some((g) => g.id === "crew-0"),
          );
          assert.equal((await view(viewer)).results.cumulative.complete, true);
          await call(cc, "reopen-results", {
            questionIds: [target],
            reason: why,
          });
          assert.equal((await view(viewer)).results.cumulative.complete, false);
          assert.deepEqual(
            JSON.parse(JSON.stringify((await w6()).data.championships[0])),
            original,
          );
          await call(cc, "correct", {
            id: target,
            version: 2,
            grade: "STRONG",
            sincere: true,
            reason: why,
          });
          await call(cc, "review-results", { reason: why });
          await call(cc, "finalize", { reason: why });
          const revised = (await w6()).data.championships;
          assert.equal(revised.length, 2);
          assert.deepEqual(JSON.parse(JSON.stringify(revised[0])), original);
          assert.equal(revised[1].weekRevisions[0].revision, 3);
          assert.equal(
            revised[1].standings.individuals.find((p) => p.id === "g0-1")
              .points -
              original.standings.individuals.find((p) => p.id === "g0-1")
                .points,
            20,
          );
          await models.WeekOneProgram.updateOne(
            { _id: cohortId },
            { $unset: { "data.recovery": 1 } },
          );
        },
      );
      await t.test(
        "existing source, rosters, baseline marks, deadlines and account rewards are preserved",
        async () => {
          const after = JSON.stringify(
            await Promise.all([
              models.User.find().sort({ _id: 1 }).lean(),
              models.DayOneRecord.find().sort({ _id: 1 }).lean(),
              models.WeekOneProgram.find().lean(),
              models.WeekOneRelease.find().lean(),
            ]),
          );
          assert.equal(after, preservation);
        },
      );
    } finally {
      await mongoose.connection.dropDatabase();
      await mongoose.disconnect();
    }
  },
);
