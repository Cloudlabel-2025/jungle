import test from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { runInNewContext } from "node:vm";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

const root = fileURLToPath(new URL("../", import.meta.url));
const require = createRequire(import.meta.url);
async function ssr(file, props = {}) {
  const result = await build({
    absWorkingDir: root,
    entryPoints: [file],
    bundle: true,
    platform: "node",
    format: "cjs",
    packages: "external",
    jsx: "automatic",
    loader: { ".js": "jsx" },
    alias: { "@": root },
    write: false,
    logLevel: "silent",
  });
  const module = { exports: {} };
  runInNewContext(result.outputFiles[0].text, {
    module,
    exports: module.exports,
    require: (id) =>
      id === "next/navigation"
        ? { useRouter: () => ({ push() {}, replace() {}, prefetch() {} }) }
        : require(id),
    console,
    URLSearchParams,
  });
  return renderToStaticMarkup(
    React.createElement(module.exports.default, props),
  );
}

test("college tools and global administration share one CMS shell and scoped navigation", async () => {
  const html = await ssr("components/CmsShell.js", {
    admin: { name: "Global CC", email: "cc@example.invalid" },
    scope: { collegeId: "college-a", cohortId: "winter", cohortName: "Winter" },
    college: { name: "College A", status: "ACTIVE" },
    screen: "attendance",
  });
  assert.match(html, /aria-label="CMS navigation"/);
  assert.match(html, /aria-label="College tools"/);
  assert.match(html, /aria-label="Platform navigation"/);
  assert.match(html, /One portal · All colleges/);
  assert.match(
    html,
    /\/platform\/colleges\/college-a\/workspace\/winter\/attendance/,
  );
  assert.match(
    html,
    /\/platform\?view=administrators&amp;college=college-a&amp;cohort=winter/,
  );
  assert.doesNotMatch(
    html,
    /target="_blank"|Open CC workspace|href="\/centre-command\//,
  );
});
test("missing college context gives neutral guidance rather than a CC login or unscoped credential form", async () => {
  const html = await ssr("components/ExpeditionLogin.js", {
    tenancy: true,
    college: null,
  });
  assert.match(html, /Open the college sign-in URL/);
  assert.doesNotMatch(html, /<form|CC sign-in|href="\/platform"/);
  const college = await ssr("components/ExpeditionLogin.js", {
    tenancy: true,
    college: { id: "one", slug: "chc", name: "CHC Test" },
  });
  assert.match(college, /CHC Test/);
  assert.match(college, /href="\/c\/chc\/recover"/);
  assert.match(college, /<form/);
});
for (const [label, file, props] of [
  ["player and staff login", "components/ExpeditionLogin.js", {}],
  ["platform login", "components/PlatformDashboard.js", {}],
  [
    "first password setup",
    "components/InitialPasswordChange.js",
    { user: { name: "Fictional QA", role: "GAMER" } },
  ],
])
  test(`${label}: native fallback never sends credentials in a URL before hydration`, async () => {
    const html = await ssr(file, props);
    const forms = [...html.matchAll(/<form\b[^>]*>([\s\S]*?)<\/form>/g)];
    assert.equal(forms.length, 1);
    assert.match(forms[0][0], /^<form\b[^>]*method="post"/);
    const submit = [...forms[0][1].matchAll(/<button\b([^>]*)>/g)].filter(
      ([, attributes]) => !attributes.includes('type="button"'),
    );
    assert.equal(submit.length, 1);
    assert.match(
      submit[0][1],
      /\bdisabled=""/,
      "submission must wait for the client handler",
    );
  });
