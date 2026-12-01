import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { build } from "esbuild";
import { resolve } from "node:path";
import { createRequire } from "node:module";

function find(node, predicate) {
  if (!node) return null;
  if (Array.isArray(node)) {
    for (const child of node) {
      const match = find(child, predicate);
      if (match) return match;
    }
    return null;
  }
  if (typeof node !== "object") return null;
  return predicate(node) ? node : find(node.props?.children, predicate);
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
const button = (tree, text) =>
  find(tree, (n) => n.type === "button" && label(n).trim() === text);
const flush = () => new Promise((resolve) => setImmediate(resolve));
async function harness() {
  const output = await build({
    entryPoints: ["components/PlayerMonitorAgent.js"],
    bundle: true,
    packages: "external",
    platform: "node",
    format: "cjs",
    write: false,
    alias: { "@": resolve(".") },
    loader: { ".js": "jsx" },
    jsx: "automatic",
    plugins: [
      {
        name: "monitor-boundaries",
        setup(b) {
          b.onResolve({ filter: /monitor-api\.js$/ }, () => ({
            path: "api",
            namespace: "monitor-test",
          }));
          b.onResolve({ filter: /livekit-client$/ }, () => ({
            path: "sdk",
            namespace: "monitor-test",
          }));
          b.onResolve(
            { filter: /\/(FoundationPanel|CrewStatus|CrewTeamBuild)$/ },
            () => ({ path: "panel", namespace: "monitor-test" }),
          );
          b.onLoad({ filter: /.*/, namespace: "monitor-test" }, ({ path }) => ({
            contents:
              path === "api"
                ? "export const monitorApi=(...args)=>globalThis.monitorTest.api(...args)"
                : path === "sdk"
                  ? "export const Room=globalThis.monitorTest.Room;export const LocalVideoTrack=globalThis.monitorTest.LocalVideoTrack;export const RoomEvent={Disconnected:'disconnect'};export const Track={Source:{ScreenShare:'screen_share'}}"
                  : "export default function Stub(){return null}",
          }));
        },
      },
    ],
  });
  const state = [],
    refs = [],
    effects = [];
  let cursor = 0,
    refCursor = 0;
  const react = {
    ...React,
    useState(initial) {
      const i = cursor++;
      if (!(i in state))
        state[i] = typeof initial === "function" ? initial() : initial;
      return [
        state[i],
        (value) => {
          state[i] = typeof value === "function" ? value(state[i]) : value;
        },
      ];
    },
    useRef(initial) {
      return (refs[refCursor++] ||= { current: initial });
    },
    useEffect(effect) {
      effects.push(effect);
    },
  };
  const mod = { exports: {} },
    require = createRequire(import.meta.url);
  new Function("require", "module", "exports", output.outputFiles[0].text)(
    (id) => (id === "react" ? react : require(id)),
    mod,
    mod.exports,
  );
  return {
    render() {
      cursor = 0;
      refCursor = 0;
      return mod.exports.default({
        user: { _id: "player", teamId: "team" },
        screen: "ide",
      });
    },
    effects,
  };
}
test("capture requires a player click, late capture is stopped after navigation, and no draft enters telemetry", async () => {
  const previous = {
    window: globalThis.window,
    document: globalThis.document,
    navigator: Object.getOwnPropertyDescriptor(globalThis, "navigator"),
  };
  const calls = [];
  let resolveCapture,
    captures = 0,
    stopped = 0,
    cleanup;
  globalThis.window = new EventTarget();
  globalThis.document = { hidden: false };
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: {
      mediaDevices: {
        getDisplayMedia(options) {
          captures++;
          assert.equal(options.audio, false);
          return new Promise((resolve) => {
            resolveCapture = resolve;
          });
        },
      },
    },
  });
  globalThis.monitorTest = {
    api: async (body) => {
      calls.push(body);
      return {
        configuration: { recording: true, retentionDays: 7 },
        session: {
          id: "session",
          state: "REQUESTED",
          requestedName: "Commander",
        },
        viewers: [],
      };
    },
  };
  try {
    const app = await harness();
    app.render();
    for (const effect of app.effects.slice()) {
      const stop = effect();
      if (stop) cleanup = stop;
    }
    await flush();
    const tree = app.render();
    assert.equal(captures, 0, "opening a page must never prompt capture");
    const checkbox = find(
      tree,
      (n) => n.type === "input" && n.props.type === "checkbox",
    );
    assert.equal(checkbox.props.checked, false);
    const pending = button(tree, "Share game tab").props.onClick();
    assert.equal(
      captures,
      1,
      "capture starts in the click before network awaits",
    );
    cleanup();
    resolveCapture({
      getTracks: () => [
        {
          stop() {
            stopped++;
          },
        },
      ],
    });
    await pending;
    assert.equal(stopped, 1);
    assert.equal(calls.filter((c) => c.action === "share").length, 0);
    assert.ok(
      calls.every(
        (c) =>
          !JSON.stringify(c).includes("files") &&
          !JSON.stringify(c).includes("source"),
      ),
    );
  } finally {
    cleanup?.();
    globalThis.window = previous.window;
    globalThis.document = previous.document;
    Object.defineProperty(globalThis, "navigator", previous.navigator);
    delete globalThis.monitorTest;
  }
});

test("screen-only publication stops cleanly without touching game-save endpoints", async () => {
  const previous = {
    window: globalThis.window,
    document: globalThis.document,
    navigator: Object.getOwnPropertyDescriptor(globalThis, "navigator"),
  };
  const calls = [],
    published = [];
  let stopped = 0,
    cleanup;
  const track = new EventTarget();
  track.stop = () => stopped++;
  globalThis.window = new EventTarget();
  globalThis.document = { hidden: false };
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: {
      mediaDevices: {
        getDisplayMedia: async () => ({
          getTracks: () => [track],
          getVideoTracks: () => [track],
        }),
      },
    },
  });
  globalThis.monitorTest = {
    api: async (body) => {
      calls.push(body);
      return body.action === "pulse"
        ? {
            configuration: { recording: false },
            session: {
              id: "session",
              state: "REQUESTED",
              requestedName: "Commander",
            },
            viewers: [],
          }
        : body.action === "share"
          ? { url: "wss://test.invalid", token: "test" }
          : {};
    },
    Room: class {
      localParticipant = {
        publishTrack: async (track, options) => {
          published.push(options);
        },
      };
      async connect() {}
      on() {}
      disconnect() {}
    },
    LocalVideoTrack: class {
      constructor(track) {
        this.mediaStreamTrack = track;
      }
    },
  };
  try {
    const app = await harness();
    app.render();
    for (const effect of app.effects.slice()) {
      const stop = effect();
      if (stop) cleanup = stop;
    }
    await flush();
    await button(app.render(), "Share game tab").props.onClick();
    assert.deepEqual(published, [{ source: "screen_share" }]);
    assert.ok(calls.some((c) => c.action === "published"));
    await button(app.render(), "Stop sharing").props.onClick();
    assert.equal(stopped, 1);
    assert.ok(calls.some((c) => c.action === "stop"));
    assert.ok(
      calls.every((c) =>
        ["pulse", "share", "published", "stop"].includes(c.action),
      ),
    );
  } finally {
    cleanup?.();
    globalThis.window = previous.window;
    globalThis.document = previous.document;
    Object.defineProperty(globalThis, "navigator", previous.navigator);
    delete globalThis.monitorTest;
  }
});
