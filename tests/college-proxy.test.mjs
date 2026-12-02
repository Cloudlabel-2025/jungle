import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { createRequire } from "node:module";
import {signToken} from '../lib/session-token.js';
const require = createRequire(import.meta.url);
const { NextRequest } = require("next/server");
const output = await build({ entryPoints: ["proxy.js"], bundle: true, write: false, platform: "node", format: "cjs", packages: "external" });
const compiled = { exports: {} };
new Function("require", "module", "exports", output.outputFiles[0].text)(require, compiled, compiled.exports);
const { proxy } = compiled.exports;
const keys = ["TENANCY_ENABLED", "COLLEGE_ROOT_DOMAIN", "ROOT_DOMAIN", "__NEXT_NO_MIDDLEWARE_URL_NORMALIZE"];
const saved = Object.fromEntries(keys.map(key => [key, process.env[key]]));
before(() => Object.assign(process.env, { TENANCY_ENABLED: "true", COLLEGE_ROOT_DOMAIN: "", ROOT_DOMAIN: "", __NEXT_NO_MIDDLEWARE_URL_NORMALIZE: "1" }));
after(() => { for (const key of keys) saved[key] === undefined ? delete process.env[key] : process.env[key] = saved[key]; });

for (const origin of ["http://127.0.0.1:3000", "http://localhost:3000", "https://app.vercel.app"]) {
  for (const [path, target] of [["/c/college-for-test", "/gamer/dashboard"], ["/c/college-for-test/recover", "/recover"]]) {
    test(`college entry rewrite stays internal: ${origin}${path}`, () => {
      const host = origin.startsWith("http:") ? "college-for-test.localhost:3000" : "app.vercel.app";
      const response = proxy(new NextRequest(`${origin}${path}?next=dashboard`, { headers: { host, "x-vow-college-entry": "spoofed" } }));
      assert.equal(response.headers.get("x-middleware-rewrite"), `${origin}${target}?next=dashboard`);
      assert.equal(response.headers.get("x-middleware-request-host"), host);
      assert.equal(response.headers.get("x-middleware-request-x-vow-college-entry"), "college-for-test");
      assert.equal(response.headers.get("cache-control"), "private, no-store");
      assert.match(response.headers.get("set-cookie"), /vow_college_entry=college-for-test/);
    });
  }
}

test("direct college pages remain internal and mismatched college paths are rejected", () => {
  const request = path => new NextRequest(`http://127.0.0.1:3000${path}`, { headers: { host: "college-for-test.localhost:3000", "x-vow-college-entry": "spoofed" } });
  const page = proxy(request("/gamer/dashboard"));
  assert.equal(page.headers.get("x-middleware-next"), "1");
  assert.equal(page.headers.get("x-middleware-rewrite"), null);
  assert.equal(page.headers.get("x-middleware-request-x-vow-college-entry"), "college-for-test");
  assert.equal(proxy(request("/c/other-college")).status, 404);
  assert.equal(proxy(request("/api/platform/colleges")).status, 403);
  assert.equal(proxy(request("/platform")).headers.get("location"), "http://localhost:3000/platform");
});

test("CMS college pages stay native while APIs carry authenticated college context",()=>{
  const page=proxy(new NextRequest("http://127.0.0.1:3000/platform/colleges/college-a/workspace/winter/attendance",{headers:{"x-vow-cc-college":"forged"}}));
  assert.equal(page.headers.get("x-middleware-next"),"1");
  assert.equal(page.headers.get("x-middleware-rewrite"),null);
  assert.equal(page.headers.get("x-middleware-request-x-vow-cc-college"),"college-a");
  assert.equal(page.headers.get("x-middleware-request-x-vow-cc-cohort"),"winter");
  const api=proxy(new NextRequest("http://127.0.0.1:3000/api/cc-workspace/college-a/winter/auth/me"));
  assert.equal(api.headers.get("x-middleware-rewrite"),"http://127.0.0.1:3000/api/auth/me");
  const normal=proxy(new NextRequest("http://127.0.0.1:3000/api/auth/me",{headers:{"x-vow-cc-college":"forged","x-vow-cc-cohort":"winter"}}));
  assert.equal(normal.headers.get("x-middleware-request-x-vow-cc-college"),null);
});

test('hosted root retains college context and never caches a per-session redirect',()=>{
  const origin='https://app.vercel.app';
  const root=cookie=>proxy(new NextRequest(origin+'/',{headers:{host:'app.vercel.app',cookie}}));
  const remembered=root('vow_college_entry=chc');
  assert.equal(remembered.headers.get('location'),origin+'/c/chc');
  assert.equal(remembered.headers.get('cache-control'),'private, no-store');
  const token=signToken('player',{_id:'college-b',accessRevision:1});
  assert.equal(root(`vow_college_entry=college-a; codewild_session=${token}`).headers.get('location'),origin+'/gamer/dashboard','signed college wins over a last-entry cookie from another tab');
  assert.equal(root('codewild_session=expired; vow_college_entry=chc').headers.get('location'),origin+'/c/chc');
  assert.equal(root('vow_college_entry=../../platform').headers.get('location'),origin+'/platform');
  assert.equal(root('').headers.get('location'),origin+'/platform','fresh central visits still open CMS');
  const cms=proxy(new NextRequest(origin+'/platform',{headers:{host:'app.vercel.app',cookie:'vow_college_entry=chc'}}));
  assert.equal(cms.headers.get('x-middleware-next'),'1','explicit CMS navigation is unchanged');
});
