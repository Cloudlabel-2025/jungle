import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { build } from "esbuild";
import { createRequire } from "node:module";
import { resolve } from "node:path";
const bundle = await build({
  entryPoints: ["components/StaffHelpInbox.js"],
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
      name: "isolated-fetch",
      setup(b) {
        b.onResolve({ filter: /college-fetch\.js$/ }, () => ({
          path: "fetch",
          namespace: "fixture",
        }));
        b.onLoad({ filter: /.*/, namespace: "fixture" }, () => ({
          contents:
            "export default (...args)=>globalThis.__staffHelpTestFetch(...args);",
        }));
      },
    },
  ],
});
const ticket = {
  key: "ticket:t1",
  id: "t1",
  kind: "ticket",
  name: "Learner",
  text: "My task will not save the route response.",
  status: "ASSIGNED",
  assignedTo: "mc",
  ownerName: "Guide",
  pending: true,
  replies: [],
};
const helpFixture = () => ({
  enabled: true,
  open: true,
  view: "open",
  page: 0,
  loading: false,
  error: "",
  notice: false,
  data: {
    role: "MISSION_COMMANDER",
    rows: [{ ...ticket }],
    operators: [],
    counts: { pending: 1, unassigned: 0, overdue: 0 },
    pages: 1,
    total: 1,
  },
  reload: async () => {},
  setOpen() {},
  setView() {},
  setPage() {},
  show() {},
  dismissNotice() {},
});
function load(react = React) {
  const module = { exports: {} },
    require = createRequire(import.meta.url);
  new Function("require", "module", "exports", bundle.outputFiles[0].text)(
    (id) => (id === "react" ? react : require(id)),
    module,
    module.exports,
  );
  return module.exports;
}
function text(n) {
  return typeof n === "string" || typeof n === "number"
    ? String(n)
    : Array.isArray(n)
      ? n.map(text).join("")
      : n?.props
        ? text(n.props.children)
        : "";
}
function find(n, p) {
  if (!n || typeof n !== "object") return null;
  if (Array.isArray(n)) {
    for (const c of n) {
      const r = find(c, p);
      if (r) return r;
    }
    return null;
  }
  return p(n) ? n : find(n.props?.children, p);
}
function harness() {
  const values = [];
  let index = 0;
  const useState = (initial) => {
    const slot = index++;
    if (!(slot in values))
      values[slot] = typeof initial === "function" ? initial() : initial;
    return [
      values[slot],
      (v) => (values[slot] = typeof v === "function" ? v(values[slot]) : v),
    ];
  };
  const module = load({
    ...React,
    useState,
    useRef: (v) => useState(() => ({ current: v }))[0],
    useEffect() {},
    useCallback: (fn) => fn,
  });
  return {
    module,
    render(props, name = "default") {
      index = 0;
      return module[name](props);
    },
  };
}
test("staff see a visible help badge and inline private reply workspace with no modal or dropdown", () => {
  const { default: Inbox, StaffHelpButton, StaffHelpBanner } = load(),
    help = helpFixture();
  const badge = renderToStaticMarkup(
    React.createElement(StaffHelpButton, { help }),
  );
  assert.match(badge, /1 awaiting reply/);
  assert.match(badge, /needs-attention/);
  assert.equal(
    renderToStaticMarkup(
      React.createElement(StaffHelpButton, {
        help: { ...help, enabled: false },
      }),
    ),
    "",
  );
  const html = renderToStaticMarkup(React.createElement(Inbox, { help }));
  for (const expected of [
    /Player Help/,
    /PRIVATE TICKET/,
    /ASK MC|Your response/,
    /Send reply/,
    /My task will not save/,
    /awaiting reply/,
  ])
    assert.match(html, expected);
  assert.doesNotMatch(html, /<select|<details|role="dialog"|type="checkbox"/);
  const banner = renderToStaticMarkup(
    React.createElement(StaffHelpBanner, { help: { ...help, open: false } }),
  );
  assert.match(banner, /View &amp; respond/);
  const failed = renderToStaticMarkup(
    React.createElement(Inbox, {
      help: {
        ...help,
        data: null,
        error: "Connection interrupted",
        loading: false,
      },
    }),
  );
  assert.match(failed, /Connection interrupted/);
  assert.doesNotMatch(failed, /No requests in this queue/);
});
test("a failed inline reply preserves its draft; retry sends only the selected ticket and suppresses double clicks", async () => {
  const h = harness(),
    help = helpFixture(),
    props = { help },
    draft =
      "Inspect the response status and compare the route's JSON with the expected result.";
  let requests = [],
    release,
    fail = true;
  globalThis.__staffHelpTestFetch = async (url, options) => {
    requests.push({ url, body: JSON.parse(options.body) });
    if (fail)
      return {
        ok: false,
        json: async () => ({ error: "Owner changed. Refresh and retry." }),
      };
    return new Promise(
      (resolve) =>
        (release = () =>
          resolve({ ok: true, json: async () => ({ success: true }) })),
    );
  };
  let tree = h.render(props);
  find(tree, (n) => n.type === "textarea").props.onChange({
    target: { value: draft },
  });
  tree = h.render(props);
  await find(tree, (n) => n.type === "form").props.onSubmit({
    preventDefault() {},
  });
  tree = h.render(props);
  assert.equal(find(tree, (n) => n.type === "textarea").props.value, draft);
  assert.match(text(tree), /Owner changed/);
  fail = false;
  const submit = find(tree, (n) => n.type === "form").props.onSubmit,
    pending = submit({ preventDefault() {} });
  await submit({ preventDefault() {} });
  assert.equal(requests.length, 2);
  assert.deepEqual(requests[1], {
    url: "/api/support/ticket-response",
    body: { ticketId: "t1", guidance: draft },
  });
  release();
  await pending;
  tree = h.render(props);
  assert.equal(find(tree, (n) => n.type === "textarea").props.value, "");
  assert.match(text(tree), /visible to the player/);
});
test("Ask MC can be answered and resolved inline, while unassigned private tickets require visible triage", async () => {
  const h = harness(),
    help = helpFixture();
  help.data.rows = [
    {
      ...ticket,
      key: "question:q1",
      id: "q1",
      kind: "question",
      status: "OPEN",
    },
  ];
  let request;
  globalThis.__staffHelpTestFetch = async (url, options) => {
    request = { url, body: JSON.parse(options.body) };
    return { ok: true, json: async () => ({ success: true }) };
  };
  find(h.render({ help }), (n) => n.type === "textarea").props.onChange({
    target: { value: "Use the route parameter described in Required output." },
  });
  const tree = h.render({ help });
  await find(
    tree,
    (n) => n.type === "button" && text(n) === "Send & resolve",
  ).props.onClick();
  assert.equal(request.url, "/api/week1/program/reply");
  assert.equal(request.body.ticketId, "q1");
  assert.equal(request.body.resolve, true);
  assert.equal(request.body.publishAnonymously, undefined);
  const { default: Inbox } = load();
  help.data.role = "CENTRE_COMMAND";
  help.data.rows = [
    {
      ...ticket,
      state: undefined,
      status: "NEW",
      assignedTo: null,
      category: null,
    },
  ];
  const html = renderToStaticMarkup(React.createElement(Inbox, { help }));
  assert.match(html, /Choose a category first/);
  assert.match(html, /Assign this ticket before replying/);
  assert.doesNotMatch(html, /<select|<details|role="dialog"/);
});
test("pending notifications do not repeat on unchanged polls and old-college rows cannot paint in another scope", async () => {
  const h = harness(),
    props = {
      user: { _id: "mc", role: "MISSION_COMMANDER" },
      scopeKey: "college-a:alpha",
    };
  let count = 2,
    latest = "2026-12-09T08:00:00Z";
  globalThis.__staffHelpTestFetch = async () => ({
    ok: true,
    json: async () => ({
      counts: { pending: count },
      rows: [ticket],
      latestRequestAt: latest,
    }),
  });
  let state = h.render(props, "useStaffHelpInbox");
  await state.reload();
  state = h.render(props, "useStaffHelpInbox");
  assert.equal(state.notice, false);
  assert.equal(state.data.counts.pending, 2);
  count = 3;
  await state.reload();
  state = h.render(props, "useStaffHelpInbox");
  assert.equal(state.notice, true);
  state.show();
  state = h.render(props, "useStaffHelpInbox");
  assert.equal(state.notice, false);
  await state.reload();
  state = h.render(props, "useStaffHelpInbox");
  assert.equal(state.notice, false);
  latest = "2026-12-09T08:00:01Z";
  await state.reload();
  state = h.render(props, "useStaffHelpInbox");
  assert.equal(
    state.notice,
    true,
    "A new arrival is detected even when another reply keeps the pending total unchanged",
  );
  state = h.render(
    { ...props, scopeKey: "college-b:alpha" },
    "useStaffHelpInbox",
  );
  assert.equal(state.data, null);
  state = h.render(
    { ...props, user: { ...props.user, role: "GAMER" } },
    "useStaffHelpInbox",
  );
  assert.equal(state.data, null);
  assert.equal(state.open, false);
});
