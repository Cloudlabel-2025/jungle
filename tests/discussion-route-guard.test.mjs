import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { build } from "esbuild";
import mongoose from "mongoose";
import { connect, models } from "../lib/db.js";
import { signToken } from "../lib/session-token.js";

test(
  "collegeRoute rejects restricted sessions before learner/staff handlers, including legacy mode",
  { skip: !process.env.TEST_MONGODB_URI, timeout: 60000 },
  async () => {
    const saved = {
      tenancy: process.env.TENANCY_ENABLED,
      uri: process.env.MONGODB_URI,
      secret: process.env.SESSION_SECRET,
    };
    const key = `discussionGuard${Date.now()}`;
    const uri = new URL(process.env.TEST_MONGODB_URI);
    uri.pathname = `/discussion_guard_${Date.now()}`;
    process.env.TENANCY_ENABLED = "false";
    process.env.MONGODB_URI = uri.toString();
    process.env.SESSION_SECRET =
      "isolated-discussion-route-test-secret-123456789";
    await connect();
    try {
      await models.User.create({
        _id: "lecturer",
        name: "Lecturer",
        email: "lecturer@example.invalid",
        role: "DISCUSSION_ONLY",
        cohortId: "alpha",
        rewardVersion: 2,
      });
      globalThis[key] = { session: signToken("lecturer", null, 1) };
      const bundle = await build({
        entryPoints: ["lib/college-request.js"],
        bundle: true,
        packages: "external",
        platform: "node",
        format: "cjs",
        write: false,
        plugins: [
          {
            name: "request-context",
            setup(b) {
              b.onResolve({ filter: /^next\/headers$/ }, () => ({
                path: "headers",
                namespace: "guard-context",
              }));
              b.onLoad({ filter: /.*/, namespace: "guard-context" }, () => ({
                contents: `export async function cookies(){return {get(name){return name==='codewild_session'?{value:globalThis[${JSON.stringify(key)}].session}:undefined;}}} export async function headers(){return new Headers();}`,
              }));
            },
          },
        ],
      });
      const module = { exports: {} };
      new Function("require", "module", "exports", bundle.outputFiles[0].text)(
        createRequire(import.meta.url),
        module,
        module.exports,
      );
      let calls = 0;
      const wrapped = module.exports.collegeRoute(async () => {
        calls++;
        return Response.json({ ok: true });
      });
      for (const path of [
        "state",
        "pilot/source",
        "question-quest",
        "college-management/accounts",
        "team-lab",
        "day1/draft",
      ]) {
        const response = await wrapped(
          new Request(`http://localhost/api/${path}`, {
            method: "POST",
            body: JSON.stringify({ role: "CENTRE_COMMAND" }),
          }),
        );
        assert.equal(response.status, 403, path);
      }
      assert.equal(calls, 0);
      assert.equal(
        (await wrapped(new Request("http://localhost/api/messages"))).status,
        200,
      );
      assert.equal(
        (await wrapped(new Request("http://localhost/api/group-discussion")))
          .status,
        200,
      );
      assert.equal(
        (
          await wrapped(
            new Request("http://localhost/api/group-discussion", {
              method: "POST",
              body: "{}",
            }),
          )
        ).status,
        403,
      );
      assert.equal(calls, 2);
    } finally {
      delete globalThis[key];
      await mongoose.connection.dropDatabase();
      await mongoose.disconnect();
      for (const [name, value] of [
        ["TENANCY_ENABLED", saved.tenancy],
        ["MONGODB_URI", saved.uri],
        ["SESSION_SECRET", saved.secret],
      ]) {
        if (value === undefined) delete process.env[name];
        else process.env[name] = value;
      }
    }
  },
);
