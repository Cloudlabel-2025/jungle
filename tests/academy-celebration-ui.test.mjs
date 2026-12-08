import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { build } from "esbuild";

test("completion presents an avatar victory scene with actions, without a message panel or a second sound control", async () => {
  const output = await build({
    entryPoints: ["components/AcademyCompletionCelebration.js"],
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
  let target;
  new Function("require", "module", "exports", output.outputFiles[0].text)(
    (id) =>
      id === "react-dom"
        ? {
            createPortal: (children, host) => {
              target = host;
              return children;
            },
          }
        : require(id),
    mod,
    mod.exports,
  );
  const Component = mod.exports.default,
    previous = globalThis.document;
  const body = {},
    dialog = {},
    level = { closest: () => dialog };
  try {
    globalThis.document = { body, querySelector: () => null };
    const props = {
      actor: { name: "Maya" },
      title: "Task 6 complete!",
      text: "Accepted",
      kind: "task",
      actions: React.createElement("button", null, "Next task"),
      onClose() {},
      children: React.createElement("p", null, "6/9 tasks completed"),
    };
    let html = renderToStaticMarkup(React.createElement(Component, props));
    assert.equal(target, body);
    assert.match(html, /academy-celebration-scene/);
    assert.match(html, /Maya avatar celebrating/);
    assert.match(html, /Task 6 complete!/);
    assert.match(html, /6\/9 tasks completed/);
    assert.match(html, /Next task/);
    assert.match(html, /academy-victory-medal/);
    assert.match(html, /academy-victory-particles/);
    assert.doesNotMatch(
      html,
      /team-handoff-speech|Sound on|Sound off|aria-modal|<dialog/,
    );
    assert.doesNotMatch(html, /XP credited|trophies credited/);
    globalThis.document.querySelector = () => level;
    html = renderToStaticMarkup(
      React.createElement(Component, {
        ...props,
        kind: "cleared",
        title: "Level 1 cleared!",
      }),
    );
    assert.equal(
      target,
      dialog,
      "A celebration stays usable inside the existing level window",
    );
    assert.match(html, /We did it!/);
    assert.match(html, /Level 1 cleared!/);
    html = renderToStaticMarkup(
      React.createElement(Component, {
        ...props,
        kind: "transition",
        title: "Level 2 is unlocked!",
        actions: React.createElement("button", null, "Explore Level 2"),
      }),
    );
    assert.match(html, /A new adventure, together/);
    assert.match(html, /Explore Level 2/);
    assert.match(html, /academy-victory-particles transition/);
    assert.doesNotMatch(html, /aria-modal|<dialog|Sound on|Sound off/);
  } finally {
    globalThis.document = previous;
  }
});
