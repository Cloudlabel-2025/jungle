import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { build } from "esbuild";

const built = await build({ entryPoints: ["components/ProgrammeProgressionHolds.js"], bundle: true,
  packages: "external", platform: "node", format: "cjs", write: false,
  alias: { "@": resolve(".") }, loader: { ".js": "jsx" }, jsx: "automatic" });
const module = { exports: {} };
new Function("require", "module", "exports", built.outputFiles[0].text)(createRequire(import.meta.url), module, module.exports);
const hold = { id: "hold-1", userId: "g0", status: "HELD", reason: "Review supporting evidence with the player.",
  nextAction: "Arrange a support review with MC.", at: "2026-12-11T06:00:00Z" };
const render = (role, authority = "scheduled-mc-cc-v1", holds = [hold]) => renderToStaticMarkup(React.createElement(module.exports.default, {
  data: { user: { role }, weekOneProgram: { authority, progressionHolds: holds,
    results: [{ userId: "g0", name: "Player One" }, { userId: "g1", name: "Player Two" }] } }, act: async () => true,
}));
test("MC records a reason and next step while CC sees only the resolution action", () => {
  const mc = render("MISSION_COMMANDER"), cc = render("CENTRE_COMMAND");
  assert.match(mc, /Record progression hold/);
  assert.match(mc, /Next review or support step/);
  assert.doesNotMatch(mc, /Resolve progression hold/);
  assert.match(cc, /Resolve progression hold/);
  assert.doesNotMatch(cc, /Record progression hold/);
});
test("player sees the hold and support step without staff controls; completion exposes no new controls", () => {
  const player = render("GAMER");
  assert.match(player, /Arrange a support review with MC/);
  assert.doesNotMatch(player, /<form|Record progression hold|Resolve progression hold/);
  assert.equal(render("GAMER", "scheduled-mc-cc-v1", []), "");
  assert.equal(render("MISSION_COMMANDER", null), "");
});
test("the scheduled player results page renders its private hold without a staff action callback", async () => {
  const page = await build({ stdin: { contents: "export { MyResults as default } from './components/WeekOneLearner.js';", resolveDir: resolve(".") },
    bundle: true, packages: "external", platform: "node", format: "cjs", write: false,
    alias: { "@": resolve(".") }, loader: { ".js": "jsx" }, jsx: "automatic" });
  const loaded = { exports: {} };
  new Function("require", "module", "exports", page.outputFiles[0].text)(createRequire(import.meta.url), loaded, loaded.exports);
  const html = renderToStaticMarkup(React.createElement(loaded.exports.default, { data: {
    user: { role: "GAMER" }, weekOneProgram: { authority: "scheduled-mc-cc-v1", results: [], progressionHolds: [hold] },
  } }));
  assert.match(html, /Arrange a support review with MC/);
  assert.match(html, /Your private results appear after MC signoff and CC approval/);
});
