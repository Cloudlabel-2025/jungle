import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { build } from "esbuild";
import { workflowGuidance } from "../lib/workflow-guidance.js";

const built = await build({
  entryPoints: ["components/CohortFlightRelease.js"],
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
new Function("require", "module", "exports", built.outputFiles[0].text)(
  createRequire(import.meta.url),
  module,
  module.exports,
);
function fixture(role) {
  const rows = Array.from({ length: 3 }, (_, i) => ({
    userId: `g${i}`,
    name: `Player ${i}`,
    completedLevels: 5,
    results: [1, 2, 3, 4, 5].map((day) => ({
      day,
      completed: true,
      stars: (day % 3) + 1,
    })),
    status: "READY",
  }));
  return {
    user: { _id: "staff", role },
    weekOneProgram: {
      levelTargets: { members: [{ _id: "g0" }] },
      graduation: {
        enabled: true,
        rows,
        counts: {
          total: 3,
          ready: 3,
          reviewed: 0,
          needsAttention: 0,
          released: 0,
        },
        canApprove: true,
        eligibleCount: 3,
        approvalDigest: "current",
        canReview: role === "MISSION_COMMANDER",
        canPublish: false,
        canRelease: false,
      },
    },
  };
}
const render = (data) =>
  renderToStaticMarkup(
    React.createElement(module.exports.default, {
      data,
      act: async () => true,
      onInspect: () => {},
    }),
  );
const button = (html, label) =>
  [...html.matchAll(/<button\b[\s\S]*?<\/button>/g)]
    .map((m) => m[0])
    .find((s) => s.includes(label));
test("MC has one approval and Phase 2 release button with optional scoped inspection", () => {
  const data = fixture("MISSION_COMMANDER"),
    html = render(data);
  assert.equal((html.match(/type="checkbox"/g) || []).length, 0);
  assert.equal(
    (html.match(/Inspect \/ correct/g) || []).length,
    1,
    "only authorised individual evidence targets are offered",
  );
  assert.doesNotMatch(
    button(html, "Approve all &amp; release Phase 2"),
    /disabled/,
  );
  assert.equal(button(html, "Publish reviewed results"), undefined);
  assert.ok(html.includes("3 of 3 stars earned"));
  assert.equal((html.match(/scope="row"/g) || []).length, 3);
  assert.equal(
    workflowGuidance(data).actions[0].title,
    "Approve all & release Phase 2",
  );
});
test("CC has the same one-click release, disabled without eligible players, and a sprint handoff", () => {
  const data = fixture("CENTRE_COMMAND");
  let html = render(data);
  assert.equal((html.match(/type="checkbox"/g) || []).length, 0);
  assert.doesNotMatch(
    button(html, "Approve all &amp; release Phase 2"),
    /disabled/,
  );
  const flow = data.weekOneProgram.graduation;
  flow.publication = {
    id: "pub",
    version: 1,
    at: "2026-11-28T10:00:00Z",
    rows: flow.rows,
    teams: [],
    current: true,
    released: false,
  };
  flow.canApprove = false;
  flow.eligibleCount = 0;
  html = render(data);
  assert.match(button(html, "Approve all &amp; release Phase 2"), /disabled/);
  assert.equal(
    workflowGuidance(data).actions[0].title,
    "Programme setup",
    "without eligible players the guide does not offer a fresh combined approval",
  );
  flow.publication.released = true;
  html = render(data);
  assert.ok(html.includes("Set up jungle sprint"));
  assert.ok(
    html.includes("/centre-command/setup?programme=setup#programme-setup"),
  );
});
