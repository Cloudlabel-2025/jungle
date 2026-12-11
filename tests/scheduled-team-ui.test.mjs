import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { build } from "esbuild";
import { SCHEDULED_TEAM_POLICY } from "../lib/scheduled-team-rules.js";

const bundle = await build({ entryPoints: ["components/ScheduledTeamControls.js"], bundle: true, packages: "external",
  platform: "node", format: "cjs", write: false, alias: { "@": resolve(".") }, loader: { ".js": "jsx" }, jsx: "automatic" });
const module = { exports: {} };
new Function("require", "module", "exports", bundle.outputFiles[0].text)(createRequire(import.meta.url), module, module.exports);
const team = { teamId: "team", teamPolicy: SCHEDULED_TEAM_POLICY, members: ["a", "b", "c"], commanderId: "mc" };
const Action = ({ label }) => React.createElement("button", null, label);
const render = (role, active = false, draft = false) => renderToStaticMarkup(React.createElement(module.exports.default, {
  user: { role }, draft, team: { ...team, ...(active ? { kickoff: {}, leaderId: "a", replacementRequests: [{ id: "request", to: "b", reason: "Recorded recommendation", status: "PENDING" }] } : {}) },
  sprint: { data: { teams: [team], calendar: { timeZone: "Asia/Kolkata" } } }, Action,
  names: { a: "One", b: "Two", c: "Three" }, support: [{ teamId: "team", active, allowance: 2, used: 1, remaining: 1, day: "2026-11-16" }],
}));
test("scheduled preview is read-only and draft approvals remain CC-only visible controls", () => {
  assert.match(render("GAMER"), /Read-only preview/);
  assert.doesNotMatch(render("MISSION_COMMANDER"), /<button/);
  assert.match(render("CENTRE_COMMAND", false, true), /Approve team support plan/);
  assert.match(render("CENTRE_COMMAND", false, true), /Approve schedule exception/);
  assert.equal(render("MISSION_COMMANDER", false, true), "");
  assert.doesNotMatch(render("CENTRE_COMMAND", false, true), /<details|<summary/);
});
test("players see their team allowance; MC recommends replacements and CC decides", () => {
  assert.match(render("GAMER", true), /1\/2 shared support credits used/);
  assert.doesNotMatch(render("GAMER", true), /<button/);
  assert.match(render("MISSION_COMMANDER", true), /Recommend TL replacement/);
  assert.doesNotMatch(render("MISSION_COMMANDER", true), /Decide TL replacement/);
  assert.match(render("CENTRE_COMMAND", true), /Decide TL replacement/);
  assert.match(render("MISSION_COMMANDER", true), /Record one delivered support credit/);
});
