import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { build } from "esbuild";
import { createRequire } from "node:module";
import { resolve } from "node:path";

test("level review shows the learner waiting and lets staff inspect explanations without dropdown controls", async () => {
  const output = await build({
    entryPoints: ["components/AcademyLevelReviewPanel.js"],
    bundle: true,
    packages: "external",
    platform: "node",
    format: "cjs",
    write: false,
    alias: { "@": resolve(".") },
    loader: { ".js": "jsx" },
    jsx: "automatic",
  });
  const mod = { exports: {} };
  new Function("require", "module", "exports", output.outputFiles[0].text)(
    createRequire(import.meta.url),
    mod,
    mod.exports,
  );
  const work = {
    _id: "saved-task",
    userId: "player",
    originalUserId: "player",
    level: 1,
    taskNumber: 1,
    state: "ACCEPTED",
    staffApprovalRequired: true,
    evidence: {
      explanation:
        "I traced and repaired the request, then verified the response contract.",
    },
    result: { passed: true },
  };
  const data = {
    members: [{ _id: "player", name: "Premothan" }],
    works: [work],
    enrollmentVersion: 1,
  };
  const panel = (props) =>
    renderToStaticMarkup(
      React.createElement(mod.exports.default, {
        data,
        level: { number: 1 },
        user: { _id: "player" },
        busy: false,
        run() {},
        renderSource: () =>
          React.createElement(
            "button",
            { type: "button" },
            "Inspect saved source snapshot",
          ),
        ...props,
      }),
    );
  assert.match(panel({ staff: false }), /Awaiting CC\/MC approval/);
  const staff = panel({ staff: true });
  assert.match(staff, /I traced and repaired the request/);
  assert.match(staff, /Inspect saved source snapshot/);
  assert.match(staff, /Overall individual stars/);
  assert.match(staff, /disabled="">Approve level/);
  assert.doesNotMatch(staff, /<select|<details|<summary/);
  work.levelReview = {
    decision: "ACCEPT",
    stars: 2,
    reason: "Clear work and understanding.",
  };
  assert.match(panel({ staff: false }), /2\/3 stars · CC\/MC approved/);
  data.works.push({
    ...work,
    _id: "retry",
    retryAttempt: 1,
    retryOf: work._id,
    levelReview: {
      decision: "ACCEPT",
      stars: 3,
      reason: "Improved understanding.",
    },
  });
  assert.match(
    panel({ staff: false }),
    /Retry 1 · 3\/3 stars · CC\/MC approved/,
  );
});
