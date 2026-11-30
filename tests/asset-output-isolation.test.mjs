import test from "node:test";
import assert from "node:assert/strict";
import { resolve, relative, isAbsolute } from "node:path";
import { PHASE_DEVELOPMENT_SERVER, PHASE_PRODUCTION_BUILD, PHASE_PRODUCTION_SERVER } from "next/constants.js";
import config from "../next.config.mjs";

test("development, preview and build outputs cannot erase one another's assets", () => {
  const previous = process.env.CODEWILD_BUILD_CHECK;
  try {
    const outputs = [];
    for (const verification of ["0", "1"]) {
      process.env.CODEWILD_BUILD_CHECK = verification;
      const development = config(PHASE_DEVELOPMENT_SERVER).distDir;
      const production = config(PHASE_PRODUCTION_BUILD).distDir;
      assert.equal(config(PHASE_PRODUCTION_SERVER).distDir, production);
      outputs.push(development, production);
    }
    assert.equal(new Set(outputs).size, 4);
    for (const parent of outputs) for (const child of outputs) {
      if (parent === child) continue;
      const path = relative(resolve(parent), resolve(child));
      assert.ok(path.startsWith("..") || isAbsolute(path), `${child} must not be inside ${parent}`);
    }
  } finally {
    if (previous === undefined) delete process.env.CODEWILD_BUILD_CHECK;
    else process.env.CODEWILD_BUILD_CHECK = previous;
  }
});
