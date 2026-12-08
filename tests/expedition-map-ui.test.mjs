import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { build } from "esbuild";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

async function load(file) {
  const result = await build({
    entryPoints: [file],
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
  return module.exports.default;
}
test("locked map levels cannot open, display a lock and never show unearned stars", async () => {
  const Stop = await load("components/ExpeditionMapStop.js");
  const render = (state, stars, clear = false) =>
    renderToStaticMarkup(
      React.createElement(Stop, {
        level: {
          _id: "academy-2",
          kind: "ACADEMY",
          number: 2,
          name: "Code camp",
          state,
          stars,
          statusLabel: "Complete level 1 first",
        },
        point: { x: 1000, y: 300, labelPlacement: "below" },
        clear,
        onSelect: () => {
          throw Error("Cannot select during render");
        },
      }),
    );
  const locked = render("LOCKED", 0);
  assert.match(locked, /disabled=""/);
  assert.match(locked, /hazard-lock-icon/);
  assert.doesNotMatch(locked, /academy-stars|earned stars|level-emblem/);
  assert.doesNotMatch(
    render("AVAILABLE", 0),
    /disabled=""|academy-stars|hazard-lock-icon/,
  );
  assert.doesNotMatch(render("CLEARED", null, true), /academy-stars/);
  const completed = render("CLEARED", 2, true);
  assert.match(completed, /aria-label="2 of 3 stars"/);
  assert.match(completed, /2\/3 earned stars/);
  assert.doesNotMatch(completed, /disabled=""|hazard-lock-icon/);
});
test("expedition terrain retains its jungle regions with no connecting pathway", async () => {
  const Terrain = await load("components/ExpeditionTrail.js");
  const html = renderToStaticMarkup(
    React.createElement(Terrain, { width: 10240 }),
  );
  assert.match(html, /uncharted-west/);
  assert.match(html, /uncharted-valley/);
  assert.match(html, /uncharted-east/);
  assert.doesNotMatch(html, /<svg|<path|expedition-route/);
});
