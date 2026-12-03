import test from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import React from "react";

test("foundation handoff preview renders and confirms without inventing a task deadline", async () => {
  const output = await build({
    entryPoints: ["components/TeamMembershipDialog.js"],
    bundle: true,
    packages: "external",
    platform: "node",
    format: "cjs",
    write: false,
    alias: { "@": resolve(".") },
    loader: { ".js": "jsx" },
    jsx: "automatic",
  });
  const state = [];
  let cursor = 0;
  const hooks = {
    ...React,
    useEffect() {},
    useState(initial) {
      const i = cursor++;
      if (!(i in state)) state[i] = initial;
      return [
        state[i],
        (value) =>
          (state[i] = typeof value === "function" ? value(state[i]) : value),
      ];
    },
  };
  const module = { exports: {} },
    require = createRequire(import.meta.url);
  new Function("require", "module", "exports", output.outputFiles[0].text)(
    (id) => (id === "react" ? hooks : require(id)),
    module,
    module.exports,
  );
  const previousFetch = globalThis.fetch,
    previousWindow = globalThis.window;
  const requests = [];
  let completed = 0,
    closed = 0;
  const preview = {
    preview: true,
    token: "reviewed",
    activeCount: 1,
    serverTime: "2026-12-03T10:00:00Z",
    assignments: [
      {
        userId: "remaining",
        name: "Teammate",
        responsibilityLabels: ["Builder"],
      },
    ],
    moves: [
      {
        kind: "ACADEMY",
        id: "work",
        level: 1,
        title: "Saved foundation task",
        to: "remaining",
        performanceRank: 1,
        canExtend: true,
      },
    ],
    preservedSubmissions: 0,
  };
  globalThis.fetch = async (url, init) => {
    const body = JSON.parse(init.body);
    requests.push({ url, body });
    return Response.json(body.preview ? preview : { ok: true });
  };
  globalThis.window = { dispatchEvent() {} };
  const render = () => {
    cursor = 0;
    return module.exports.default({
      player: { id: "departing", name: "Player" },
      team: { id: "team", name: "Crew", cohortId: "alpha" },
      endpoint: "/api/platform/colleges/test/membership",
      onClose: () => closed++,
      onComplete: () => completed++,
    });
  };
  try {
    let tree = render();
    find(tree, (n) => n.type === "textarea").props.onChange({
      target: { value: "Player left college" },
    });
    tree = render();
    await find(tree, (n) => n.type === "form").props.onSubmit({
      preventDefault() {},
    });
    tree = render(); // Previously throws RangeError: Invalid time value.
    assert.ok(find(tree, (n) => n.props?.className === "team-handoff-list"));
    assert.equal(
      find(tree, (n) => n.props?.type === "datetime-local"),
      null,
    );
    state[1].moves.push({
      kind: "PROJECT",
      id: "scheduled",
      title: "Scheduled project task",
      to: "remaining",
      canExtend: true,
      currentDueAt: "2026-12-04T10:00:00Z",
    });
    tree = render();
    assert.equal(
      find(tree, (n) => n.props?.type === "datetime-local").props.min,
      "2026-12-04T15:31",
    );
    await find(tree, (n) => n.type === "form").props.onSubmit({
      preventDefault() {},
    });
    assert.equal(requests[1].body.token, "reviewed");
    assert.equal(requests[1].body.preview, false);
    assert.deepEqual(requests[1].body.deadlines, {});
    assert.equal(completed, 1);
    assert.equal(closed, 1);
  } finally {
    globalThis.fetch = previousFetch;
    globalThis.window = previousWindow;
  }
});

function find(node, predicate) {
  if (Array.isArray(node)) {
    for (const child of node) {
      const match = find(child, predicate);
      if (match) return match;
    }
  } else if (node && typeof node === "object")
    return predicate(node) ? node : find(node.props?.children, predicate);
  return null;
}
