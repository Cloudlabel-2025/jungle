import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { build } from "esbuild";
import { createRequire } from "node:module";
import { resolve } from "node:path";

function text(node) {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(text).join("");
  return node?.props ? text(node.props.children) : "";
}
function find(node, predicate) {
  if (!node || typeof node !== "object") return null;
  if (Array.isArray(node)) {
    for (const child of node) {
      const match = find(child, predicate);
      if (match) return match;
    }
    return null;
  }
  return predicate(node) ? node : find(node.props?.children, predicate);
}
const button = (tree, name) =>
  find(tree, (n) => n.type === "button" && text(n).trim() === name);

async function harness(props) {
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
  const instances = new Map();
  let current;
  function useState(initial) {
    const instance = current,
      index = instance.cursor++;
    if (!(index in instance.values))
      instance.values[index] =
        typeof initial === "function" ? initial() : initial;
    return [
      instance.values[index],
      (value) => {
        instance.values[index] =
          typeof value === "function" ? value(instance.values[index]) : value;
      },
    ];
  }
  const react = {
    ...React,
    useState,
    useRef: (value) => useState(() => ({ current: value }))[0],
  };
  const module = { exports: {} },
    require = createRequire(import.meta.url);
  new Function("require", "module", "exports", output.outputFiles[0].text)(
    (id) => (id === "react" ? react : require(id)),
    module,
    module.exports,
  );
  function expand(node, path = "root") {
    if (Array.isArray(node))
      return node.map((child, i) =>
        expand(child, path + ":" + (child?.key ?? i)),
      );
    if (!node || typeof node !== "object" || !node.props) return node;
    if (typeof node.type === "function") {
      const key = path + ":" + node.type.name;
      current = instances.get(key) || { values: [], cursor: 0 };
      instances.set(key, current);
      current.cursor = 0;
      return expand(node.type(node.props), key);
    }
    return {
      ...node,
      props: {
        ...node.props,
        children: expand(node.props.children, path + ":children"),
      },
    };
  }
  return () => expand(React.createElement(module.exports.default, props));
}
test("staff can approve or return without feedback; pending tasks still block approval with an explanation", async () => {
  const calls = [],
    work = {
      _id: "task",
      userId: "player",
      level: 1,
      taskNumber: 1,
      state: "ACCEPTED",
      staffApprovalRequired: true,
      version: 2,
      evidence: {
        explanation:
          "I learnt how middleware checks the owner before allowing the request.",
      },
      result: { passed: true },
    };
  const render = await harness({
    data: {
      members: [{ _id: "player", name: "Player" }],
      works: [work],
      enrollmentVersion: 3,
    },
    level: { number: 1 },
    user: { role: "CENTRE_COMMAND" },
    staff: true,
    busy: false,
    run: async (body) => {
      calls.push(body);
    },
    renderSource: () => null,
  });
  let tree = render();
  assert.equal(
    Boolean(button(tree, "Mark task reviewed").props.disabled),
    false,
  );
  assert.equal(
    button(tree, "Approve level & award stars").props.disabled,
    false,
  );
  await button(tree, "Approve level & award stars").props.onClick();
  assert.equal(
    calls.length,
    0,
    "missing review marks are explained without sending approval",
  );
  tree = render();
  assert.match(text(tree), /Mark all 1 tasks reviewed/);
  button(tree, "Mark task reviewed").props.onClick();
  tree = render();
  await button(tree, "Approve level & award stars").props.onClick();
  assert.equal(
    calls.length,
    0,
    "stars are still required even though the button is clickable",
  );
  tree = render();
  assert.match(text(tree), /Choose 1, 2 or 3 overall stars/);
  button(tree, "2 stars").props.onClick();
  tree = render();
  assert.equal(
    button(tree, "Approve level & award stars").props.disabled,
    false,
    "blank feedback does not block approval",
  );
  await button(tree, "Approve level & award stars").props.onClick();
  assert.equal(calls[0].reason, "");
  assert.deepEqual(calls[0].checks, ["task"]);
  assert.equal(calls[0].stars, 2);
  assert.equal(button(tree, "Request corrections").props.disabled, false);
  await button(tree, "Request corrections").props.onClick();
  tree = render();
  assert.equal(
    calls.length,
    1,
    "opening correction confirmation does not reopen the submission",
  );
  assert.match(text(tree), /It does not approve their work/);
  button(tree, "Keep submission").props.onClick();
  tree = render();
  assert.equal(button(tree, "Confirm return task"), null);
  button(tree, "Request corrections").props.onClick();
  tree = render();
  await button(tree, "Confirm return task").props.onClick();
  assert.equal(calls[1].reason, "");
  assert.equal(calls[1].decision, "RETURN");
  work.state = "WORKING";
  tree = render();
  assert.equal(
    button(tree, "Approve level & award stars").props.disabled,
    false,
  );
  await button(tree, "Approve level & award stars").props.onClick();
  assert.equal(calls.length, 2, "incomplete work cannot be approved");
  tree = render();
  assert.match(text(tree), /Every assigned task must be completed/);
  assert.equal(
    Boolean(button(tree, "✓ Task reviewed").props.disabled),
    false,
  );
  button(tree, "✓ Task reviewed").props.onClick();
  tree = render();
  assert.match(text(tree), /It must be completed before/);
  assert.equal(button(tree, "Request corrections").props.disabled, true);
  work.review = { decision: "RETURN", reason: "Recheck the owner guard." };
  tree = render();
  assert.match(text(tree), /Returned for corrections/);
  assert.match(text(tree), /0\/1 tasks completed/);
});
