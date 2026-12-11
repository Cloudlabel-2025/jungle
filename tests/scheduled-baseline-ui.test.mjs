import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { build } from "esbuild";
import { readFile } from "node:fs/promises";
import { fixtureConfig } from "./day-one-fixture.mjs";
import { validateSetup, projectRecord } from "../lib/day-one-rules.js";
import { SCHEDULED_BASELINE_POLICY } from "../lib/day-one-policy.js";

async function component(path, name = "default") {
  const bundle = await build({ entryPoints: [path], bundle: true, packages: "external", platform: "node", format: "cjs", write: false,
    alias: { "@": resolve(".") }, loader: { ".js": "jsx" }, jsx: "automatic" });
  const module = { exports: {} };
  new Function("require", "module", "exports", bundle.outputFiles[0].text)(createRequire(import.meta.url), module, module.exports);
  return module.exports[name];
}
test("scheduled setup presents four visible questions and 90 minutes without offering the bank selector", async () => {
  const Setup = await component("components/DayOneSetup.js");
  const html = renderToStaticMarkup(React.createElement(Setup, { data: {
    user: { role: "CENTRE_COMMAND" }, weekOne: { progressionMode: "SCHEDULED" },
    dayOne: { draft: fixtureConfig(), setupPolicy: SCHEDULED_BASELINE_POLICY, state: "DRAFT", roster: [] },
  }, act: async () => true }));
  assert.match(html, /90 minutes from Start/);
  assert.match(html, /Four configured baseline questions/);
  assert.doesNotMatch(html, /name="selectionMode"|Seven genre cards|<details|<summary/);
  assert.equal((html.match(/name="question:/g) || []).length, 4);
});
test("new baseline uses neutral task help and a 90-minute timer without flight star coaching", async () => {
  const Discovery = await component("components/DayOneFeatures.js", "DiscoveryMission");
  const config = validateSetup(fixtureConfig(), { scheduled: true });
  const record = projectRecord({ _id: "record", userId: "g0", data: {
    config, genreId: "genre-1", acknowledgedAt: config.officialStart, clockAt: config.officialStart, submissions: [], ledger: [],
  } }, "GAMER");
  const render = (r, now) => renderToStaticMarkup(React.createElement(Discovery, { data: {
    user: { _id: "g0", role: "GAMER" }, dayOne: { config: r.config, records: [r], state: "OPEN" },
  }, act: async () => true, game: true, now }));
  const html = render(record, config.officialStart);
  assert.match(html, /90-minute baseline/);
  assert.doesNotMatch(html, /LevelOneStarGuide|star coaching|Problem framing/);
  const expired = render({ ...record, startedAt: config.officialStart, deadline: config.officialStart }, "2026-11-02T05:00:00Z");
  assert.match(expired, /baseline timer has ended/);
  assert.match(expired, /answers and coaching wait until the baseline is sealed/);
  assert.doesNotMatch(expired, /late work can still earn First Discovery/);
});
test("MC review renders safely without private criteria or automatic flight scoring controls", async () => {
  // Expose the existing internal review component only in this test bundle.
  const source = await readFile("components/DayOneFeatures.js", "utf8");
  const bundle = await build({ stdin: { contents: source + "\nexport { DayOneReview };", resolveDir: resolve("components"), loader: "jsx" },
    bundle: true, packages: "external", platform: "node", format: "cjs", write: false,
    alias: { "@": resolve(".") }, loader: { ".js": "jsx" }, jsx: "automatic" });
  const module = { exports: {} };
  new Function("require", "module", "exports", bundle.outputFiles[0].text)(createRequire(import.meta.url), module, module.exports);
  const config = validateSetup(fixtureConfig(), { scheduled: true });
  const record = projectRecord({ _id: "record", userId: "g0", data: { config,
    genreId: "genre-1", startedAt: config.officialStart, ledger: [],
    submissions: [{ id: "submission", url: "https://example.invalid/shared", at: config.officialStart }],
  } }, "MISSION_COMMANDER");
  const html = renderToStaticMarkup(React.createElement(module.exports.DayOneReview, {
    person: { _id: "g0", name: "Player" }, record, data: { user: { role: "MISSION_COMMANDER" }, dayOne: { records: [record] } }, act: async () => true,
  }));
  assert.match(html, /COHORT|OPERATIONAL MARKERS/);
  assert.doesNotMatch(html, /Problem framing|max 6 marks|score automatically|Extend the Day 1 research window/);
});
