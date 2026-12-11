import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { build } from "esbuild";
const result = await build({
  entryPoints: ["components/QuestionQuest.js"],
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
new Function("require", "module", "exports", result.outputFiles[0].text)(
  createRequire(import.meta.url),
  module,
  module.exports,
);
const render = (role, data) =>
  renderToStaticMarkup(
    React.createElement(module.exports.QuestPanel, {
      user: { role },
      data: {
        week: 1,
        weeks: [{ week: 1, state: "OPEN" }],
        canPrepare: role === "CENTRE_COMMAND",
        state: "OPEN",
        questions: [],
        ...data,
      },
      command: async () => true,
      load: async () => {},
      setWeek: () => {},
      setError: () => {},
    }),
  );
const question = {
  id: "question",
  week: 1,
  gamerId: "player",
  groupId: "temp-a",
  entryKind: "COMPETITION",
  slot: 1,
  version: 0,
  text: "<script>private input</script>",
  replies: [],
  judgements: [],
};

test("pending baseline presents seal and CC verification without rendering queued coaching content", () => {
  const html = render("GAMER", {
    state: "BASELINE_PENDING",
    baseline: { submitted: true, sealed: false, version: 1 },
    questions: [question],
  });
  assert.match(html, /Seal submitted baseline/);
  assert.match(html, /No minimum mark/);
  assert.doesNotMatch(
    html,
    /private input|Submit privately|Record judgement|Private follow-up/,
  );
});
test("player has private help, two competition slots, safe text and no staff controls", () => {
  const html = render("GAMER", {
    canSubmit: true,
    slotsUsed: 2,
    questions: [question],
  });
  assert.match(html, /2\/2 competition slots/);
  assert.match(html, /no weekly quota/);
  assert.match(html, /&lt;script&gt;private input&lt;\/script&gt;/);
  assert.doesNotMatch(
    html,
    /<script>|Record judgement|audited correction|Release Quest|<select|<details|<summary/,
  );
});
test("MC judges new competition questions and CC corrects existing awards", () => {
  const mc = render("MISSION_COMMANDER", { questions: [question] });
  assert.match(mc, /Record judgement/);
  assert.doesNotMatch(mc, /Record audited correction|Prepare weekly Quest/);
  assert.match(mc, /Document private 1:1/);
  const cc = render("CENTRE_COMMAND", {
    questions: [
      {
        ...question,
        award: {
          grade: "ZERO",
          points: 0,
          sincere: true,
          reason: "Sincere uncertainty",
        },
      },
    ],
  });
  assert.match(cc, /Record audited correction/);
  assert.doesNotMatch(cc, /Record judgement/);
});
test("CC preparation and release use explicit controls and leave unrelated cohorts hidden", () => {
  const setup = render("CENTRE_COMMAND", {
    state: "UNCONFIGURED",
    preparationGroups: [{ id: "group", name: "Saved group" }],
    commanders: [{ _id: "mc", name: "Assigned MC" }],
  });
  assert.match(setup, /Saved group/);
  assert.match(setup, /Prepare weekly Quest/);
  const ready = render("CENTRE_COMMAND", { state: "PREPARED" });
  assert.match(ready, /Release Quest/);
  assert.match(ready, /Refresh prepared source/);
  assert.doesNotMatch(setup + ready, /<select|<details|<summary/);
  assert.equal(
    render("CENTRE_COMMAND", { state: "UNCONFIGURED", canPrepare: false }),
    "",
  );
  assert.equal(render("GAMER", { state: "UNCONFIGURED" }), "");
});
