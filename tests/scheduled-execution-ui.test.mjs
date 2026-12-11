import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { build } from "esbuild";
const bundle = await build({
  entryPoints: ["components/ScheduledExecutionStatus.js"],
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
const Action = ({ label }) => React.createElement("button", null, label);
const data = {
  execution: [
    {
      teamId: "one",
      manifest: { version: "1.1", taskCount: 20 },
      requiredGates: 7,
      keyCurrent: false,
      gates: Array.from({ length: 7 }, (_, i) => ({
        code: `AC-${i + 1}`,
        label: `Client criterion ${i + 1}`,
        decision: i === 0 ? "PASS" : "NOT_RECORDED",
        current: false,
        previousDecisions: 1,
      })),
    },
  ],
  sprint: { state: "ACTIVE", data: { calendar: { timeZone: "Asia/Kolkata" } } },
  tasks: [],
  clients: [],
  reviews: [],
};
const render = (role, kickoff = {}, legacy = false) =>
  renderToStaticMarkup(
    React.createElement(module.exports.default, {
      data: legacy ? { ...data, execution: [] } : data,
      team: { teamId: "one", kickoff },
      user: { role },
      Action,
    }),
  );
test("gate status distinguishes stale PASS, seven criteria and private CC mutation authority", () => {
  const cc = render("CENTRE_COMMAND");
  assert.match(cc, /20 core cards/);
  assert.match(cc, /7 independent CC gates/);
  assert.match(cc, /PASS recorded · Review required/);
  assert.match(cc, /Client criterion 7/);
  assert.equal((cc.match(/Record AC-\d finding/g) || []).length, 7);
  assert.doesNotMatch(cc, /<details|<summary|<select/);
  assert.doesNotMatch(render("GAMER"), /Record AC-/);
  assert.doesNotMatch(render("MISSION_COMMANDER"), /Record AC-/);
});
test("preview has no gate mutation actions and saved legacy contracts receive no new controls", () => {
  assert.doesNotMatch(render("CENTRE_COMMAND", null), /Record AC-/);
  assert.equal(render("CENTRE_COMMAND", {}, true), "");
});
