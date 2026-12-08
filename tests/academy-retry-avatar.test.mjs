import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { build } from "esbuild";
import { createRequire } from "node:module";
import { resolve } from "node:path";

const props = {
  request: { mode: "start", level: 1 },
  data: { works: [], enrollmentVersion: 4 },
  user: { _id: "p", name: "Maya" },
  busy: false,
  onClose() {},
};
test("retry uses an avatar conversation, charges only after acknowledgement and prevents double clicks", async () => {
  const render = await harness();
  const previous = globalThis.window;
  const events = [];
  globalThis.window = { dispatchEvent: (event) => events.push(event) };
  let resolveReply,
    calls = 0;
  const parameters = {
    ...props,
    run: () => {
      calls++;
      return new Promise((resolve) => (resolveReply = resolve));
    },
  };
  try {
    let tree = render(parameters);
    assert.match(label(tree), /Starting this retry will use 1 energy/);
    assert.equal(
      find(tree, (n) => n.type === "dialog" || n.props?.["aria-modal"]),
      null,
    );
    const confirm = button(tree, "Start retry · 1 energy").props.onClick;
    const pending = confirm();
    await confirm();
    assert.equal(calls, 1);
    tree = render(parameters);
    assert.equal(
      find(tree, (n) => n.type?.name === "EnergyLossEffect"),
      null,
    );
    assert.equal(events.length, 0);
    resolveReply({
      retried: true,
      balance: { hp: 4, energy: 3 },
      energySpent: 1,
      lifeChange: -1,
      eventId: "charged-once",
    });
    await pending;
    tree = render(parameters);
    assert.ok(find(tree, (n) => n.type?.name === "EnergyLossEffect"));
    assert.equal(
      events.filter((e) => e.type === "codewild:balance-changed").length,
      1,
    );
    assert.deepEqual(events[0].detail.balance, { hp: 4, energy: 3 });
    assert.match(label(tree), /also lost 1 life/);
  } finally {
    globalThis.window = previous;
  }
});

test("a failed request shows the avatar error and never plays an energy charge", async () => {
  const render = await harness();
  const previous = globalThis.window;
  let events = 0;
  globalThis.window = {
    dispatchEvent() {
      events++;
    },
  };
  try {
    let tree = render({ ...props, run: async () => null });
    await button(tree, "Start retry · 1 energy").props.onClick();
    tree = render({ ...props, run: async () => null });
    assert.match(label(tree), /couldn't confirm/);
    assert.ok(button(tree, "Refresh saved status"));
    assert.equal(
      find(tree, (n) => n.type?.name === "EnergyLossEffect"),
      null,
    );
    assert.equal(events, 0);
    const retry = await harness();
    const denied = {...props,run:async()=>{throw Object.assign(Error("Retry needs 1 energy. Your completed work is safe."),{status:409});}};
    tree=retry(denied);await button(tree,"Start retry · 1 energy").props.onClick();
    tree=retry(denied);assert.match(label(tree),/Retry needs 1 energy/);assert.equal(events,0);
  } finally {
    globalThis.window = previous;
  }
});

test("quit explains draft loss and no refund; declining does not make a request", async () => {
  const render = await harness();
  let calls = 0,
    closed = 0;
  const tree = render({
    ...props,
    request: { mode: "quit", level: 1, attempt: 1 },
    onClose: () => closed++,
    run: async () => {
      calls++;
    },
  });
  assert.match(
    label(tree),
    /current saved progress and device drafts will be discarded/,
  );
  assert.match(label(tree), /won't be refunded/);
  button(tree, "Continue this retry").props.onClick();
  assert.equal(closed, 1);
  assert.equal(calls, 0);
});

test("quitting a retry offers the exact remaining Task 6 without replaying completed tasks", async()=>{
  const render=await harness(),previous=globalThis.window;
  globalThis.window={dispatchEvent(){}};
  try {
    const parameters={...props,request:{mode:"quit",level:1,attempt:1},run:async()=>({cancelled:true,workId:"inherited:six",resumeTaskNumber:6,discardedWorks:[]})};
    let tree=render(parameters);await button(tree,"Quit this retry").props.onClick();tree=render(parameters);
    assert.match(label(tree),/completed tasks do not need to be replayed/);
    const resume=find(tree,n=>n.props?.href?.includes("workId=inherited%3Asix"));
    assert.ok(resume);assert.match(label(resume),/Continue Task 6/);
  }finally{globalThis.window=previous;}
});

test("reward controls ask the avatar instead of opening a confirmation modal", async () => {
  const { component } = await bundle("components/AcademyRewardPanel.js");
  const original = {
    _id: "base",
    userId: "p",
    level: 1,
    state: "ACCEPTED",
    review: { stars: 2 },
  };
  const tree = component({
    data: { works: [original], rewards: [] },
    level: { number: 1 },
    user: props.user,
    busy: false,
    onAskRetry: (request) =>
      assert.deepEqual(request, { mode: "start", level: 1 }),
  });
  button(tree, "Retry level · 1 energy").props.onClick();
  assert.doesNotMatch(
    renderToStaticMarkup(tree),
    /role="dialog"|<dialog|academy-retry-confirm/,
  );
  const active = component({
    data: {
      works: [
        original,
        { ...original, _id: "retry", retryAttempt: 1, state: "WORKING" },
      ],
    },
    level: { number: 1 },
    user: props.user,
    onAskRetry: (request) =>
      assert.deepEqual(request, { mode: "quit", level: 1, attempt: 1 }),
  });
  button(active, "Quit current retry").props.onClick();
});

async function bundle(entry, hooks) {
  const built = await build({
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
  new Function("require", "module", "exports", built.outputFiles[0].text)(
    (id) =>
      id === "react" && hooks
        ? hooks
        : id === "react-dom"
          ? { createPortal: (children) => children }
          : require(id),
    mod,
    mod.exports,
  );
  return { component: mod.exports.default };
}
async function harness() {
  const state = [],
    refs = [];
  let cursor = 0,
    refCursor = 0;
  const hooks = {
    ...React,
    useContext: () => null,
    useEffect() {},
    useState(initial) {
      const i = cursor++;
      if (!(i in state))
        state[i] = typeof initial === "function" ? initial() : initial;
      return [
        state[i],
        (value) =>
          (state[i] = typeof value === "function" ? value(state[i]) : value),
      ];
    },
    useRef(initial) {
      const i = refCursor++;
      return (refs[i] ||= { current: initial });
    },
  };
  const { component } = await bundle(
    "components/AcademyRetryCompanion.js",
    hooks,
  );
  return (p) => {
    cursor = 0;
    refCursor = 0;
    return component(p);
  };
}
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
function label(node) {
  return typeof node === "string" || typeof node === "number"
    ? String(node)
    : Array.isArray(node)
      ? node.map(label).join("")
      : node?.props
        ? label(node.props.children)
        : "";
}
function button(tree, name) {
  return find(tree, (n) => n.type === "button" && label(n).trim() === name);
}
