import assert from 'node:assert/strict';
import { d05Status } from './programme-decision-status.mjs';
import { readFile, writeFile, readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';

const directory = 'artifacts/phase-nineteen-state-tuning';
const json = async path => JSON.parse(await readFile(path, 'utf8'));
const before = await json(`${directory}/before/19c-performance.json`);
const after = await json(`${directory}/after-final/19c-performance.json`);
for (const run of [before, after]) {
  assert.equal(run.completed, true); assert.equal(run.errorFree, true);
  assert.equal(run.protectedFixtureStateUnchanged, true);
  assert.deepEqual(run.stages.map(stage => stage.actors), [25, 50]);
}
const comparison = after.stages.map(stage => {
  const control = before.stages.find(value => value.actors === stage.actors);
  return { actors: stage.actors,
    stateP95ms: { before: control.endpoints['state-read'].p95ms, after: stage.endpoints['state-read'].p95ms },
    mixedP95ms: { before: control.p95ms, after: stage.p95ms },
    messageP95ms: { before: control.endpoints['message-write'].p95ms, after: stage.endpoints['message-write'].p95ms },
    runtime: { before: control.runtime, after: stage.runtime },
    stateRouteProfile: { before: control.routeProfile['GET /api/state'], after: stage.routeProfile['GET /api/state'] },
    stateResponses: stage.endpoints['state-read'],
    protectedFixtureStateUnchanged: stage.protectedFixtureStateUnchanged, errors: stage.errors,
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
for (const path of ['package.json', 'package-lock.json', 'next.config.mjs']) { fingerprint.update(path); fingerprint.update(await readFile(path)); }
const verification = {};
for (const file of ['regressions.log', 'freshness.log', 'guards.log', 'context-regressions.log', 'preservation.log']) {
  const log = await readFile(`${directory}/${file}`, 'utf8');
  const count = key => Number(log.match(new RegExp(`# ${key} (\\d+)`))?.[1]);
  const row = verification[file] = { tests: count('tests'), passed: count('pass'), failed: count('fail'), skipped: count('skipped') };
  assert.ok(row.tests > 0); assert.equal(row.failed, 0); assert.equal(row.skipped, 0);
}
const browser = await json(`${directory}/browser-result.json`);
const http = JSON.parse((await readFile(`${directory}/http.log`, 'utf8')).split(/\r?\n/).find(line => line.startsWith('{"checks"')));
assert.equal(browser.passed, true); assert.equal(http.passed, true);
const result = {
  recordedAt: new Date().toISOString(), syntheticOnly: true,
  build: { beforeBuildId: (await readFile(`${directory}/before-build-id.txt`, 'utf8')).trim(),
    buildId: (await readFile('.next/BUILD_ID', 'utf8')).trim(),
    head: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8', windowsHide: true }).trim(),
    appSourceSha256: fingerprint.digest('hex'), buildLog: 'build-context-fix.log',
    workingTree: 'Existing changes retained; HEAD alone does not identify this build' },
  comparison, verification, verificationCountsOverlap: true, browser, http,
  stoppedIntermediateRun: { path: 'after/19c-performance.json', reason: 'Request identity assertion caught missing async request-context binding; fixed and covered by regression before final retest' },
  focusedSourceProfile: { before: await json(`${directory}/cpu/summary.json`), after: await json(`${directory}/cpu-after/summary.json`),
    scope: '25 direct source snapshots under the CPU profiler; excludes HTTP scheduler/auth, not a capacity test' },
  performanceStatus: after.stages.some(stage => stage.p95ms > after.stopRules.p95ms || stage.runtime.peakServerRssMiB > after.stopRules.peakServerRssMiB) ? 'LOCAL_PERFORMANCE_FINDING' : 'LOCAL_DIAGNOSTIC_LIMITS_PASSED',
  limitations: 'Local instrumented synthetic workload only; host variability applies. No deployed capacity/SLA, physical-device or external provider acceptance.',
  unrunActorCounts: [100], externalServiceAcceptance: 'BLOCKED', d05: after.d05, currentD05: d05Status, deploymentOrLiveDataChanged: false,
};
await writeFile(`${directory}/comparison.json`, JSON.stringify(result, null, 2));
console.log(JSON.stringify({ performanceStatus: result.performanceStatus, comparison: comparison.map(({ actors, stateP95ms, mixedP95ms, messageP95ms }) => ({ actors, stateP95ms, mixedP95ms, messageP95ms })) }));
