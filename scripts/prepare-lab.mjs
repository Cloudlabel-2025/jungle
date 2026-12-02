import { build } from "esbuild";
import { mkdir, cp, readFile, writeFile } from "node:fs/promises";
import { patchVisionRuntimeLog } from "./vision-runtime-log.mjs";
await mkdir("public/vendor/face", { recursive: true });
await cp("node_modules/@mediapipe/tasks-vision/wasm", "public/vendor/face/wasm", { recursive: true });
for (const file of ["vision_wasm_internal.js", "vision_wasm_module_internal.js"]) {
  const path = `public/vendor/face/wasm/${file}`;
  await writeFile(path, patchVisionRuntimeLog(await readFile(path, "utf8")));
}
await mkdir("public/vendor", { recursive: true });
await build({
  stdin: {
    contents: `import React from 'react'; import {createRoot} from 'react-dom/client'; window.React=React; window.createRoot=createRoot;`,
    resolveDir: process.cwd(),
  },
  bundle: true,
  minify: true,
  define: { "process.env.NODE_ENV": '"production"' },
  outfile: "public/vendor/lab-runtime.js",
  format: "iife",
  platform: "browser",
  legalComments: "eof",
});
console.log("Isolated React runtime bundled locally.");
await build({
  entryPoints: ["scripts/local-code-sync.mjs"],
  outfile: "public/vendor/local-code-sync.mjs",
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node22",
  legalComments: "eof",
});
console.log("Project-only local sync runner bundled.");
await build({
  entryPoints: ["lib/foundation-markup-checks.js"],
  outfile: "public/vendor/foundation-markup-checks.mjs",
  banner: { js: "import {createRequire} from 'node:module';const require=createRequire(import.meta.url);" },
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node18",
  legalComments: "eof",
});
console.log("Shared foundation markup checks bundled for the private runner.");
await build({
  entryPoints: ["lib/foundation-runtime-checker.js"],
  outfile: "public/vendor/foundation-runtime-checker.mjs",
  banner: { js: "import {createRequire} from 'node:module';const require=createRequire(import.meta.url);" },
  bundle: true,
  external: ["quickjs-emscripten"],
  platform: "node",
  format: "esm",
  target: "node18",
  minify: true,
  legalComments: "eof",
});
console.log("Shared foundation behaviour and integrity checks bundled for the private runner.");
