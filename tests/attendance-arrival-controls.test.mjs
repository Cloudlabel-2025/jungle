import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { build } from "esbuild";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { defaultAvatar } from "../lib/avatar.js";

const output = await build({
  entryPoints: ["components/AttendancePrompt.js"],
  bundle: true,
  packages: "external",
  platform: "node",
  format: "cjs",
  write: false,
  alias: { "@": resolve(".") },
  loader: { ".js": "jsx" },
  jsx: "automatic",
});
function text(node) {
  return typeof node === "string" || typeof node === "number"
    ? String(node)
    : Array.isArray(node)
      ? node.map(text).join("")
      : node?.props
        ? text(node.props.children)
        : "";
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
const button = (tree, label) =>
  find(tree, (n) => n.type === "button" && text(n).trim() === label);
function harness(act) {
  const values = [];
  let index = 0,
    closed = 0;
  const useState = (initial) => {
    const slot = index++;
    if (!(slot in values))
      values[slot] = typeof initial === "function" ? initial() : initial;
    return [
      values[slot],
      (value) =>
        (values[slot] =
          typeof value === "function" ? value(values[slot]) : value),
    ];
  };
  const react = {
    ...React,
    useState,
    useRef: (value) => useState(() => ({ current: value }))[0],
    useEffect() {},
    useMemo: (fn) => useState(fn)[0],
  };
  const mod = { exports: {} },
    require = createRequire(import.meta.url);
  new Function("require", "module", "exports", output.outputFiles[0].text)(
    (id) => (id === "react" ? react : require(id)),
    mod,
    mod.exports,
  );
  const props = {
    data: {
      user: { _id: "p", name: "Explorer", role: "GAMER" },
      story: { flight: false },
      playSession: {
        state: "NOT_IN",
        day: "2026-12-09",
        timeZone: "Asia/Kolkata",
        available: true,
      },
    },
    open: true,
    now: new Date("2026-12-09T03:00:00Z"),
    act,
    close() {
      closed++;
    },
  };
  return {
    props,
    render() {
      index = 0;
      return mod.exports.default(props);
    },
    closed: () => closed,
  };
}
test("check-in requires a click, blocks duplicate requests and only celebrates a confirmed response", async () => {
  let release,
    calls = 0;
  const app = harness((route, body) => {
    calls++;
    assert.equal(route, "attendance/clock-in");
    assert.deepEqual(body, { latenessReason: "" });
    return new Promise((resolve) => (release = resolve));
  });
  let tree = app.render();
  assert.equal(calls, 0);
  assert.equal(tree.type, "section");
  assert.equal(tree.props["aria-label"], "Clock-in tab");
  assert.equal(
    find(tree, (n) => n.type === "form" || n.props?.role === "dialog"),
    null,
  );
  assert.equal(
    find(tree, (n) => n.type === "textarea"),
    null,
  );
  const submit = button(tree, "Check in & enter camp").props.onClick;
  const pending = submit();
  await submit();
  assert.equal(calls, 1);
  tree = app.render();
  assert.equal(button(tree, "Confirming with camp…").props.disabled, true);
  assert.equal(button(tree, "Enter camp →"), null);
  release({ success: true });
  await pending;
  app.props.data.playSession = {
    ...app.props.data.playSession,
    state: "ACTIVE",
    clockAt: "2026-12-09T03:00:00Z",
  };
  tree = app.render();
  assert.match(text(tree), /CHECKED IN/);
  assert.equal(app.closed(), 0);
  button(tree, "Enter camp →").props.onClick();
  assert.equal(app.closed(), 1);
  assert.equal(calls, 1);
});
test("a rejected check-in displays the server error and allows retry without celebrating", async () => {
  let calls = 0;
  const app = harness(async () => {
    calls++;
    if (calls === 1) throw Error("Your scheduled shift is not open yet.");
    return { success: true };
  });
  await button(app.render(), "Check in & enter camp").props.onClick();
  let tree = app.render();
  assert.match(
    text(find(tree, (n) => n.props?.role === "alert")),
    /scheduled shift is not open/,
  );
  assert.equal(button(tree, "Enter camp →"), null);
  assert.equal(app.closed(), 0);
  await button(tree, "Check in & enter camp").props.onClick();
  assert.ok(button(app.render(), "Enter camp →"));
  assert.equal(calls, 2);
});
test("the checkpoint uses the player's saved avatar, accepts a late reason and never offers unavailable check-in", async () => {
  const requests = [],
    app = harness(async (route, body) => {
      requests.push({ route, body });
      return { success: true };
    });
  app.props.data.user.avatar = { ...defaultAvatar(), hairColor: "#504020" };
  app.props.data.playSession.schedule = { lateAt: "2026-12-09T02:59:00Z" };
  let tree = app.render();
  const portrait = find(tree, (n) => n.props?.avatar && n.props?.fullBody);
  assert.equal(portrait.props.avatar.hairColor, "#504020");
  find(tree, (n) => n.type === "textarea").props.onChange({
    target: { value: "Travel was delayed this morning." },
  });
  await button(app.render(), "Check in & enter camp").props.onClick();
  assert.equal(
    requests[0].body.latenessReason,
    "Travel was delayed this morning.",
  );
  const closed = harness(async () => {
    throw Error("Must not submit an unavailable shift");
  });
  closed.props.data.playSession.available = false;
  closed.props.data.playSession.reason = "Today is a holiday.";
  tree = closed.render();
  assert.equal(button(tree, "Check in & enter camp"), null);
  assert.match(text(tree), /Today is a holiday/);
});

test('an expired prior session offers check-in immediately when a new shift is available',async()=>{
  let calls=0;
  const app=harness(async()=>{calls++;return {success:true};});
  app.props.data.playSession={...app.props.data.playSession,state:'OUT',clockOutReason:'TIMEOUT',endDecision:'EXPIRED',clockOutAt:'2026-12-08T12:00:00Z',available:true};
  const tree=app.render();
  assert.ok(button(tree,'Check in & enter camp'));
  await button(tree,'Check in & enter camp').props.onClick();
  assert.equal(calls,1);
  assert.ok(button(app.render(),'Enter camp →'));
});
