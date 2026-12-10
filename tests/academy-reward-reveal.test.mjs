import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { build } from "esbuild";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { readFile } from "node:fs/promises";
import { academyRewardReceipt } from "../lib/academy-reward-receipts.js";

test("the reward button accepts pointer clicks inside the click-through celebration", async () => {
  const css = await readFile("app/academy-companion.css", "utf8");
  assert.match(css, /\.academy-celebration-scene\s*\{[^}]*pointer-events:\s*none/s);
  assert.match(css, /\.academy-reveal-rewards\s*\{[^}]*pointer-events:\s*auto/s);
});

test("revealing counts the credited receipt, flies rewards to the HUD and cannot credit them twice", async (t) => {
  const output = await build({
    entryPoints: ["components/AcademyRewardReveal.js"], bundle: true,
    packages: "external", platform: "node", format: "cjs", write: false,
    alias: { "@": resolve(".") }, loader: { ".js": "jsx" }, jsx: "automatic",
  });
  const values = [], events = [], saved = new Map(), frames = new Map();
  let cursor = 0, frameId = 0;
  const rect = { left: 100, top: 200, width: 300, height: 160 };
  const react = { ...React,
    useState(initial) {
      const i = cursor++;
      if (!(i in values)) values[i] = initial;
      return [values[i], value => { values[i] = typeof value === "function" ? value(values[i]) : value; }];
    },
    useRef(initial) {
      const i = cursor++;
      return values[i] ??= { current: initial === null ? { getBoundingClientRect: () => rect } : initial };
    },
    useEffect() {},
  };
  function mockGlobal(name, value) {
    const original = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => original ? Object.defineProperty(globalThis, name, original) : delete globalThis[name]);
  }
  mockGlobal("requestAnimationFrame", callback => { frames.set(++frameId, callback); return frameId; });
  mockGlobal("cancelAnimationFrame", id => frames.delete(id));
  mockGlobal("window", { innerWidth: 1200, innerHeight: 800, matchMedia: () => ({ matches: false }), dispatchEvent: e => events.push(e) });
  mockGlobal("document", { querySelectorAll: () => [], body: {} });
  mockGlobal("localStorage", { setItem: (k, v) => saved.set(k, v) });
  const require = createRequire(import.meta.url), module = { exports: {} };
  new Function("require", "module", "exports", output.outputFiles[0].text)(
    id => id === "react" ? react : id === "react-dom" ? { createPortal: node => node } : require(id), module, module.exports,
  );
  const render = () => { cursor = 0; return module.exports.default({ receipt: { id: "level-two", level: 2, xp: 1200, trophies: 240 }, playerId: "player" }); };
  function find(node, predicate) {
    if (Array.isArray(node)) return node.map(n => find(n, predicate)).find(Boolean);
    if (!node?.props) return null;
    return predicate(node) ? node : find(node.props.children, predicate);
  }
  const reveal = find(render(), n => n.props.className === "academy-reveal-rewards").props.onClick;
  reveal();
  assert.equal(render().props.className, "academy-reward-reveal is-counting");
  assert.ok(find(render(), n => n.props.className === "academy-reward-flight"));
  const step = time => { const callbacks = [...frames.values()]; frames.clear(); callbacks.forEach(fn => fn(time)); };
  step(0); step(900);
  assert.ok(values[1].xp > 0 && values[1].xp < 1200);
  step(1800);
  assert.equal(render().props.className, "academy-reward-reveal is-complete");
  assert.deepEqual(values[1], { xp: 1200, trophies: 240 });
  assert.equal(find(render(), n => n.props.className === "academy-reward-flight"), undefined);
  reveal();
  assert.equal(events.length, 1);
  assert.equal(saved.size, 1);
  assert.equal(frames.size, 0);
});

test("reward reveals use the exact player, level and attempt receipt, never cumulative retry earnings", () => {
  const data = {
    rewardReceipts: [
      {
        _id: "someone-else",
        details: {
          userId: "other",
          level: 1,
          attempt: 0,
          xp: 6000,
          trophies: 1200,
        },
      },
      {
        _id: "retry",
        details: { userId: "p", level: 1, attempt: 1, xp: 225, trophies: 3 },
      },
      {
        _id: "original",
        details: { userId: "p", level: 1, attempt: 0, xp: 900, trophies: 180 },
      },
    ],
    rewards: [
      {
        _id: "total",
        userId: "p",
        level: 1,
        paidAttempts: [0, 1],
        creditedXp: 1125,
        creditedTrophies: 183,
      },
    ],
  };
  assert.equal(academyRewardReceipt(data, "p", 1, 0).xp, 900);
  assert.equal(academyRewardReceipt(data, "p", 1, 1).xp, 225);
  assert.equal(academyRewardReceipt(data, "p", 2), null);
  assert.equal(
    academyRewardReceipt({ ...data, rewardReceipts: [] }, "p", 1, 1),
    null,
  );
  const legacy = academyRewardReceipt(
    {
      rewards: [
        {
          _id: "old",
          userId: "p",
          level: 1,
          paidAttempts: [0],
          creditedXp: 180,
          creditedTrophies: 36,
          rewardVersion: "academy-rewards-v1",
        },
      ],
    },
    "p",
    1,
  );
  assert.equal(legacy.xp, 180);
  assert.equal(legacy.trophies, 36);
  data.rewardReceipts.unshift({
    _id: "upgrade",
    details: {
      userId: "p",
      level: 1,
      attempt: 0,
      xp: 570,
      trophies: 114,
      adjustment: true,
    },
  });
  assert.equal(academyRewardReceipt(data, "p", 1).xp, 570);
  assert.equal(academyRewardReceipt(data, "p", 1).adjustment, true);
  assert.equal(
    academyRewardReceipt(
      {
        rewards: [
          {
            userId: "p",
            level: 1,
            paidAttempts: [0],
            creditedXp: 0,
            creditedTrophies: 0,
            historical: true,
          },
        ],
      },
      "p",
      1,
    ),
    null,
  );
});

test("the avatar reward card clearly offers the credited amounts and an interactive reveal without a modal or payment action", async () => {
  const output = await build({
    entryPoints: ["components/AcademyRewardReveal.js"],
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
  const html = renderToStaticMarkup(
    React.createElement(module.exports.default, {
      receipt: {
        id: "paid-once",
        level: 1,
        attempt: 0,
        xp: 180,
        trophies: 36,
        rewardVersion: "academy-rewards-v1",
      },
      playerId: "p",
    }),
  );
  assert.match(html, /180 XP earned/);
  assert.match(html, /36 trophies earned/);
  assert.match(html, /Reveal my rewards/);
  assert.match(html, /Earlier reward schedule · already credited/);
  assert.doesNotMatch(
    html,
    /aria-modal|<dialog|Sound on|Sound off|Claim payment/,
  );
  const upgraded = renderToStaticMarkup(
    React.createElement(module.exports.default, {
      receipt: {
        id: "upgrade",
        level: 1,
        attempt: 0,
        xp: 570,
        trophies: 114,
        rewardVersion: "academy-rewards-v2",
        adjustment: true,
      },
      playerId: "p",
    }),
  );
  assert.match(upgraded, /reward upgrade/);
  assert.match(upgraded, /Additional rewards from the increased schedule/);
});
