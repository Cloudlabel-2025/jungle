// Verify the approved existing rubric using only disposable local fixtures.
import assert from 'node:assert/strict';
import { mkdir, writeFile, readFile, readdir } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import decisions from '../docs/programme-policy/decision-status.json' with { type: 'json' };
import { frozenRubric, defaultSetup } from '../lib/day-one-rules.js';
import { disposableReplica, fixtureEnvironment } from './phase-nineteen-fixtures.mjs';
import { localBuildIdentity } from './local-build-identity.mjs';
const directory = process.argv.find(value=>value.startsWith('--evidence='))?.slice(11)||'artifacts/d05-approval';
await mkdir(`${directory}/guard`, { recursive: true });
assert.equal(decisions.D05.status, 'APPROVED');
assert.deepEqual(decisions.D05.criteria, frozenRubric);
assert.equal(frozenRubric.reduce((sum, criterion) => sum + criterion.max, 0), decisions.D05.maximum);
assert.equal(defaultSetup().rubricVersion, decisions.D05.rubricVersion);
assert.equal(decisions.externalChecks, 'BLOCKED');
const previous = JSON.parse(await readFile('artifacts/phase-twenty/summary.json', 'utf8'));
const identity = await localBuildIdentity();
// Later authorized application work can change the build without changing D05.
// The criteria/version checks above remain mandatory on every verification.
const applicationUnchangedSincePhase20 = JSON.stringify(identity) === JSON.stringify(previous.build);
const files = ['day-one-rules', 'scheduled-baseline', 'state-read-freshness'].map(name => `tests/${name}.test.mjs`);
for (const file of files) await readFile(file);
const replica = await disposableReplica();
try {
  const env = fixtureEnvironment(replica, 'p19_d05_approval');
  env.TEST_MONGODB_URI = env.MONGODB_URI;
  env.P20_GUARD_DIRECTORY = resolve(`${directory}/guard`);
  env.NODE_OPTIONS = `--import=${pathToFileURL(resolve('scripts/phase-twenty-offline.mjs')).href}`;
  const child = spawn(process.execPath, ['--test', '--test-concurrency=2', ...files], { env, windowsHide: true });
  let output = '';
  child.stdout.on('data', data => { output += data; });
  child.stderr.on('data', data => { output += data; });
  const code = await new Promise((done, reject) => { child.once('error', reject); child.once('exit', done); });
  await writeFile(`${directory}/regressions.tap`, output);
  const guards = await Promise.all((await readdir(`${directory}/guard`)).map(async file => JSON.parse(await readFile(`${directory}/guard/${file}`, 'utf8'))));
  const tests = Object.fromEntries(['tests', 'pass', 'fail', 'skipped'].map(key => [key, Number(output.match(new RegExp(`# ${key} (\\d+)`))?.[1] ?? -1)]));
  const evidence = { d05: decisions.D05.status, rubricVersion: defaultSetup().rubricVersion, maximum: decisions.D05.maximum,
    exitCode: code, ...tests, externalChecks: 'BLOCKED', blockedExternalAttempts: guards.reduce((sum, guard) => sum + guard.blockedExternalAttempts, 0),
    disposableFixturesOnly: true, liveDataWritten: false, migrationPerformed: false, identity, applicationUnchangedSincePhase20, previousEvidence: 'artifacts/phase-twenty/summary.json',
    recordedAt: new Date().toISOString() };
  await writeFile(`${directory}/verification.json`, JSON.stringify(evidence, null, 2) + '\n');
  console.log(JSON.stringify(evidence));
  assert.equal(code, 0, output);
  assert.ok(tests.pass > 0);
  assert.equal(tests.fail, 0);
  assert.equal(tests.skipped, 0);
  assert.equal(evidence.blockedExternalAttempts, 0);
} finally { await replica.stop(); }
