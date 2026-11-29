import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import { patchVisionRuntimeLog } from "../scripts/vision-runtime-log.mjs";

test("both shipped vision loaders route only the CPU startup notice to info", async () => {
  for (const file of [
    "vision_wasm_internal.js",
    "vision_wasm_module_internal.js",
  ]) {
    const source = await readFile(
      `node_modules/@mediapipe/tasks-vision/wasm/${file}`,
      "utf8",
    );
    const patched = patchVisionRuntimeLog(source);
    const logger = patched.match(
      /var err = function visionRuntimeError[\s\S]*?\n};/,
    )?.[0];
    assert.ok(logger, `${file} contains the local logging adapter`);
    const info = [],
      errors = [],
      console = {
        info: (...args) => info.push(args),
        error: (...args) => errors.push(args),
      };
    const originalError = console.error;
    const context = vm.createContext({ console });
    vm.runInContext(logger, context);
    const notice = "INFO: Created TensorFlow Lite XNNPACK delegate for CPU.";
    context.err(notice);
    context.err("ERROR: Face model inference failed.");
    context.err("WARNING: Vision input is invalid.");
    context.err(new Error("Canvas was lost."));
    context.err("INFO: A different runtime message.");
    context.err(notice, "additional error context");
    assert.deepEqual(info, [[notice]]);
    assert.equal(
      errors.length,
      5,
      "all other stderr messages retain error reporting",
    );
    assert.equal(errors[2][0].message, "Canvas was lost.");
    assert.equal(
      console.error,
      originalError,
      "global console.error is not replaced",
    );
  }
});

test("upstream logger changes fail preparation instead of silently dropping error reporting", () => {
  assert.throws(
    () => patchVisionRuntimeLog("an incompatible vision loader"),
    /logger changed/,
  );
});
