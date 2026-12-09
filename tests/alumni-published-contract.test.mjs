import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { resolve, dirname, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { spawn } from "node:child_process";
import { alumniStarter } from "../lib/alumni-starter.js";

test(
  "published learner HTTP tests pass over real HTTP and detect a broken registration contract",
  { timeout: 60000 },
  async (t) => {
    const parent = resolve(".data");
    await mkdir(parent, { recursive: true });
    const folder = await mkdtemp(resolve(parent, "alumni-contract-"));
    t.after(async () => {
      if (!resolve(folder).startsWith(parent + sep))
        throw Error("Unsafe fixture cleanup");
      await rm(folder, { recursive: true, force: true });
    });
    const files = alumniStarter(),
      fixture = pathToFileURL(
        resolve("tests/fixtures/alumni-contract-reference.mjs"),
      ).href;
    for (const [path, source] of Object.entries(files)) {
      await mkdir(dirname(resolve(folder, path)), { recursive: true });
      await writeFile(resolve(folder, path), source);
    }
    await writeFile(
      resolve(folder, "server/app.js"),
      `export {createApp} from ${JSON.stringify(fixture)};`,
    );
    await writeFile(
      resolve(folder, "server/services/session.js"),
      `export {hashPassword} from ${JSON.stringify(fixture)};`,
    );
    await writeFile(
      resolve(folder, "server/repository/accounts.js"),
      `export {createRepository} from ${JSON.stringify(fixture)};`,
    );
    const childEnv = { ...process.env };
    // Reuse the suite's pinned binary instead of downloading a new default.
    childEnv.MONGOMS_VERSION = "7.0.24";
    delete childEnv.NODE_TEST_CONTEXT;
    async function run(path) {
      return new Promise((resolveResult, reject) => {
        let output = "";
        const child = spawn(process.execPath, ["--test", path], {
          cwd: folder,
          windowsHide: true,
          env: childEnv,
        });
        child.stdout.on("data", (b) => (output += b));
        child.stderr.on("data", (b) => (output += b));
        child.once("error", reject);
        child.once("exit", (code) => resolveResult({ code, output }));
      });
    }
    let result = await run("course-tests/onboarding.test.js");
    assert.equal(result.code, 0, result.output);
    await writeFile(
      resolve(folder, "server/app.js"),
      `import {createServer} from 'node:http';export async function createApp(){return {listen:(port,host)=>createServer((req,res)=>{res.writeHead(200,{'content-type':'application/json'});res.end('{}');}).listen(port,host)}};`,
    );
    result = await run("course-tests/onboarding.test.js");
    assert.notEqual(result.code, 0, result.output);
    assert.match(result.output, /Registration must return 201/);
    if (process.env.TEST_MONGODB_URI) {
      result = await run("course-tests/persistence.test.js");
      assert.equal(result.code, 0, result.output);
    }
  },
);
