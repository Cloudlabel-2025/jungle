import test from "node:test";
import assert from "node:assert/strict";
import {build} from "esbuild";
import {fileURLToPath} from "node:url";
import {cmsNeedsSnapshot,createCmsStateLoader} from "../lib/cms-state-loader.js";
import {platformWorkspaceOptions} from "../lib/platform-client.js";
const tick=()=>new Promise(resolve=>setImmediate(resolve));

test("standalone CMS tools skip the game snapshot and its player runtime",async()=>{
  for(const screen of ["college-management","attendance","calendar","ide","monitor","messages"])assert.equal(cmsNeedsSnapshot(screen),false);
  for(const screen of ["dashboard","setup","notifications","week-one-results"])assert.equal(cmsNeedsSnapshot(screen),true);
  const result=await build({entryPoints:["components/CmsCollegeWorkspace.js"],bundle:true,write:false,metafile:true,platform:"browser",format:"esm",packages:"external",jsx:"automatic",loader:{".js":"jsx"},alias:{"@":fileURLToPath(new URL("../",import.meta.url))},logLevel:"silent"});
  for(const path of Object.keys(result.metafile.inputs))assert.doesNotMatch(path,/(?:^|\/)(?:Arena|AvatarStudio|GameLoadingScreen|SkyFlightMap)\.js$/);
});

test("CMS refresh coalesces reads, ignores replaced responses and cancels on college exit",async()=>{
  const requests=[],painted=[],errors=[];let time=100;
  const loader=createCmsStateLoader({now:()=>time,load:signal=>new Promise((resolve,reject)=>requests.push({signal,resolve,reject})),onData:data=>painted.push(data),onError:error=>errors.push(error)});
  const first=loader.refresh();assert.equal(loader.refresh(),first);await tick();assert.equal(requests.length,1);
  const forced=loader.refresh(true);await tick();assert.equal(requests[0].signal.aborted,true);
  requests[0].resolve({college:"old"});requests[1].resolve({college:"current"});await Promise.all([first,forced]);
  assert.deepEqual(painted,[{college:"current"}]);await loader.refresh();assert.equal(requests.length,2,"fresh visibility events do not refetch immediately");
  time+=11000;const last=loader.refresh();await tick();loader.cancel();requests[2].resolve({college:"unmounted"});await last;assert.equal(painted.length,1);assert.equal(errors.length,0);
});

test("failed CMS reads can retry instead of leaving a permanent loading state",async()=>{
  let count=0;const painted=[],errors=[];
  const loader=createCmsStateLoader({load:()=>{if(++count===1)throw Error("Transient failure");return {ok:true};},onData:data=>painted.push(data),onError:error=>errors.push(error.message)});
  await loader.refresh();await loader.refresh(true);assert.deepEqual(errors,["Transient failure"]);assert.deepEqual(painted,[{ok:true}]);loader.cancel();
});

test("college selector and CMS page share one concurrent options request without sharing cancellation",async()=>{
  const original=globalThis.fetch;let calls=0,resolve;
  globalThis.fetch=async()=>{calls++;return new Promise(done=>resolve=()=>done(new Response(JSON.stringify({cohorts:[{id:"alpha"}]}),{status:200})));};
  try {
    const controller=new AbortController();const first=platformWorkspaceOptions("test-campus",{signal:controller.signal});const cancelled=assert.rejects(first,error=>error.name==="AbortError");
    const second=platformWorkspaceOptions("test-campus");controller.abort();assert.equal(calls,1);resolve();await cancelled;assert.equal((await second).cohorts[0].id,"alpha");
    const fresh=platformWorkspaceOptions("test-campus");assert.equal(calls,2,"settled options are not retained across requests or account changes");resolve();await fresh;
  }finally{globalThis.fetch=original;}
});
