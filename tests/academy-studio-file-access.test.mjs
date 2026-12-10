import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { build } from "esbuild";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { alumniStarter } from "../lib/alumni-starter.js";
import { alumniAssignments } from "../lib/alumni-curriculum.js";
import { alumniProjectFileAccess } from "../lib/alumni-file-access.js";

function find(node, predicate) {
  if (Array.isArray(node)) return node.map(n => find(n, predicate)).find(Boolean);
  if (!node?.props) return null;
  return predicate(node) ? node : find(node.props.children, predicate);
}
function text(node) {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(text).join("");
  return node?.props ? text(node.props.children) : "";
}
const button = (tree, label) => find(tree, n => n.type === "button" && text(n).trim() === label);

async function harness(t) {
  const output = await build({ entryPoints: ["components/AcademyProjectStudio.js"], bundle: true,
    packages: "external", platform: "node", format: "cjs", write: false,
    alias: { "@": resolve(".") }, loader: { ".js": "jsx" }, jsx: "automatic" });
  const values = [], storage = new Map(), calls = [];
  let cursor = 0;
  const members = [0, 1, 2, 3, 4].map(i => ({ _id: `p${i}`, name: `Player ${i}` }));
  const works = alumniAssignments("crew", members.map(m => m._id)).map(w => ({ ...w, state: "WORKING" }));
  const files = alumniStarter(), fileAccess = alumniProjectFileAccess(works, members, { ...members[0], role: "GAMER" }, [3]);
  function global(name, value) {
    const descriptor = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => descriptor ? Object.defineProperty(globalThis, name, descriptor) : delete globalThis[name]);
  }
  global("sessionStorage", { getItem: k => storage.get(k) || null, setItem: (k, v) => storage.set(k, v), removeItem: k => storage.delete(k) });
  global("window", {innerWidth:1280,innerHeight:800});
  global("fetch", async (url, options) => {
    calls.push({ url, options });
    return { ok: true, json: async () => ({ files, fileAccess, version: 4 }) };
  });
  const state = initial => {
    const i = cursor++;
    if (!(i in values)) values[i] = typeof initial === "function" ? initial() : initial;
    return [values[i], v => { values[i] = typeof v === "function" ? v(values[i]) : v; }];
  };
  const react = { ...React, useState: state, useRef: initial => state(() => ({ current: initial }))[0], useMemo: callback=>callback(), useEffect() {} };
  const require = createRequire(import.meta.url), module = { exports: {} };
  new Function("require", "module", "exports", output.outputFiles[0].text)(id =>
    id === "react" ? react : id === "next/dynamic" ? () => function Stub() {} : require(id), module, module.exports);
  const render = () => { cursor = 0; return module.exports.default({ teamId: "crew", userId: "p0", level: 3, projectKey: "alumni-onboarding-v1", initialPath: "src/pages/Register.jsx" }); };
  render();
  await button(render(), "Load team changes").props.onClick();
  return { render, values, files, fileAccess, storage, calls };
}

test("the studio edits owned files, shows teammate files read-only and blocks terminal imports and new files outside assignments", async t => {
  const h = await harness(t);
  let tree = h.render();
  let editor = find(tree, n => n.props.path === "src/pages/Register.jsx");
  assert.equal(editor.props.disabled, false);
  editor.props.onChange("my registration page");
  assert.equal(h.values[0]["src/pages/Register.jsx"], "my registration page");
  button(h.render(), "Team files · Read only").props.onClick();
  tree = h.render();
  find(tree, n => n.type === "button" && text(n).startsWith("server/services/session.js")).props.onClick();
  tree = h.render();
  editor = find(tree, n => n.props.path === "server/services/session.js");
  assert.equal(editor.props.disabled, true);
  editor.props.onChange("forged editor update");
  assert.equal(h.values[0]["server/services/session.js"], h.files["server/services/session.js"]);
  assert.match(text(tree), /Player 1 · Teammate file · Read only/);
  h.values[10] = true; h.values[6] = true;
  const runtime = find(h.render(), n => typeof n.props.setFiles === "function");
  assert.throws(() => runtime.props.setFiles({ ...h.values[0], "server/services/session.js": "terminal bypass" }), /Read-only files/);
  assert.equal(h.values[0]["server/services/session.js"], h.files["server/services/session.js"]);
  assert.equal(find(h.render(), n => n.type === "form"), undefined, "team view offers no file creation controls");
  button(h.render(), "My files").props.onClick();
  h.values[9] = "src/stolen.js";
  find(h.render(), n => n.type === "form").props.onSubmit({ preventDefault() {} });
  assert.equal(h.values[0]["src/stolen.js"], undefined);
  h.values[9] = "src/support/onboarding-1/styles.css";
  find(h.render(), n => n.type === "form").props.onSubmit({ preventDefault() {} });
  assert.equal(h.values[0]["src/support/onboarding-1/styles.css"], "");
});

test("restoring an old draft keeps teammate code unchanged and retains an independent recovery copy", async t => {
  const h = await harness(t);
  const draft = { version: 1, base: h.files, files: { ...h.files,
    "src/pages/Register.jsx": "my restored page", "server/services/session.js": "old teammate overwrite" } };
  h.values[8] = draft;
  button(h.render(), "Restore local draft for merging").props.onClick();
  assert.equal(h.values[0]["src/pages/Register.jsx"], "my restored page");
  assert.equal(h.values[0]["server/services/session.js"], h.files["server/services/session.js"]);
  assert.ok([...h.storage.keys()].some(k => k.endsWith(":recovery")));
  assert.ok(button(h.render(), "Download recovery draft"));
  assert.equal(draft.files["server/services/session.js"], "old teammate overwrite");
});

test("blurred files cannot open while current-level teammates remain viewable", async t=>{
 const h=await harness(t);let tree=h.render();
 assert.equal(button(tree,'All project files').props['aria-pressed'],true);
 const own=find(tree,n=>n.type==='button'&&text(n).startsWith('src/pages/Register.jsx'));
 assert.match(own.props.className,/is-owned/);assert.match(own.props['aria-label'],/Level 3 · Task 1 · Player 0/);
 assert.equal(text(own),'src/pages/Register.jsx','metadata takes no space in the file tree');
 own.props.onMouseEnter({currentTarget:{getBoundingClientRect:()=>({right:260,top:200})}});
 const hint=find(h.render(),n=>n.props.role==='tooltip');
 assert.match(text(hint),/Level 3 · Task 1/);assert.match(text(hint),/Player 0/);
 const future=find(tree,n=>n.type==='button'&&text(n).startsWith('src/modules/directory/Overview.jsx'));
 assert.ok(future);assert.match(future.props.className,/is-other-level/);assert.match(future.props['aria-label'],/Level 4.*Locked/);
 assert.equal(future.props['aria-disabled'],true);
 const shared=find(tree,n=>n.type==='button'&&text(n)==='course/level.json');
 assert.match(shared.props.className,/is-other-level/,'unassigned shared files are blurred too');
 future.props.onClick();tree=h.render();
 assert.equal(find(tree,n=>n.props.path==='src/modules/directory/Overview.jsx'),undefined);
 assert.ok(find(tree,n=>n.props.path==='src/pages/Register.jsx'),'clicking a locked file preserves the current editor');
 shared.props.onClick();assert.equal(find(h.render(),n=>n.props.path==='course/level.json'),undefined);
 h.values[3]='src/modules/directory/Overview.jsx';
 assert.equal(find(h.render(),n=>n.props.path==='src/modules/directory/Overview.jsx'),undefined,'stale selections cannot reveal locked source');
 assert.match(text(h.render()),/This file is locked/);
 await button(h.render(),'Load team changes').props.onClick();
 assert.notEqual(h.values[3],'src/modules/directory/Overview.jsx','reload selects an allowed file');
 assert.equal(h.values[0]['src/modules/directory/Overview.jsx'],h.files['src/modules/directory/Overview.jsx']);
});

test('current-level filter hides other levels while retaining teammate read-only access',async t=>{
 const h=await harness(t);
 button(h.render(),'src/modules/directory/Overview.jsx').props.onClick();
 button(h.render(),'Current level · 3').props.onClick();
 let tree=h.render();
 assert.equal(button(tree,'Current level · 3').props['aria-pressed'],true);
 assert.equal(button(tree,'src/modules/directory/Overview.jsx'),undefined);
 assert.equal(button(tree,'course/level.json'),undefined);
 assert.ok(button(tree,'src/pages/Register.jsx'));
 assert.ok(button(tree,'server/services/session.js'));
 assert.ok(find(tree,n=>n.props.path && n.props.path!=='src/modules/directory/Overview.jsx'),'selection switches to a visible file');
 button(tree,'server/services/session.js').props.onClick();
 tree=h.render();
 assert.equal(find(tree,n=>n.props.path==='server/services/session.js').props.disabled,true);
 button(tree,'All project files').props.onClick();
 assert.ok(button(h.render(),'src/modules/directory/Overview.jsx'));
});
