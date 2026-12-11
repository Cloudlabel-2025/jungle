import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { build } from "esbuild";
const bundle = await build({
  entryPoints: ["components/ScheduledDailyWork.js"],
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
const Action = ({ label, action, values }) =>
  React.createElement(
    "button",
    { "data-action": action, "data-values": JSON.stringify(values) },
    label,
  );
function render(
  role = "GAMER",
  {
    preview = false,
    state = "OPEN",
    leader = "a",
    rescue = false,
    mode = "daily",
  } = {},
) {
  const data = {
    scheduledDaily: {
      teamIds: ["one"],
      day: "2026-11-17",
      now: "2026-11-17T07:00:00Z",
      timeZone: "Asia/Kolkata",
      working: true,
      help: [],
      rescue,
    },
    player: { hp: 5, energy: 3 },
    names: { a: "Player A", mc: "Assigned Guide" },
    sprint: {
      state: "ACTIVE",
      data: {
        kickoffEnd: "2026-11-16T06:30:00Z",
        dueAt: "2026-11-20T11:30:00Z",
      },
    },
    daily: [],
    meetings: [],
    policies: [],
    sparks: [{ teamId: "one", text: "Who owns TASK?", choices: ["a"] }],
    recoveries: [
      {
        _id: "case",
        teamId: "one",
        userId: "a",
        state,
        data: { attempts: [] },
      },
    ],
  };
  return renderToStaticMarkup(
    React.createElement(module.exports.default, {
      data,
      team: {
        teamId: "one",
        members: ["a", "b"],
        commanderId: "mc",
        leaderId: leader,
        kickoff: preview ? null : {},
      },
      user: { _id: role === "GAMER" ? "a" : "staff", role, teamId: "one" },
      mode,
      Action,
    }),
  );
}
test("visible daily controls distinguish attendance, reports and help without disclosure sections", () => {
  const html = ["daily", "reports", "help", "rewards", "recovery"]
    .map((mode) => render("GAMER", { mode }))
    .join("");
  assert.doesNotMatch(html, /<details|<summary|<select/);
  for (const label of [
    "SOD plan",
    "EOD report",
    "Learning journal",
    "Attendance note",
    "Agenda acknowledgement",
    "Rule acknowledgement",
    "Save TL team EOD",
    "Ask MC for essential help",
    "Submit individual recovery attempt",
    "not resolution",
    "does not clock you in",
    "5 lives",
    "3 energy",
  ])
    assert.ok(html.includes(label), label);
  assert.match(html, /gamer\/week-one-ask-mc/);
  assert.doesNotMatch(
    render("GAMER", { leader: "b", mode: "reports" }),
    /Save TL team EOD/,
  );
  assert.doesNotMatch(render("GAMER", { mode: "board" }), /data-action=/);
});
test("preview offers no mutation actions; staff review and human disposition stay separated", () => {
  for (const mode of ["daily", "reports", "help", "rewards", "recovery"])
    assert.doesNotMatch(
      render("GAMER", { preview: true, mode }),
      /data-action=/,
    );
  assert.match(
    render("GAMER", { rescue: true, mode: "help" }),
    /Ask MC for essential help/,
  );
  const mc = ["reports", "recovery"]
    .map((mode) => render("MISSION_COMMANDER", { state: "PENDING", mode }))
    .join("");
  assert.match(mc, /Verify individual recovery attempt/);
  assert.match(mc, /Save MC exceptions report/);
  assert.match(mc, /commander\/dashboard\?programme=board/);
  assert.doesNotMatch(mc, /Save TL team EOD|Save SOD plan/);
  assert.doesNotMatch(
    render("MISSION_COMMANDER", {
      state: "HUMAN_DISPOSITION_REQUIRED",
      mode: "recovery",
    }),
    /Record CC recovery disposition/,
  );
  assert.match(
    render("CENTRE_COMMAND", {
      state: "HUMAN_DISPOSITION_REQUIRED",
      mode: "recovery",
    }),
    /Record CC recovery disposition/,
  );
});
