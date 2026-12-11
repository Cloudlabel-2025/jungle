import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { build } from "esbuild";
const bundle = await build({
  entryPoints: ["components/ScheduledDeliveryPanel.js"],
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
new Function("require", "module", "exports", bundle.outputFiles[0].text)(
  createRequire(import.meta.url),
  module,
  module.exports,
);
const Action = ({ label }) => React.createElement("button", null, label),
  team = { teamId: "one", members: ["a"], kickoff: {} },
  data = {
    delivery: [
      {
        teamId: "one",
        sourceVersion: 2,
        repository: { url: "https://github.com/qa/team" },
        requirements: [],
        assessments: [],
      },
    ],
    sprint: { state: "ACTIVE" },
  };
test("new delivery entry points use explicit visible controls and explain separate claims, review and optional work", () => {
  const html = renderToStaticMarkup(
    React.createElement(module.exports.default, {
      data,
      team,
      user: { role: "GAMER" },
      Action,
    }),
  );
  assert.match(html, /immutable Git commit/);
  assert.match(html, /Optional extensions/);
  assert.doesNotMatch(html, /<details|<summary|D05/);
  const capture = renderToStaticMarkup(
    React.createElement(module.exports.ScheduledSourceCapture, {
      data,
      team,
      task: {
        _id: "task",
        userId: "a",
        state: "Working",
        version: 2,
        data: {},
      },
      user: { _id: "a", role: "GAMER" },
      Action,
    }),
  );
  assert.match(capture, /Capture saved source and Git evidence/);
  assert.match(capture, /not an automatic grade/);
  assert.match(capture, /gamer\/ide/);
  const preview = renderToStaticMarkup(
    React.createElement(module.exports.ScheduledSourceCapture, {
      data,
      team,
      task: { _id: "task", userId: "a", state: "Ready", version: 1, data: {} },
      user: { _id: "a", role: "GAMER" },
      Action,
    }),
  );
  assert.doesNotMatch(preview, /Capture saved source and Git evidence/);
});
test("older saved contracts receive no delivery forms and captured source stays on-demand", () => {
  assert.equal(
    renderToStaticMarkup(
      React.createElement(module.exports.default, {
        data: { delivery: [] },
        team,
        user: { role: "GAMER" },
        Action,
      }),
    ),
    "",
  );
  const viewer = renderToStaticMarkup(
    React.createElement(module.exports.FrozenSourceViewer, {
      checkpoint: { id: "id", commit: "a".repeat(40), sourceVersion: 2 },
    }),
  );
  assert.match(viewer, /Inspect frozen source/);
  assert.doesNotMatch(viewer, /<pre/);
});
