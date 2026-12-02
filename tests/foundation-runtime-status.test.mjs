import test from 'node:test';
import assert from 'node:assert/strict';
import { runtimeFailure, runtimeTestSummary } from '../lib/foundation-runtime-status.js';
const file = 'server/missions/backend/express-middleware.js';
const files = { [file]: "router.use((req,res,next)=>{if(!req.get('owner')){return\n res.status(400).json({error:'Owner required'});}next();});" };
const output = `✖ express-middleware: Guard a route with middleware (4039.120001ms)
✖ express-middleware: owner header reaches the protected route (4034.264999ms)
ℹ tests 32
ℹ pass 29
ℹ fail 2
ℹ skipped 1
✖ failing tests:
test at test/learning.test.js:23:22
✖ express-middleware: Guard a route with middleware (4039.120001ms)
  Error: No HTTP response within 4 seconds for http://127.0.0.1:55854/api/mission/express-middleware/case.
test at test/learning.test.js:23:22
✖ express-middleware: owner header reaches the protected route (4034.264999ms)
  Error: No HTTP response within 4 seconds for http://127.0.0.1:55854/api/mission/express-middleware/case.
`;
test('browser reporter totals and middleware failures produce one actionable code card', () => {
  assert.deepEqual(runtimeTestSummary(output), { total: 32, passed: 29, failed: 2 });
  const failure = runtimeFailure(output, { files });
  assert.equal(failure.kind, 'code');
  assert.equal(failure.title, 'Tests found code errors');
  assert.equal(failure.diagnostics.length, 1);
  assert.equal(failure.diagnostics[0].file, file);
  assert.match(failure.diagnostics[0].message, /return.*separate line/);
  assert.match(failure.diagnostics[0].fix, /return.*same line/);
  assert.equal(failure.diagnostics[0].tests.length, 2);
});
test('TAP assertions and syntax errors remain code failures with the actual error', () => {
  const log = `not ok 2 - express-middleware: owner header reaches the protected route\n  error: 'A supplied x-owner-id must pass the middleware'\n# tests 2\n# pass 1\n# fail 1`;
  const failure = runtimeFailure(log, { files: { [file]: "router.use((req,res,next)=>next());" } });
  assert.equal(failure.kind, 'code');
  assert.match(failure.diagnostics[0].fix, /x-owner-id/);
  const syntax = runtimeFailure(`file:///home/private-investigation/server/app.js:2\nSyntaxError: Unexpected token '}'`, { mode: 'app', phase: 'starting', files: { 'server/app.js': 'broken' } });
  assert.equal(syntax.kind, 'code');
  assert.equal(syntax.diagnostics[0].file, 'server/app.js');
  assert.match(syntax.diagnostics[0].message, /SyntaxError: Unexpected token/);
});
test('startup and installation failures do not tell the player to repair their code', () => {
  for (const phase of ['preparing', 'installing']) {
    const failure = runtimeFailure(output, { phase, files, message: 'Package registry connection failed.' });
    assert.equal(failure.kind, 'environment');
    assert.equal(failure.message, 'Package registry connection failed.');
    assert.deepEqual(failure.diagnostics, []);
  }
});
