import assert from 'node:assert/strict';
import { readFile, mkdir, writeFile, access } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';
import { localBuildIdentity } from './local-build-identity.mjs';
import { d05Status } from './programme-decision-status.mjs';

const evidenceRoot=resolve(process.argv.find(value=>value.startsWith('--evidence='))?.slice(11)||'artifacts/local-readiness');
const directory = resolve(evidenceRoot,'repeats');
const read = async path => JSON.parse(await readFile(path, 'utf8'));
const previous = await read(resolve(evidenceRoot,'verified-build.json'));
const build = await localBuildIdentity();
assert.equal(previous.productionBuildPassed,true);
assert.equal(build.buildId, previous.buildId, 'Build identity changed; record a fresh verified build before testing');
assert.equal(build.appSourceSha256, previous.appSourceSha256, 'Application sources changed since this build was verified');
const revocation = await read(resolve(evidenceRoot,'queued-session-revocation.json'));
const fixture = await read(resolve(evidenceRoot,'fixture-smoke.json'));
assert.equal(revocation.passed,true); assert.equal(fixture.passed,true);
let result = { syntheticOnly:true, recordedAt:new Date().toISOString(), build,
  buildVerification:'Fresh production build passed; identity and application fingerprint checked before repeats',
  queuedSessionRevocation:revocation, fixture, repeatsPerSize:2, stages:[],
  limits:{mixedP95ms:6000,stateP95ms:6000,peakServerRssMiB:1536,unexpectedResponses:0},
  externalChecks:'BLOCKED',d05:d05Status,deploymentOrLiveDataChanged:false };
await mkdir(directory,{recursive:true});
const requested50=process.argv.includes('--resume-requested-50');
if(requested50){
 const saved=await read(resolve(directory,'summary.json'));
 assert.deepEqual(saved.stages.map(stage=>stage.size),[25,25]);
 assert.ok(saved.stages.every(stage=>!stage.hardFailure));
 assert.equal(saved.build.buildId,build.buildId);assert.equal(saved.build.appSourceSha256,build.appSourceSha256);
 await writeFile(resolve(directory,'initial-25-summary.json'),JSON.stringify(saved,null,2));
 result={...saved,completed:false,status:'RUNNING_REQUESTED_50_DIAGNOSTIC',
  continuation:'Explicitly requested bounded 50-user diagnostics after latency-only 25-user findings; 100 still requires all four smaller runs to pass'};
}
async function launch(size, repeat, gatePath) {
  const identity=await localBuildIdentity();assert.equal(identity.buildId,build.buildId);assert.equal(identity.appSourceSha256,build.appSourceSha256);
  const output = resolve(directory, `${size}-run-${repeat}`);
  try { await access(resolve(output,'19c-performance.json')); throw Error(`Evidence already exists: ${output}`); } catch (error) { if (error.code !== 'ENOENT') throw error; }
  await mkdir(output,{recursive:true});
  const args=['scripts/check-phase-nineteen-load.mjs','--state-delta','--realistic',`--only-users=${size}`,`--max-users=${size}`,`--evidence=${output}`,
    ...(gatePath?[`--stability-evidence=${gatePath}`]:[])];
  const child=spawn(process.execPath,args,{windowsHide:true,stdio:['ignore','pipe','pipe']});
  let log='';child.stdout.on('data',b=>log+=b);child.stderr.on('data',b=>log+=b);
  const code=await new Promise((resolve,reject)=>{child.once('error',reject);child.once('exit',resolve);});
  await writeFile(resolve(output,'launcher.log'),log);
  const measured=await read(resolve(output,'19c-performance.json')), stage=measured.stages[0];
  const hardFailure=code!==0||!measured.completed||!measured.errorFree||!measured.protectedFixtureStateUnchanged||!stage?.metricsAvailable||stage?.actors!==size||(stage?.runtime?.peakServerRssMiB||0)>1536;
  const stable=!hardFailure&&stage.p95ms<=6000&&stage.endpoints['state-read'].p95ms<=6000;
  const entry={size,repeat,stable,hardFailure,path:output,...(stage?{mixedP95ms:stage.p95ms,stateP95ms:stage.endpoints['state-read'].p95ms,
    errors:stage.errors,protectedHistoryUnchanged:stage.protectedFixtureStateUnchanged,runtime:stage.runtime,fixtureProfile:stage.fixtureProfile,stateFieldBytes:stage.stateFieldBytes}:{}),
    ...(measured.harnessFailure?{harnessFailure:measured.harnessFailure}:{})};
  result.stages.push(entry);await writeFile(resolve(directory,'summary.json'),JSON.stringify(result,null,2));
  console.log(JSON.stringify({size,repeat,stable,hardFailure,stateP95ms:entry.stateP95ms,mixedP95ms:entry.mixedP95ms}));
  return entry;
}
try {
  for(const size of (requested50?[50]:[25,50])) {
    for(const repeat of [1,2]) { const entry=await launch(size,repeat); if(entry.hardFailure)throw Error(`Safety/identity/HTTP/preservation check failed at ${size} users`); }
    if(!result.stages.filter(stage=>stage.size===size).every(stage=>stage.stable)) {
      result.stopReason=`Repeated ${size}-user workload exceeded diagnostic latency limits; 100-user testing blocked`;
      if(!process.argv.includes('--requested-25-50'))break;
    }
  }
  const allow100=[25,50].every(size=>result.stages.filter(stage=>stage.size===size&&stage.stable).length===2);
  const gate={allow100,queuedSessionRevocationPassed:revocation.passed,stableActorCounts:[25,50].filter(size=>result.stages.filter(stage=>stage.size===size&&stage.stable).length===2),
    repeatsPerSize:2,build,proof:result.stages.map(stage=>({size:stage.size,repeat:stage.repeat,stable:stage.stable,path:stage.path}))};
  const gatePath=resolve(directory,'scaling-gate.json');await writeFile(gatePath,JSON.stringify(gate,null,2));
  if(allow100) { const entry=await launch(100,1,gatePath); if(entry.hardFailure)throw Error('Safety/identity/HTTP/preservation check failed at 100 users'); }
  result.status=result.stages.every(stage=>stage.stable)?'LOCAL_DIAGNOSTIC_LIMITS_PASSED':'LOCAL_PERFORMANCE_FINDING';
  result.completed=true;
} catch(error) { result.status='CHECK_FAILURE';result.failure={name:error.name,message:error.message};process.exitCode=1; }
finally {
  result.unrunActorCounts=[25,50,100].filter(size=>!result.stages.some(stage=>stage.size===size));
  result.productionCapacityCertified=false;
  await writeFile(resolve(directory,'summary.json'),JSON.stringify(result,null,2));
}
console.log(JSON.stringify({status:result.status,stopReason:result.stopReason,unrunActorCounts:result.unrunActorCounts,failure:result.failure}));
