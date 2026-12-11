import assert from 'node:assert/strict';
import { d05Status } from './programme-decision-status.mjs';
import { readFile, writeFile, readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';

const directory = 'artifacts/phase-nineteen-tuning';
const json = async path => JSON.parse(await readFile(path, 'utf8'));
const before = await json(`${directory}/before/19c-performance.json`);
const after = await json(`${directory}/after-final/19c-performance.json`);
const legacy = await json(`${directory}/after-legacy/19c-performance.json`);
for (const run of [before, after, legacy]) {
  assert.equal(run.completed, true);
  assert.equal(run.errorFree, true);
  assert.equal(run.protectedFixtureStateUnchanged, true);
  assert.deepEqual(run.stages.map(stage => stage.actors), [25, 50]);
}
const comparison = after.stages.map(stage => {
  const control = before.stages.find(value => value.actors === stage.actors);
  const endpoint = name => ({ before: control.endpoints[name], after: stage.endpoints[name] });
  return {
    actors: stage.actors,
    mixedP95ms: { before: control.p95ms, after: stage.p95ms },
    messageWrites: endpoint('message-write'), stateReads: endpoint('state-read'),
    stateByteReductionPercent: Math.round((1 - stage.endpoints['state-read'].totalBytes / control.endpoints['state-read'].totalBytes) * 1000) / 10,
    messageTransactions: { before: control.routeProfile['POST /api/messages'], after: stage.routeProfile['POST /api/messages'] },
    runtime: { before: control.runtime, after: stage.runtime },
    protectedFixtureStateUnchanged: stage.protectedFixtureStateUnchanged,
    unexpectedHttpResponses: stage.errors,
  };
});
const fingerprint = createHash('sha256');
async function hashTree(directory) {
  for (const item of (await readdir(directory, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))) {
    const path = `${directory}/${item.name}`;
    if (item.isDirectory()) await hashTree(path);
    else { fingerprint.update(path); fingerprint.update(await readFile(path)); }
  }
}
for (const path of ['app', 'lib', 'components']) await hashTree(path);
for (const path of ['package.json', 'package-lock.json', 'next.config.mjs']) {
  fingerprint.update(path); fingerprint.update(await readFile(path));
}
const verification = {};
for (const file of ['regressions.log', 'isolation-support.log', 'state-final.log', 'catalogue-regressions.log']) {
  const log = await readFile(`${directory}/${file}`, 'utf8');
  const count = key => Number(log.match(new RegExp(`# ${key} (\\d+)`))?.[1]);
  verification[file] = { tests: count('tests'), passed: count('pass'), failed: count('fail'), skipped: count('skipped') };
  assert.ok(verification[file].tests > 0); assert.equal(verification[file].failed, 0); assert.equal(verification[file].skipped, 0);
}
const browser = await json(`${directory}/browser-result.json`);
assert.equal(browser.passed, true);
const http = JSON.parse((await readFile(`${directory}/http.log`, 'utf8')).split(/\r?\n/).find(line => line.startsWith('{"checks"')));
assert.equal(http.passed, true);
const result = {
  recordedAt: new Date().toISOString(), syntheticOnly: true,
  build: {
    buildId: (await readFile('.next/BUILD_ID', 'utf8')).trim(),
    head: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8', windowsHide: true }).trim(),
    appSourceSha256: fingerprint.digest('hex'),
    workingTree: 'Pre-existing changes retained; HEAD alone does not identify this build',
    buildLog: 'build-final.log',
  },
  comparison, verification,
  performanceStatus: 'LOCAL_PERFORMANCE_FINDING',
  sameBuildFullResponseDiagnostic: legacy.stages.map(stage => ({ actors: stage.actors, mixedP95ms: stage.p95ms, stateReads: stage.endpoints['state-read'], messageWrites: stage.endpoints['message-write'], runtime: stage.runtime, protectedFixtureStateUnchanged: stage.protectedFixtureStateUnchanged, errors: stage.errors })),
  verificationCountsOverlap: true, browser, http,
  intermediateRun: 'after/19c-performance.json',
  limitations: 'Local instrumented HTTP and emulated browsers only; timings vary between runs. State bandwidth reduction does not establish state latency improvement or deployed capacity.',
  unrunActorCounts: [100], externalServiceAcceptance: 'BLOCKED', d05: after.d05, currentD05: d05Status,
  deploymentOrLiveDataChanged: false,
};
await writeFile(`${directory}/comparison.json`, JSON.stringify(result, null, 2));
console.log(JSON.stringify(comparison.map(({ actors, mixedP95ms, messageWrites, stateReads, stateByteReductionPercent }) => ({ actors, mixedP95ms, messageP95ms: { before: messageWrites.before.p95ms, after: messageWrites.after.p95ms }, stateP95ms: { before: stateReads.before.p95ms, after: stateReads.after.p95ms }, stateByteReductionPercent }))));
