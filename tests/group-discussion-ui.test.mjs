import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { build } from "esbuild";
const result = await build({
  entryPoints: ["components/GroupDiscussion.js"],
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
const data = {
  state: "READY",
  week: 1,
  timeZone: "Asia/Kolkata",
  rooms: [{ _id: "room", groupId: "group", name: "Temporary group" }],
  players: [{ id: "player", name: "Learner", baselineReady: false }],
  facilitators: [{ _id: "mc", name: "Assigned MC" }],
  lecturers: [
    { _id: "lecturer", name: "Lecturer", email: "lecturer@example.invalid" },
  ],
  grants: [],
  questionHours: [
    {
      date: "2026-11-02",
      state: "STARTED",
      facilitatorId: "mc",
      startAt: "2026-11-02T05:00:00Z",
      endAt: "2026-11-02T05:15:00Z",
    },
  ],
};
const render = (role, id) =>
  renderToStaticMarkup(
    React.createElement(module.exports.DiscussionControls, {
      data,
      user: { role, _id: id },
      busy: false,
      command: async () => true,
    }),
  );
test("CC sees explicit group grants, account creation and protected catch-up controls", () => {
  const html = render("CENTRE_COMMAND", "cc");
  assert.match(html, /Create discussion-only account/);
  assert.match(html, /Grant/);
  assert.match(html, /Temporary group/);
  assert.match(html, /Save protected catch-up plan/);
  assert.match(html, /Schedule 15-minute Question Hour/);
  assert.doesNotMatch(html, /<select|<details|<summary/);
});
test("MC completion requires a separate public summary; lecturers receive no authority controls", () => {
  const mc = render("MISSION_COMMANDER", "mc");
  assert.match(mc, /Public summary of the selected question only/);
  assert.match(mc, /Record observed completion/);
  assert.doesNotMatch(
    mc,
    /Create discussion-only account|Schedule 15-minute Question Hour/,
  );
  const guest = render("DISCUSSION_ONLY", "lecturer");
  assert.match(guest, /15-minute Question Hour/);
  assert.doesNotMatch(
    guest,
    /Create discussion-only|Record observed completion|Save protected catch-up|Initial password|Baseline pending|Grant/,
  );
});
