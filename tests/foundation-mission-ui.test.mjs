import test from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { resolve } from "node:path";
import { createRequire } from "node:module";
import { readFile } from "node:fs/promises";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { publicFoundation } from "../lib/academy-foundation-project.js";
test("full-stack mission focuses on code and output, with explicit tools and sealed staff view", async () => {
  const built = await build({
    entryPoints: ["components/FoundationMission.js"],
    bundle: true,
    packages: "external",
    platform: "node",
    format: "cjs",
    write: false,
    alias: { "@": resolve(".") },
    loader: { ".js": "jsx" },
    jsx: "automatic",
  });
  const mod = { exports: {} },
    require = createRequire(import.meta.url);
  new Function("require", "module", "exports", built.outputFiles[0].text)(
    (id) =>
      id === "next/dynamic"
        ? () => () => React.createElement("div", { "data-editor": "sandbox" })
        : require(id),
    mod,
    mod.exports,
  );
  const Component = mod.exports.default,
    work = {
      _id: "mine",
      version: 0,
      originalUserId: "p1",
      seed: "stable",
      slot: 0,
      level: 2,
      taskIndex: 4,
      missionRole: "BACKEND",
      canWork: true,
      state: "WORKING",
      kind: "FOUNDATION",
    };
  work.puzzle = publicFoundation(work);
  const html = renderToStaticMarkup(
    React.createElement(Component, {
      work,
      run: () => {},
      busy: false,
      staff: false,
    }),
  );
  for (const text of [
    "TASK ",
    "OF 5",
    ...work.puzzle.affectedFiles,
    "Required output",
    "All files",
    "Info",
    "Guide",
    "Checks",
    "Check solution",
    "Submit task",
    "Restore default code",
  ]) {
    assert.ok(html.includes(text), text);
  }
  assert.ok(!html.includes("<details"));
  assert.ok(!html.includes("<textarea"), "Debrief is behind the submit button");
  assert.ok(!html.includes("Conversation with your avatar"), "The long guide is behind a button");
  const staff = renderToStaticMarkup(
    React.createElement(Component, {
      work,
      run: () => {},
      busy: false,
      staff: true,
    }),
  );
  assert.ok(!staff.includes("Submit task"));
  assert.ok(!staff.includes("Restore default code"));
});
test("assessed CodeMirror rejects clipboard and drag edits without disabling typing or changing the shared editor default", async () => {
  const editor = await readFile("components/TeamCodeEditor.js", "utf8");
  for (const expected of [
    "assessed = false",
    "transactionFilter",
    "input.paste",
    "input.drop",
    "delete.cut",
    "move.drop",
    "insertFromDrop",
    "deleteByDrag",
    'draggable: "false"',
  ])
    assert.ok(editor.includes(expected), expected);
  const mission = await readFile("components/FoundationMission.js", "utf8");
  for (const expected of [
    "onDragStartCapture",
    "onDropCapture",
    "onPasteCapture",
    "baseVersion.current",
    "localStorage.setItem",
  ])
    assert.ok(mission.includes(expected), expected);
  assert.match(mission, /<Editor\s+assessed/);
  assert.ok(!mission.includes("onContextMenu"));
});
