import test, {before,after} from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { build } from "esbuild";
import { createRequire } from "node:module";
import { resolve } from "node:path";
let originalDocument,originalWindow;
before(()=>{originalDocument=Object.getOwnPropertyDescriptor(globalThis,"document");originalWindow=Object.getOwnPropertyDescriptor(globalThis,"window");Object.defineProperty(globalThis,"document",{configurable:true,value:Object.assign(new EventTarget(),{visibilityState:"visible"})});Object.defineProperty(globalThis,"window",{configurable:true,value:new EventTarget()});});
after(()=>{if(originalDocument)Object.defineProperty(globalThis,"document",originalDocument);else delete globalThis.document;if(originalWindow)Object.defineProperty(globalThis,"window",originalWindow);else delete globalThis.window;});

const tick = () => new Promise((resolve) => setImmediate(resolve));
function nodes(tree, predicate, found = []) {
  if (Array.isArray(tree)) {
    tree.forEach((n) => nodes(n, predicate, found));
    return found;
  }
  if (!tree || typeof tree !== "object") return found;
  if (predicate(tree)) found.push(tree);
  nodes(tree.props?.children, predicate, found);
  return found;
}
function label(tree) {
  return typeof tree === "string" || typeof tree === "number"
    ? String(tree)
    : Array.isArray(tree)
      ? tree.map(label).join("")
      : tree?.props
        ? label(tree.props.children)
        : "";
}
const response = (data) => ({ ok: true, status: 200, json: async () => data });
const teams = [
  { _id: "a", name: "Wild crew one" },
  { _id: "b", name: "Wild crew two" },
];
const page = (messages = []) => ({
  teams,
  messages,
  canSend: true,
  nextCursor: null,
});

async function harness(api, user = { _id: "cc", role: "CENTRE_COMMAND" }) {
  const key = `chatUi${Math.random().toString(36).slice(2)}`;
  globalThis[key] = api;
  const out = await build({
    entryPoints: ["components/TeamMessages.js"],
    bundle: true,
    write: false,
    platform: "node",
    format: "cjs",
    packages: "external",
    jsx: "automatic",
    loader: { ".js": "jsx" },
    alias: { "@": resolve(".") },
    plugins: [
      {
        name: "chat-boundaries",
        setup(b) {
          b.onResolve({ filter: /^react\/jsx-runtime$/ }, (args) => ({
            path: args.path,
            external: true,
          }));
          b.onResolve({ filter: /college-fetch\.js$/ }, () => ({
            path: "fetch",
            namespace: "chat-test",
          }));
          b.onResolve({ filter: /\/ui$/ }, () => ({
            path: "ui",
            namespace: "chat-test",
          }));
          b.onLoad({ filter: /.*/, namespace: "chat-test" }, ({ path }) => ({
            loader: "jsx",
            contents:
              path === "fetch"
                ? `export default (...args)=>globalThis[${JSON.stringify(key)}](...args);export const collegeStorageKey=x=>x;`
                : "export const Panel=({children})=><section>{children}</section>;export const Avatar=({name})=><span>{name}</span>;export const Badge=({children})=><span>{children}</span>;",
          }));
        },
      },
    ],
  });
  const state = [],
    refs = [],
    effects = [],
    pending = [];
  let cursor = 0,
    refCursor = 0,
    effectCursor = 0;
  const mock = {
    ...React,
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
      return (refs[refCursor++] ||= { current: initial });
    },
    useEffect(fn, deps) {
      const i = effectCursor++;
      if (
        !effects[i] ||
        deps.some((dep, j) => !Object.is(dep, effects[i].deps[j]))
      ) {
        pending.push(() => {
          effects[i]?.cleanup?.();
          effects[i] = { deps, cleanup: fn() };
        });
      }
    },
  };
  const mod = { exports: {} },
    require = createRequire(import.meta.url);
  new Function("require", "module", "exports", out.outputFiles[0].text)(
    (name) => (name === "react" ? mock : require(name)),
    mod,
    mod.exports,
  );
  return {
    render() {
      cursor = refCursor = effectCursor = 0;
      return mod.exports.default({ user });
    },
    effects() {
      while (pending.length) pending.shift()();
    },
    close() {
      effects.forEach((e) => e.cleanup?.());
      delete globalThis[key];
    },
  };
}
function button(tree, text) {
  return nodes(tree, (n) => n.type === "button" && label(n).trim() === text)[0];
}

test("staff sends to all teams once despite five submits, then sees one broadcast bubble and an empty draft", async (t) => {
  let release;
  const sent = [];
  let delivered = [];
  const app = await harness(async (url, init) => {
    if (init?.method === "POST") {
      const payload = JSON.parse(init.body);
      sent.push(payload);
      await new Promise((resolve) => (release = resolve));
      delivered = teams.map((team) => ({
        _id: `delivery-${team._id}`,
        teamId: team._id,
        broadcastId: "one-broadcast",
        requestId: payload.requestId,
        audience: "ALL",
        message: payload.message,
        senderId: "cc",
        senderName: "Commander",
        senderRole: "CENTRE_COMMAND",
        createdAt: "2026-12-08T08:00:00Z",
      }));
      return response({ delivered: 2 });
    }
    return response(page(delivered));
  });
  t.after(() => app.close());
  app.render();
  app.effects();
  await tick();
  let tree = app.render();
  app.effects();
  assert.ok(button(tree, "Wild crew one"));
  assert.ok(button(tree, "Wild crew two"));
  nodes(tree, (n) => n.type === "textarea")[0].props.onChange({
    target: { value: "Team update" },
  });
  tree = app.render();
  app.effects();
  const submit = nodes(tree, (n) => n.type === "form")[0].props.onSubmit;
  const pending = Array.from({ length: 5 }, () =>
    submit({ preventDefault() {} }),
  );
  assert.equal(sent.length, 1);
  assert.equal(sent[0].audience, "ALL");
  assert.ok(sent[0].requestId);
  assert.equal(
    nodes(
      app.render(),
      (n) => n.type === "button" && label(n) === "Sending…",
    )[0].props.disabled,
    true,
  );
  release();
  await Promise.all(pending);
  await tick();
  tree = app.render();
  app.effects();
  assert.equal(nodes(tree, (n) => n.type === "article").length, 1);
  assert.equal(nodes(tree, (n) => n.type === "textarea")[0].props.value, "");
  assert.match(label(tree), /Sent to 2 teams/);
  const html = renderToStaticMarkup(tree);
  assert.doesNotMatch(html, /<select|<details|<summary/);
});

test("switching teams ignores a late response from the old team and a failed send retains the same request key and draft", async (t) => {
  let oldTeam;
  let fail = true;
  const posts = [];
  const app = await harness(
    async (url, init) => {
      if (init?.method === "POST") {
        posts.push(JSON.parse(init.body));
        if (fail) throw Error("Connection interrupted");
        return response({ delivered: 1 });
      }
      const id = new URL(url, "http://fixture").searchParams.get("teamId");
      if (id === "a")
        return await new Promise(
          (resolve) =>
            (oldTeam = () =>
              resolve(
                response(
                  page([
                    {
                      _id: "a-message",
                      teamId: "a",
                      senderId: "p",
                      senderName: "Player",
                      message: "OLD TEAM",
                      createdAt: "2026-12-08T08:00:00Z",
                    },
                  ]),
                ),
              )),
        );
      return response(
        page(
          id === "b"
            ? [
                {
                  _id: "b-message",
                  teamId: "b",
                  senderId: "p",
                  senderName: "Player",
                  message: "CURRENT TEAM",
                  createdAt: "2026-12-08T08:00:00Z",
                },
              ]
            : [],
        ),
      );
    },
    { _id: "mc", role: "MISSION_COMMANDER" },
  );
  t.after(() => app.close());
  app.render();
  app.effects();
  await tick();
  let tree = app.render();
  app.effects();
  assert.ok(button(tree, "All assigned teams2 teams"));
  button(tree, "Wild crew one").props.onClick();
  app.render();
  app.effects();
  button(app.render(), "Wild crew two").props.onClick();
  app.render();
  app.effects();
  await tick();
  oldTeam();
  await tick();
  tree = app.render();
  app.effects();
  assert.match(label(tree), /CURRENT TEAM/);
  assert.doesNotMatch(label(tree), /OLD TEAM/);
  nodes(tree, (n) => n.type === "textarea")[0].props.onChange({
    target: { value: "Private question" },
  });
  tree = app.render();
  app.effects();
  await nodes(tree, (n) => n.type === "form")[0].props.onSubmit({
    preventDefault() {},
  });
  tree = app.render();
  app.effects();
  assert.equal(
    nodes(tree, (n) => n.type === "textarea")[0].props.value,
    "Private question",
  );
  assert.match(label(tree), /Connection interrupted/);
  fail = false;
  await nodes(tree, (n) => n.type === "form")[0].props.onSubmit({
    preventDefault() {},
  });
  assert.equal(posts.length, 2);
  assert.equal(posts[0].requestId, posts[1].requestId);
  assert.equal(posts[1].teamId, "b");
  assert.equal(posts[1].audience, "TEAM");
});

test("player chat stays in its own channel and renders message text safely", async (t) => {
  const requested = [];
  const app = await harness(
    async (url) => {
      requested.push(url);
      return response(
        page([
          {
            _id: "plain-text",
            teamId: "a",
            senderId: "other",
            senderName: "Teammate",
            message: '<img src=x onerror="bad()">',
            createdAt: "2026-12-08T08:00:00Z",
          },
        ]),
      );
    },
    { _id: "player", role: "GAMER", teamId: "a" },
  );
  t.after(() => app.close());
  app.render();
  app.effects();
  await tick();
  const tree = app.render();
  app.effects();
  assert.ok(
    requested.every(
      (url) =>
        new URL(url, "http://fixture").searchParams.get("teamId") === "a",
    ),
  );
  assert.equal(nodes(tree, (n) => n.type === "nav").length, 0);
  assert.match(label(tree), /Raise as a blocker/);
  const html = renderToStaticMarkup(tree);
  assert.match(html, /&lt;img/);
  assert.doesNotMatch(html, /<img/);
});

test("closing chat during a successful send does not restore the delivered draft", async t=>{
  const descriptor=Object.getOwnPropertyDescriptor(globalThis,"sessionStorage"),store=new Map();
  Object.defineProperty(globalThis,"sessionStorage",{configurable:true,value:{getItem:key=>store.get(key)||null,setItem:(key,value)=>store.set(key,value),removeItem:key=>store.delete(key)}});
  t.after(()=>{if(descriptor)Object.defineProperty(globalThis,"sessionStorage",descriptor);else delete globalThis.sessionStorage;});
  let release;
  const app=await harness(async(url,init)=>{
    if(init?.method === "POST"){await new Promise(resolve=>release=resolve);return response({delivered:2});}
    return response(page());
  });t.after(()=>app.close());
  app.render();app.effects();await tick();let tree=app.render();app.effects();
  nodes(tree,n=>n.type==="textarea")[0].props.onChange({target:{value:"Saved before closing"}});tree=app.render();app.effects();
  assert.ok(store.get("team-message-draft:cc:ALL"));
  const pending=nodes(tree,n=>n.type==="form")[0].props.onSubmit({preventDefault(){}});
  app.close();release();await pending;
  assert.equal(store.has("team-message-draft:cc:ALL"),false);
  assert.equal(store.has("team-message-pending:cc:ALL"),false);
});
