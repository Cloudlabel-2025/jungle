import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { foundationAppRuntimeFiles } from '../lib/foundation-runtime-preview.js';
import { runtimeErrorOutput } from '../lib/foundation-runtime-status.js';

test('neutral runtime shell styling never changes saved source, tests or task preview documents',()=>{
 const files={'public/assignment.json':'{}','public/learning-client.js':'old client','public/index.html':'<html><head></head><body><div id="learning-output"></div></body></html>','public/styles.css':'body{background:pink}','public/missions/frontend/task.html':'<main style="background:orange">My design</main>','test/learning.test.js':'keep this test'};
 const before=JSON.stringify(files), mounted=foundationAppRuntimeFiles(files);
 assert.equal(JSON.stringify(files),before);
 assert.match(mounted['public/index.html'],/data-runtime-shell/);
 for(const path of ['public/styles.css','public/missions/frontend/task.html','test/learning.test.js']) assert.equal(mounted[path],files[path]);
 assert.match(mounted['public/learning-client.js'],/background:#f6f8fa;color:#24292f/);
 assert.doesNotMatch(mounted['public/index.html'],/#0c211b/);
});

async function preview(respond) {
  const elements = [], windowHandlers = {}, calls = [];
  function element(tag) {
    const node = { tag, textContent: '', style: {}, attributes: {}, handlers: {}, children: [],
      setAttribute(name,value) { this.attributes[name] = value; },
      append(...nodes) { this.children.push(...nodes); }, after(node) { this.children.push(node); },
      addEventListener(name,handler) { this.handlers[name] = handler; } };
    elements.push(node);return node;
  }
  const host = element('host'), title = element('title'), goal = element('goal');
  const task = { id: 'express-middleware', title: 'Guard a route with middleware', goal: 'Require an owner', role: 'BACKEND', kind: 'express', request: { method: 'GET', path: '/case' } };
  const files = { 'public/assignment.json': JSON.stringify(task), 'public/learning-client.js': 'supplied old UI',
    'server/missions/backend/express-middleware.js': "router.use((req,res,next)=>{return\n res.status(400).json({error:'Owner required'});});" };
  const original = JSON.stringify(files), mounted = foundationAppRuntimeFiles(files);
  const context = vm.createContext({
    document: { querySelector: selector => ({ '#learning-output': host, '#learning-title': title, '#learning-goal': goal }[selector]), createElement: element },
    window: { addEventListener: (name,fn) => { windowHandlers[name] = fn; } },
    AbortController, setTimeout: fn => setTimeout(fn, 5), clearTimeout,
    fetch: async (path,options) => {
      if (path === '/assignment.json') return { json: async () => task };
      calls.push({ path, options });return respond(path,options);
    },
  });
  await new vm.Script('(async()=>{'+mounted['public/learning-client.js']+'})()').runInContext(context,{timeout:1000});
  assert.equal(JSON.stringify(files),original,'runtime observation must not rewrite saved student files');
  return { output: elements.find(node => node.tag === 'pre'), elements, windowHandlers, calls };
}

test('Run app displays the real HTTP validation response immediately and can try the supplied owner', async () => {
  const screen = await preview(async (_path,options) => {
    const owner = options.headers['x-owner-id'];
    return { status: owner ? 200 : 400, statusText: owner ? 'OK' : 'Bad Request', ok: Boolean(owner), text: async () => JSON.stringify(owner ? {ok:true} : {error:'Owner required'}) };
  });
  assert.match(screen.output.textContent,/HTTP 400 Bad Request/);
  assert.match(screen.output.textContent,/"error": "Owner required"/);
  assert.equal(screen.output.attributes.role,'alert');
  await screen.elements.find(node=>node.textContent==='Try with owner header').handlers.click();
  assert.match(screen.output.textContent,/HTTP 200 OK/);
  assert.match(screen.output.textContent,/"ok": true/);
  assert.equal(screen.output.attributes.role,'status');
  assert.equal(screen.calls.length,2);
});

test('a route that never answers displays the actual timeout in the app output', async () => {
  const screen = await preview((_path,options) => new Promise((_resolve,reject) => {
    options.signal.addEventListener('abort',()=>reject(Object.assign(Error('aborted'),{name:'AbortError'})),{once:true});
  }));
  assert.match(screen.output.textContent,/Request timed out after 4 seconds/);
  assert.match(screen.output.textContent,/express-middleware\.js: return is on a separate line/);
  assert.doesNotMatch(screen.output.textContent,/HTTP 400/);
  assert.equal(screen.output.attributes.role,'alert');
  assert.equal(screen.elements.find(node=>node.textContent==='Try the scenario').disabled,false);
});

test('browser exceptions appear in the actual output and the test console keeps the real error trace', async () => {
  const screen = await preview(async()=>({status:422,statusText:'Unprocessable Content',ok:false,text:async()=>'{"error":"Invalid quantity"}'}));
  assert.match(screen.output.textContent,/HTTP 422.*\n.*Invalid quantity/s);
  screen.windowHandlers.error({error:new TypeError('res.Json is not a function')});
  assert.match(screen.output.textContent,/Application error\nTypeError: res.Json is not a function/);
  const trace=runtimeErrorOutput('✔ some passing test\n✖ failing tests:\n✖ middleware\nError: No HTTP response within 4 seconds\n at runtimeFetch (test.js:17:13)');
  assert.match(trace,/Error: No HTTP response/);
  assert.doesNotMatch(trace,/some passing test/);
});
