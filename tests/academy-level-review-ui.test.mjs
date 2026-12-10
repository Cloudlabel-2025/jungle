import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { build } from "esbuild";
import { createRequire } from "node:module";
import { resolve } from "node:path";

test("level review shows the learner waiting and lets staff inspect explanations without dropdown controls", async () => {
  const output = await build({
    entryPoints: ["components/AcademyLevelReviewPanel.js"],
    bundle: true,
    packages: "external",
    platform: "node",
    format: "cjs",
    write: false,
    alias: { "@": resolve(".") },
    loader: { ".js": "jsx" },
    jsx: "automatic",
  });
  const mod = { exports: {} };
  new Function("require", "module", "exports", output.outputFiles[0].text)(
    createRequire(import.meta.url),
    mod,
    mod.exports,
  );
  const work = {
    _id: "saved-task",
    userId: "player",
    originalUserId: "player",
    level: 1,
    taskNumber: 1,
    state: "ACCEPTED",
    staffApprovalRequired: true,
    evidence: {
      explanation:
        "I traced and repaired the request, then verified the response contract.",
    },
    result: { passed: true },
  };
  const data = {
    members: [{ _id: "player", name: "Premothan" }],
    works: [work],
    enrollmentVersion: 1,
  };
  const panel = (props) =>
    renderToStaticMarkup(
      React.createElement(mod.exports.default, {
        data,
        level: { number: 1 },
        user: { _id: "player" },
        busy: false,
        run() {},
        renderSource: () =>
          React.createElement(
            "button",
            { type: "button" },
            "Inspect saved source snapshot",
          ),
        ...props,
      }),
    );
  assert.match(panel({ staff: false }), /Awaiting CC\/MC approval/);
  const staff = panel({ staff: true });
  const shuffled=[6,1,2,3,4,5].map(taskNumber=>({...work,_id:`abinesh-${taskNumber}`,userId:"abinesh",taskNumber,slot:taskNumber===6?0:1}));
  const ordered=panel({staff:true,initialPlayerId:"abinesh",data:{...data,members:[{_id:"abinesh",name:"Abinesh"}],works:shuffled}});
  assert.deepEqual([...ordered.matchAll(/<strong>Task (\d+)<\/strong>/g)].map(m=>Number(m[1])),[1,2,3,4,5,6]);
  assert.match(ordered.replace(/<!--.*?-->/g,""),/What Abinesh learnt · Task\s+1/);
  assert.deepEqual(shuffled.map(w=>w.taskNumber),[6,1,2,3,4,5],"Review sorting must not mutate snapshot assignments");
  assert.match(staff, /I traced and repaired the request/);
  assert.match(staff, /Inspect saved source snapshot/);
  assert.match(staff, /Overall individual stars/);
  assert.match(staff, /CODE UNDERSTANDING/);
  assert.match(staff, /Mark task reviewed/);
  assert.match(staff, /Feedback for Premothan \(optional\)/);
  assert.match(staff, /Read Premothan&#x27;s understanding/);
  assert.doesNotMatch(staff, /minlength="10"|feedback \(at least/);
  assert.match(staff, /aria-pressed="false">Mark task reviewed/);
  assert.doesNotMatch(staff, /type="checkbox"/);
  assert.match(staff, /1\/1 tasks · Ready for review/);
  assert.match(staff, /academy-review-workspace/);
  assert.doesNotMatch(staff, /disabled="">Approve level/);
  assert.doesNotMatch(staff, /<select|<details|<summary/);
  work.levelReview = {
    decision: "ACCEPT",
    stars: 2,
    reason: "Clear work and understanding.",
  };
  assert.match(panel({ staff: false }), /2\/3 stars · CC\/MC approved/);
  const approved = panel({ staff: true });
  assert.match(approved, /I traced and repaired the request/);
  assert.match(approved, /Inspect saved source snapshot/);
  assert.doesNotMatch(approved, /Approve level &amp; award stars/);
  const paidLegacy = {
    _id: "legacy",
    userId: "player",
    level: 1,
    rewardVersion: "academy-rewards-v1",
    paidAttempts: [0],
    creditedXp: 180,
    creditedTrophies: 36,
  };
  assert.match(
    panel({ staff: true, data: { ...data, rewards: [paidLegacy] } }),
    /Apply reward increase/,
  );
  assert.doesNotMatch(
    panel({
      staff: true,
      data: {
        ...data,
        rewards: [{ ...paidLegacy, rewardVersion: "academy-rewards-v2" }],
      },
    }),
    /Apply reward increase/,
  );
  data.works.push({
    ...work,
    _id: "retry",
    retryAttempt: 1,
    retryOf: work._id,
    levelReview: {
      decision: "ACCEPT",
      stars: 3,
      reason: "Improved understanding.",
    },
  });
  assert.match(
    panel({ staff: false }),
    /Retry 1 · 3\/3 stars · CC\/MC approved/,
  );
  data.members.push({ _id: "another-player", name: "Abinesh" });
  data.works.push({
    ...work,
    _id: "another-task",
    userId: "another-player",
    state: "REVIEW",
    levelReview: undefined,
    brief: { requirements: ["Protect the owner route"] },
    evidence: {
      explanation: "I learnt how middleware blocks requests without an owner.",
    },
  });
  const targeted = panel({ staff: true, initialPlayerId: "another-player" });
  assert.match(targeted, /What Abinesh learnt/);
  assert.match(targeted, /I learnt how middleware/);
  assert.match(targeted, /Protect the owner route/);
  assert.match(targeted, /disabled="">Accept task/);
  assert.doesNotMatch(targeted, /I traced and repaired the request/);
  const historicalData = {
    ...data,
    members: [data.members[0]],
    works: [
      {
        ...work,
        staffApprovalRequired: false,
        evidence: {
          explanation: "   ",
          summary:
            "I understood how the saved code protects and validates the request.",
        },
      },
    ],
  };
  const historical = panel({ staff: true, data: historicalData });
  assert.match(historical, /I understood how the saved code protects/);
  assert.match(historical, /Inspect saved source snapshot/);
  assert.doesNotMatch(
    historical,
    /Approve level &amp; award stars|Mark task reviewed/,
  );
  historicalData.works[0].submittedUnderstanding = {
    explanation: "These are my original words from the submitted task.",
  };
  const submittedNote = panel({ staff: true, data: historicalData });
  assert.match(
    submittedNote,
    /These are my original words from the submitted task/,
  );
  assert.doesNotMatch(
    submittedNote,
    /I understood how the saved code protects/,
  );
  const former = panel({
    staff: true,
    initialPlayerId: "former",
    data: {
      ...data,
      formerContributors: [
        { id: "former", name: "Shakil", level: 1, completed: 1 },
      ],
      works: [
        ...data.works,
        {
          ...work,
          _id: "former-task",
          userId: "former",
          staffApprovalRequired: false,
          evidence: {
            explanation:
              "I learnt to build a safe form before leaving the team.",
          },
        },
      ],
    },
  });
  assert.match(former, /Shakil · Former teammate/);
  assert.match(former, /What Shakil learnt/);
  assert.match(former, /counts toward the team/);
  assert.doesNotMatch(
    former,
    /Approve level &amp; award stars|Request corrections/,
  );
});
