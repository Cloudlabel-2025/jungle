import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { build } from "esbuild";
const bundled = await build({
  entryPoints: ["components/QuestionQuestResults.js"],
  bundle: true,
  packages: "external",
  platform: "node",
  format: "cjs",
  write: false,
  alias: { "@": resolve(".") },
  loader: { ".js": "jsx" },
  jsx: "automatic",
});
const module = { exports: {} };
new Function("require", "module", "exports", bundled.outputFiles[0].text)(
  createRequire(import.meta.url),
  module,
  module.exports,
);
const people = [{ id: "player", name: "Player", points: 20, genuine: true }];
const teams = [
  {
    id: "three",
    name: "Crew of three",
    size: 3,
    genuine: 3,
    points: 150,
    maximum: 180,
    category: "SMALL_CREW",
    eligible: true,
  },
  {
    id: "four",
    name: "Crew of four",
    size: 4,
    genuine: 4,
    points: 200,
    maximum: 240,
    category: "SMALL_CREW",
    eligible: true,
  },
];
const standings = {
  individuals: people,
  formalTeams: [],
  leaders: { individuals: ["player"], standard: [] },
};
const weekly = {
  teams,
  individuals: people,
  winners: { standard: [], smallCrew: ["three", "four"] },
  pending: 0,
};
const render = (role, state) =>
  renderToStaticMarkup(
    React.createElement(module.exports.default, {
      user: { role },
      busy: false,
      command: async () => {},
      data: {
        week: 1,
        state,
        questions: [
          {
            id: "private",
            entryKind: "COMPETITION",
            gamerId: "player",
            slot: 1,
            text: "PRIVATE_QUEUE_TEXT",
          },
        ],
        results: {
          status: state,
          wall: [
            {
              dayKey: "2026-11-02",
              author: { name: "Player" },
              group: { name: "Temporary group" },
              points: 20,
              text: "<script>selected public question</script>",
            },
          ],
          weekly,
          finalizations: [
            { revision: 1, at: "2026-11-02T06:00:00Z", result: weekly },
          ],
          cumulative: {
            live: standings,
            confirmed: standings,
            complete: false,
            underReview: state === "UNDER_REVIEW" ? [1] : [],
            history: [{ revision: 1, standings }],
          },
          membership: {
            changed: true,
            pinned: [{ id: "three", members: ["old-member"] }],
            current: [{ id: "three", members: ["new-member"] }],
          },
          review: { by: "cc" },
        },
      },
    }),
  );
test("public results show joint Small-Crew recognition, history and safe selected text without private queue data", () => {
  const html = render("GAMER", "UNDER_REVIEW");
  assert.match(html, /Results under review/);
  assert.match(html, /Crew of three, Crew of four/);
  assert.match(html, /Championship revision 1/);
  assert.match(html, /Week 1 temporary-group points never transfer/);
  assert.match(html, /&lt;script&gt;selected public question&lt;\/script&gt;/);
  assert.doesNotMatch(
    html,
    /<script>|PRIVATE_QUEUE_TEXT|Reopen named|Publish finalized|old-member|<select|<details|<summary/,
  );
});
test("CC can inspect roster differences, review closure and reopen only named existing entries", () => {
  const review = render("CENTRE_COMMAND", "CLOSED");
  assert.match(review, /old-member/);
  assert.match(review, /new-member/);
  assert.match(review, /Review awards and roster/);
  assert.match(review, /Publish finalized results/);
  const finalized = render("CENTRE_COMMAND", "FINALIZED");
  assert.match(finalized, /Reopen named results for correction/);
  assert.match(
    finalized,
    /does not reopen submissions, reset slots or change deadlines/,
  );
  assert.doesNotMatch(finalized, /<select|<details|<summary/);
});
