import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { build } from "esbuild";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { academyLevels } from "../lib/academy-curriculum.js";
import {
  academyPlayerGuides,
  playerLevelGuide,
} from "../lib/academy-player-guide.js";

test("every full-stack level and existing sprint has a complete play and submission guide", () => {
  assert.equal(academyPlayerGuides.length, 10);
  for (const level of academyLevels) {
    const guide = playerLevelGuide(level.number);
    assert.equal(guide.number, level.number);
    assert.ok(guide.where);
    assert.ok(guide.steps.length >= 5);
    assert.ok(guide.submit.length >= 2);
    assert.ok(guide.stuck.length >= 2);
  }
  for (let number = 1; number <= 5; number++)
    assert.ok(playerLevelGuide(number, "legacy").steps.length >= 5);
  assert.equal(playerLevelGuide(11), null);
  assert.match(academyPlayerGuides[0].steps.join(" "), /Run checks/);
  assert.match(academyPlayerGuides[5].steps.join(" "), /Express/);
});
test("guide lists all ten levels, explains each selected mission and allows reading locked levels without a play action", async () => {
  const output = await build({
    entryPoints: ["components/PhaseTwoFieldGuide.js"],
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
  new Function("require", "module", "exports", output.outputFiles[0].text)(
    createRequire(import.meta.url),
    module,
    module.exports,
  );
  const levels = academyLevels.map((level) => ({
    ...level,
    unlocked: level.number === 1,
  }));
  for (const level of levels) {
    const html = renderToStaticMarkup(
      React.createElement(module.exports.default, {
        levels,
        initialLevel: level.number,
        onOpenLevel: () => {
          throw Error("Reading must not start a game");
        },
      }),
    );
    assert.equal((html.match(/aria-pressed=/g) || []).length, 10);
    const content = html.slice(html.indexOf("<article"));
    for (const heading of [
      "Where to play",
      "How to play",
      "What to submit",
      "Completion checks",
      "If you get stuck",
    ])
      assert.ok(content.includes(heading), `Level ${level.number}: ${heading}`);
    assert.ok(content.includes(level.name));
    assert.ok(content.includes("all five core tasks"));
    if (level.number === 1) assert.match(content, /Open Level 1/);
    else {
      assert.match(content, /You can read this guide now/);
      assert.doesNotMatch(content, new RegExp(`Open Level ${level.number}<`));
    }
  }
});
