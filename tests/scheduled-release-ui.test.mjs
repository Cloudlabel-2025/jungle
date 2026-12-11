import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { build } from "esbuild";

const built = await build({ entryPoints: ["components/WeekOneRelease.js"], bundle: true,
  packages: "external", platform: "node", format: "cjs", write: false,
  alias: { "@": resolve(".") }, loader: { ".js": "jsx" }, jsx: "automatic" });
const module = { exports: {} };
new Function("require", "module", "exports", built.outputFiles[0].text)(createRequire(import.meta.url), module, module.exports);
const render = (role, mode = "SCHEDULED", state = "PREPARED") => renderToStaticMarkup(React.createElement(module.exports.default, {
  data: { user: { role }, programme: { entryMode: mode }, weekOne: {
    progressionMode: mode, rulesVersion: 1, revision: 1,
    days: [{ day: 1, title: "Discover", state, contentVersion: 1, scheduledEnd: "2026-11-02T12:00:00Z" }],
  } }, act: async () => true, now: "2026-11-03T12:00:00Z",
}));
test("scheduled MC can monitor day status without release or agenda publication controls", () => {
  const html = render("MISSION_COMMANDER");
  assert.match(html, /CC controls release/);
  assert.doesNotMatch(html, /Open Day 1|Close Day 1|<details|<summary/);
  assert.doesNotMatch(render("MISSION_COMMANDER", "SCHEDULED", "OPEN"), /Publish agenda|Close Day 1/);
});
test("scheduled CC has release controls without a completion conversion launch or disclosure sections", () => {
  const html = render("CENTRE_COMMAND");
  assert.match(html, /Open Day 1/);
  assert.doesNotMatch(html, /Open first part|<details|<summary/);
  const open = render("CENTRE_COMMAND", "SCHEDULED", "OPEN");
  assert.match(open, /Close Day 1/);
  assert.match(open, /Publish agenda to Announcements/);
});
test("completion MC keeps the existing automatic-progression presentation", () => {
  const html = render("MISSION_COMMANDER", "COMPLETION");
  assert.match(html, /Automatic level progression/);
  assert.doesNotMatch(html, /CC controls release|Open Day 1/);
});
