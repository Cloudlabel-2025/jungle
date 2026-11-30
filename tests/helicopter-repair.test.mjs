import test from "node:test";
import assert from "node:assert/strict";
import {
  helicopterPart,
  helicopterRepairProgress,
} from "../lib/helicopter-repair.js";
import { buildAcademyMap } from "../lib/academy-map.js";
import { buildAlumniMap } from "../lib/alumni-map.js";
import { build } from "esbuild";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

test("every core level owns a distinct helicopter part and bonus or repeated levels cannot duplicate recovery", () => {
  for (const trail of ["academy", "legacy"]) {
    const total = trail === "academy" ? 10 : 5;
    const levels = Array.from({ length: total }, (_, i) => ({
      _id: `level-${i + 1}`,
      number: i + 1,
      state: "CLEARED",
    }));
    const before = structuredClone(levels),
      progress = helicopterRepairProgress(
        [
          ...levels,
          ...levels,
          { _id: "bonus", kind: "PROJECT", number: 1, state: "CLEARED" },
        ],
        trail,
      );
    assert.equal(progress.total, total);
    assert.equal(progress.earned, total);
    assert.equal(progress.ready, true);
    assert.equal(progress.next, null);
    assert.equal(new Set(progress.parts.map((part) => part.id)).size, total);
    assert.deepEqual(levels, before);
  }
  assert.equal(
    helicopterRepairProgress([{ kind: "PROJECT", number: 1, state: "CLEARED" }])
      .earned,
    0,
  );
  assert.equal(helicopterPart(11), null);
});
test("existing team completions automatically recover parts; working and in-review tasks do not", () => {
  const user = { _id: "p", teamId: "team" };
  const works = Array.from({ length: 5 }, (_, slot) => ({
    _id: `work-${slot}`,
    level: 1,
    slot,
    userId: "p",
    core: true,
    state: slot === 4 ? "REVIEW" : "ACCEPTED",
    review: { stars: 2 },
  }));
  let map = buildAcademyMap(user, null, works);
  assert.equal(map[0].helicopterPart.earned, false);
  assert.equal(helicopterRepairProgress(map).earned, 0);
  works[4].state = "ACCEPTED";
  const original = structuredClone(works);
  map = buildAcademyMap(user, null, works);
  assert.equal(map[0].helicopterPart.name, "Landing skids");
  assert.equal(map[0].helicopterPart.earned, true);
  assert.equal(helicopterRepairProgress(map).earned, 1);
  assert.equal(map[1].state, "AVAILABLE");
  assert.deepEqual(works, original);
  const sprints = [
    {
      _id: "s1",
      state: "ACTIVE",
      data: {
        number: 1,
        teams: [{ teamId: "team", members: ["p"], kickoff: true }],
        acceptances: [{ teamId: "team", decision: "ACCEPTED", key: "Key 1" }],
      },
    },
  ];
  const frozen = structuredClone(sprints);
  const oldMap = buildAlumniMap(user, sprints, [], []),
    oldProgress = helicopterRepairProgress(oldMap, "legacy");
  assert.equal(oldProgress.earned, 1);
  assert.equal(oldProgress.total, 5);
  assert.equal(oldMap[0].helicopterPart.name, "Airframe & landing gear");
  assert.match(oldMap[0].statusLabel, /recovered/);
  assert.doesNotMatch(oldMap[0].statusLabel, /key/i);
  assert.deepEqual(sprints, frozen);
});
test("repair bay fits the recovered helicopter pieces and shows the completed rebuild", async () => {
  const result = await build({
    entryPoints: ["components/HelicopterRepairBay.js"],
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
  const render = (progress) =>
    renderToStaticMarkup(
      React.createElement(module.exports.default, { progress }),
    );
  const empty = render(helicopterRepairProgress([]));
  assert.match(empty, /0 \/ 10 parts recovered/);
  assert.doesNotMatch(empty, /class="is-fitted"/);
  assert.match(empty, /lucide-cog/);
  assert.match(empty, /images\/helicopter-parts\/landing-skids.webp/);
  const one = render(
    helicopterRepairProgress([{ _id: "l1", number: 1, state: "CLEARED" }]),
  );
  assert.match(one, /class="is-fitted" data-part="landing-gear"/);
  assert.match(one, /1 \/ 10 parts recovered/);
  const all = render(
    helicopterRepairProgress(
      Array.from({ length: 10 }, (_, i) => ({
        number: i + 1,
        state: "CLEARED",
      })),
    ),
  );
  assert.match(all, /Your helicopter is repaired/);
  assert.equal((all.match(/class="is-fitted"/g) || []).length, 10);
  const legacy = render(
    helicopterRepairProgress([{ number: 1, state: "CLEARED" }], "legacy"),
  );
  assert.equal((legacy.match(/class="is-fitted"/g) || []).length, 3);
});
