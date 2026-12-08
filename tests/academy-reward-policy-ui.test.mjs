import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { build } from "esbuild";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import {
  academyReward,
  academyPayoutVersion,
  ACADEMY_REWARD_VERSION,
  LEGACY_ACADEMY_REWARD_VERSION,
} from "../lib/academy-rewards.js";

async function component(entry, grade = false) {
  const result = await build({
    entryPoints: [entry],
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
  const hooks = {
    ...React,
    useState(initial) {
      return [initial === 0 ? 3 : initial, () => {}];
    },
  };
  new Function("require", "module", "exports", result.outputFiles[0].text)(
    (name) => (grade && name === "react" ? hooks : require(name)),
    mod,
    mod.exports,
  );
  return mod.exports.default;
}
test("player and staff display the same multi-day payout, preserve legacy retry rates and never promise a paid attempt twice", async () => {
  const [Player, Staff] = await Promise.all([
    component("components/AcademyRewardPanel.js"),
    component("components/AcademyLevelReviewPanel.js", true),
  ]);
  const person = { _id: "player", name: "Player" },
    base = {
      _id: "task",
      userId: person._id,
      originalUserId: person._id,
      level: 1,
      taskNumber: 1,
      state: "ACCEPTED",
      staffApprovalRequired: true,
      evidence: {
        explanation:
          "I explained the implementation and checked the expected behaviour.",
      },
      result: { passed: true },
    };
  const paint = (account, attempt = 0, historical = false) => {
    const data = {
      members: [person],
      works: [
        {
          ...base,
          retryAttempt: attempt,
          ...(historical
            ? {
                staffApprovalRequired: false,
                levelReview: { decision: "ACCEPT", stars: 3 },
              }
            : {}),
        },
      ],
      rewards: account ? [account] : [],
      enrollmentVersion: 1,
    };
    return {
      player: renderToStaticMarkup(
        React.createElement(Player, {
          data,
          level: { number: 1 },
          user: person,
          onAskRetry() {},
        }),
      ),
      staff: renderToStaticMarkup(
        React.createElement(Staff, {
          data,
          level: { number: 1 },
          user: { _id: "cc" },
          staff: true,
          run() {},
          renderSource: () => React.createElement("span", null, "Saved source"),
        }),
      ),
    };
  };
  const oldPending = {
    userId: person._id,
    level: 1,
    paidAttempts: [],
    rewardVersion: LEGACY_ACADEMY_REWARD_VERSION,
    bestStars: 0,
  };
  const next = paint(oldPending),
    payout = academyReward(3, 1, false, 0, academyPayoutVersion(oldPending));
  assert.equal(payout.xp, 900);
  assert.equal(payout.trophies, 180);
  assert.match(next.player, /900 XP/);
  assert.match(next.staff, /900 XP/);
  assert.match(next.staff, /180 trophies/);
  assert.doesNotMatch(
    next.player,
    /already rewarded under the earlier schedule/,
  );
  const untrackedHistory = paint(undefined, 0, true);
  assert.match(untrackedHistory.player, /earlier schedule/);
  assert.match(untrackedHistory.player, /45 XP/);
  const legacy = {
    ...oldPending,
    paidAttempts: [0],
    bestStars: 3,
    creditedXp: 180,
    creditedTrophies: 36,
  };
  const old = paint(legacy, 1);
  assert.match(old.player, /earlier schedule/);
  assert.match(old.staff, /45 XP/);
  assert.match(old.staff, /0 trophies/);
  assert.equal(
    academyReward(3, 1, true, 3, academyPayoutVersion(legacy)).xp,
    45,
  );
  const alreadyPaid = paint({
    ...legacy,
    rewardVersion: ACADEMY_REWARD_VERSION,
    creditedXp: 900,
    creditedTrophies: 180,
  });
  assert.match(alreadyPaid.staff, /already credited/);
  assert.doesNotMatch(alreadyPaid.staff, /900 XP/);
  assert.doesNotMatch(next.player + next.staff, /<select|<details|<summary/);
});
