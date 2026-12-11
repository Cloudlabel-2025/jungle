import assert from 'node:assert/strict';
import { d05Status } from './programme-decision-status.mjs';
import { readFile,writeFile,readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
const directory='artifacts/phase-nineteen';
const read=name=>readFile(`${directory}/${name}`,'utf8');
function tap(text){const value=key=>Number(text.match(new RegExp(`# ${key} (\\d+)`))?.[1]);const result={tests:value('tests'),passed:value('pass'),failed:value('fail'),skipped:value('skipped')};assert.ok(result.tests>0);assert.equal(result.failed,0);assert.equal(result.skipped,0);return result;}
const isolation=tap(await read('19a-isolation.tap')),regressions=tap(await read('19c-regressions.tap'));
const http=JSON.parse((await read('19a-http.log')).split(/\r?\n/).find(line=>line.startsWith('{"checks"')));
assert.equal(http.passed,true);
const restore=JSON.parse(await read('19b-restore.json')),performance=JSON.parse(await read('19c-performance.json'));
assert.equal(restore.passed,true);assert.equal(performance.completed,true);assert.equal(performance.protectedFixtureStateUnchanged,true);
const fingerprint=createHash('sha256');
async function hashTree(dir){for(const item of (await readdir(dir,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){const path=`${dir}/${item.name}`;if(item.isDirectory())await hashTree(path);else{fingerprint.update(path);fingerprint.update(await readFile(path));}}}
for(const path of ['app','lib','components'])await hashTree(path);
for(const path of ['package.json','package-lock.json','next.config.mjs']){fingerprint.update(path);fingerprint.update(await readFile(path));}
const build={buildId:(await readFile('.next/BUILD_ID','utf8')).trim(),head:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8',windowsHide:true}).trim(),
 appSourceSha256:fingerprint.digest('hex'),workingTree:'Pre-existing local changes retained; HEAD alone is not build identity',productionBuildPassed:true};
const finding=performance.stages.some(s=>s.errors||s.p95ms>performance.stopRules.p95ms||s.runtime?.peakServerRssMiB>performance.stopRules.peakServerRssMiB);
const summary={recordedAt:new Date().toISOString(),syntheticOnly:true,build,
 '19A':{status:'LOCAL_CHECKS_PASSED',regressions:isolation,http},
 '19B':{status:'LOCAL_REHEARSAL_PASSED',checks:restore.checks.length,databases:restore.databases,providerRecoveryCertified:false},
 '19C':{status:finding?'LOCAL_PERFORMANCE_FINDING':'LOCAL_BASELINE_RECORDED',regressions,stages:performance.stages,
  unrunActorCounts:[25,50,100].filter(n=>!performance.stages.some(s=>s.actors===n)),stopReason:performance.stopReason,
  protectedFixtureStateUnchanged:true},
 externalServiceAcceptance:'BLOCKED',d05:performance.d05,currentD05:d05Status,deploymentOrLiveDataChanged:false,productionCapacityCertified:false};
await writeFile(`${directory}/summary.json`,JSON.stringify(summary,null,2));
console.log(JSON.stringify({isolationTests:isolation.tests,httpChecks:http.checks,restoreChecks:restore.checks.length,performanceRegressionTests:regressions.tests,performanceStatus:summary['19C'].status,unrunActorCounts:summary['19C'].unrunActorCounts}));
