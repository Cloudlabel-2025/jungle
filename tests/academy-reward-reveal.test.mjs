import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { build } from "esbuild";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { academyRewardReceipt } from "../lib/academy-reward-receipts.js";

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
