import test from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { resolve } from "node:path";
import { createRequire } from "node:module";
import React from "react";
import { runtimeDocumentHref } from "../lib/runtime-navigation.js";
import nextConfig from "../next.config.mjs";

test("runtime document links preserve levels, workspaces and fragments without intercepting other destinations", () => {
  for (const href of [
    "/gamer/ide?level=1",
    "/gamer/ide/?level=2#output",
    "/code-studio?workspace=academy&level=3&team=one",
    "/c/chc/gamer/ide?level=2#output",
    "/c/chc/code-studio?workspace=academy",
  ])
    assert.equal(runtimeDocumentHref(href), href);
  assert.equal(
    runtimeDocumentHref({
      pathname: "/gamer/ide",
      query: { level: 2, tag: ["a b", "x&y"] },
      hash: "output",
    }),
    "/gamer/ide?level=2&tag=a+b&tag=x%26y#output",
  );
  for (const href of [
    "/gamer/dashboard",
    "/gamer/ide-history",
    "https://example.com/gamer/ide",
    "//example.com/gamer/ide",
    { pathname: "/gamer/ide", host: "example.com" },
    null,
  ])
    assert.equal(runtimeDocumentHref(href), null);
});

test("both runtime entry documents send the isolation headers required by their browser runner", async () => {
  const headers = await nextConfig("phase-production-build").headers();
  for (const path of [
    "/gamer/ide",
    "/code-studio",
    "/c/:college/gamer/ide",
    "/c/:college/code-studio",
  ]) {
    const values = Object.fromEntries(
      headers
        .find((row) => row.source === path)
        .headers.map((row) => [row.key, row.value]),
    );
    assert.equal(values["Cross-Origin-Opener-Policy"], "same-origin");
    assert.equal(values["Cross-Origin-Embedder-Policy"], "credentialless");
  }
});

test("Code Lab links load HTML documents and programmatic navigation repairs non-isolated sessions", async () => {
  const bundle = await build({
    entryPoints: ["components/WorkspaceLink.js"],
    bundle: true,
    packages: "external",
    platform: "node",
    format: "cjs",
    write: false,
    alias: { "@": resolve(".") },
    loader: { ".js": "jsx" },
    jsx: "automatic",
  });
  let context = null,
    portal = null;
  const calls = [];
  const require = createRequire(import.meta.url);
  const NextLink = () => null;
  const router = {
    push: (...args) => calls.push(["push", ...args]),
    replace: (...args) => calls.push(["replace", ...args]),
    prefetch() {},
  };
  const mod = { exports: {} };
  new Function("require", "module", "exports", bundle.outputFiles[0].text)(
    (id) =>
      id === "react"
        ? {
            ...React,
            useContext: (key) =>
              key === mod.exports.CollegePortalContext ? portal : context,
          }
        : id === "next/link"
          ? NextLink
          : id === "next/navigation"
            ? { useRouter: () => router }
            : require(id),
    mod,
    mod.exports,
  );
  const Link = mod.exports.default,
    oldWindow = globalThis.window;
  try {
    const onClick = () => {};
    const entry = Link({
      href: "/gamer/ide?level=2",
      onClick,
      prefetch: false,
      target: "_blank",
      children: "Code Lab",
    });
    assert.equal(entry.type, "a");
    assert.equal(entry.props.href, "/gamer/ide?level=2");
    assert.equal(entry.props.onClick, onClick);
    assert.equal(entry.props.target, "_blank");
    assert.equal(entry.props.prefetch, undefined);
    assert.equal(Link({ href: "/gamer/team-room" }).type, NextLink);
    context = { collegeId: "college-one", cohortId: "alpha" };
    assert.equal(
      Link({ href: "/centre-command/dashboard" }).props.href,
      "/platform/colleges/college-one/workspace/alpha/dashboard",
    );
    const navigate = mod.exports.useWorkspaceRouter();
    globalThis.window = {
      crossOriginIsolated: false,
      location: {
        assign: (href) => calls.push(["document", href]),
        replace: (href) => calls.push(["document-replace", href]),
      },
    };
    navigate.push("/gamer/ide?level=1");
    navigate.replace("/code-studio?workspace=academy");
    navigate.push("/centre-command/dashboard");
    assert.deepEqual(calls.splice(0), [
      ["document", "/gamer/ide?level=1"],
      ["document-replace", "/code-studio?workspace=academy"],
      ["push", "/platform/colleges/college-one/workspace/alpha/dashboard"],
    ]);
    globalThis.window.crossOriginIsolated = true;
    navigate.push("/gamer/ide?level=2");
    assert.deepEqual(calls, [["push", "/gamer/ide?level=2"]]);
    calls.length = 0;
    context = null;
    portal = { slug: "chc", pathBased: true };
    const scoped = Link({ href: "/gamer/ide?level=1#output", children: "Lab" });
    assert.equal(scoped.type, "a");
    assert.equal(scoped.props.href, "/c/chc/gamer/ide?level=1#output");
    assert.equal(
      Link({ href: "/gamer/team-room" }).props.href,
      "/c/chc/gamer/team-room",
    );
    globalThis.window.crossOriginIsolated = false;
    mod.exports.useWorkspaceRouter().push("/gamer/ide?level=2");
    assert.deepEqual(calls, [["document", "/c/chc/gamer/ide?level=2"]]);
  } finally {
    globalThis.window = oldWindow;
  }
});
