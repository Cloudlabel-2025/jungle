import test from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { createRequire } from "node:module";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { checkInvestigation } from "../lib/academy-puzzles.js";
import {
  foundationReference,
  foundationFiles,
  checkFoundation,
} from "../lib/academy-foundation-project.js";
async function load() {
  const result = await build({
    entryPoints: ["components/CodeFieldErrors.js"],
    bundle: true,
    packages: "external",
    platform: "node",
    format: "cjs",
    write: false,
    loader: { ".js": "jsx" },
    jsx: "automatic",
  });
  const module = { exports: {} };
  new Function("require", "module", "exports", result.outputFiles[0].text)(
    createRequire(import.meta.url),
    module,
    module.exports,
  );
  return module.exports;
}
test("HTML feedback identifies the affected control and renders beside its source field", async () => {
  const result = checkInvestigation(
    { slot: 4 },
    '<section class="camp"><h1>Trail camp</h1><label for="resource-4">Resource URL</label><input id="resource-4" name="url"><button type="button">Join Trail camp</button><output aria-live="polite">Ready to explore</output></section>',
  );
  const { default: Errors, codeCheckErrors } = await load();
  const errors = codeCheckErrors(result.checks);
  assert.deepEqual(
    errors.map((error) => error.field),
    ["Supporting paragraph", "Resource URL input"],
  );
  assert.ok(errors.every((error) => error.file === "camp.html"));
  const inputError = errors.find(
    (error) => error.field === "Resource URL input",
  );
  assert.match(inputError.details.found, /defaults to text/);
  assert.match(inputError.details.found, /required: missing/);
  assert.match(inputError.details.why, /name only names submitted data/);
  const html = renderToStaticMarkup(
    React.createElement(Errors, {
      checks: result.checks,
      file: "camp.html",
      id: "code-errors",
    }),
  );
  assert.match(html, /id="code-errors"/);
  assert.match(html, /Resource URL input/);
  assert.match(html, /Supporting paragraph/);
  assert.match(html, /How to fix/);
  assert.match(html, /Why this matters/);
  assert.ok(
    !html.includes("Camp heading"),
    "Passed checks are not repeated as errors",
  );
});
test("multi-file failures are attached only to the affected files and other file buttons select the relevant editor", async () => {
  const work = {
    slot: 0,
    level: 1,
    taskIndex: 0,
    originalUserId: "learner",
    seed: "field-errors",
    missionRole: "BACKEND",
  };
  const broken = foundationFiles(work),
    reference = foundationReference(work).files;
  const result = checkFoundation(work, broken),
    { default: Errors, codeCheckErrors } = await load();
  const errors = codeCheckErrors(result.checks);
  assert.ok(errors.length);
  assert.ok(
    errors.every((error) => broken[error.file] !== reference[error.file]),
  );
  const selected = [];
  const element = Errors({
    checks: result.checks,
    file: "public/index.html",
    id: "file-errors",
    onSelectFile: (path) => selected.push(path),
  });
  const links = element.props.children[1].props.children[1];
  links[0].props.onClick();
  assert.ok(errors.some((error) => error.file === selected[0]));
  const html = renderToStaticMarkup(element);
  assert.ok(html.includes("Other files needing attention"));
  assert.ok(!html.includes("This file could not"));
  assert.equal(Errors({ checks: [{ passed: true }], file: "camp.html" }), null);
});
