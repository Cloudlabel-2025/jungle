import assert from 'node:assert/strict';
import { d05Status } from './programme-decision-status.mjs';
import { mkdir, readFile, writeFile, access, readdir } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { localBuildIdentity } from './local-build-identity.mjs';
import { disposableReplica, fixtureEnvironment } from './phase-nineteen-fixtures.mjs';
const root=resolve(process.argv.find(value=>value.startsWith('--evidence='))?.slice(11)||'artifacts/phase-twenty');await mkdir(root,{recursive:true});
const build=await localBuildIdentity();
const verifiedPath=process.argv.find(value=>value.startsWith('--verified-build='))?.slice(17);
const prior=JSON.parse(await readFile(verifiedPath||'artifacts/populated-state-tuning/summary.json','utf8'));
if(verifiedPath)assert.equal(prior.productionBuildPassed,true);
assert.deepEqual(build,verifiedPath?{buildId:prior.buildId,appSourceSha256:prior.appSourceSha256,head:prior.head}:prior.build,'Application/build changed since the last verified production build');
const groups=[
 {id:'transport-guard',files:['phase-twenty-offline.test.mjs']},
 {id:'linked-journey',files:['phase-twenty-linked.test.mjs']},
 {id:'entry-baseline',files:['scheduled-baseline.test.mjs','attendance-arrival.test.mjs','phase-two-attendance.test.mjs','programme-authority.test.mjs','phase-eighteen-followups.test.mjs','week-one-program-database.test.mjs']},
 {id:'quest-recovery-teams',files:['question-quest.test.mjs','question-quest-results.test.mjs','group-discussion.test.mjs','recovery-database.test.mjs','scheduled-formation.test.mjs','scheduled-teams.test.mjs']},
 {id:'sprint-source-review',files:['scheduled-daily-database.test.mjs','scheduled-execution.test.mjs','scheduled-delivery.test.mjs','scheduled-protected-uat.test.mjs']},
 {id:'final-private-documents',files:['scheduled-final-assessment.test.mjs','pilot-part-b.test.mjs']},
 {id:'retained-policy-branches',files:['academy-continuity.test.mjs','academy-handoff.test.mjs','academy-save-recovery.test.mjs','programme-flow-store.test.mjs','state-read-freshness.test.mjs']},
 ...(process.argv.includes('--continuous')?[{id:'continuous-six-week',files:['week-one-program-database.test.mjs']}]:[]),
];
const selected=process.argv.find(value=>value.startsWith('--only='))?.slice(7);
const selectedGroups=selected?groups.filter(group=>group.id===selected):groups;
assert.ok(selectedGroups.length>0,'Unknown Phase 20 group');
for(const group of selectedGroups)for(const file of group.files)await access(`tests/${file}`);
const replica=await disposableReplica();
const results={startedAt:new Date().toISOString(),syntheticOnly:true,build,groups:[],phase19Performance:'OPEN: consult current workload evidence and capacity gates; rehearsal does not certify performance',
 externalChecks:'BLOCKED',d05:d05Status,deploymentOrLiveDataChanged:false,fullSixWeekContiguousAcceptance:false,hostedHumanAcceptance:false};
try{
 for(const group of selectedGroups){
  const guardDirectory=resolve(root,`guard-${group.id}`);await mkdir(guardDirectory,{recursive:true});
  const env=fixtureEnvironment(replica,`p19_phase20_${Date.now()}`);
  const options={...env,TEST_MONGODB_URI:env.MONGODB_URI,P20_LOCAL_ONLY:'true',P20_GUARD_DIRECTORY:guardDirectory,P20_EVIDENCE_DIRECTORY:root,
   ...(process.argv.includes('--document-route')&&['final-private-documents','continuous-six-week'].includes(group.id)?{P20_DOCUMENT_JOURNEY:'true'}:{}),
   ...(group.id==='continuous-six-week'?{P20_CONTINUOUS:'true',P20_SAVE_FOUNDATION:'true'}:{}),
   NODE_OPTIONS:`--import=${pathToFileURL(resolve('scripts/phase-twenty-offline.mjs')).href}`};
  const child=spawn(process.execPath,['--test','--test-concurrency=2',...group.files.map(file=>`tests/${file}`)],{windowsHide:true,env:options,stdio:['ignore','pipe','pipe']});
  let log='';child.stdout.on('data',b=>log+=b);child.stderr.on('data',b=>log+=b);
  const code=await new Promise((resolve,reject)=>{child.once('error',reject);child.once('exit',resolve);});
  await writeFile(resolve(root,`${group.id}.tap`),log);
  const count=key=>Number(log.match(new RegExp(`# ${key} (\\d+)`))?.[1]);
  const guardReports=await Promise.all((await readdir(guardDirectory)).filter(name=>name.endsWith('.json')).map(async name=>JSON.parse(await readFile(resolve(guardDirectory,name),'utf8'))));
  const blockedExternalAttempts=guardReports.reduce((total,row)=>total+row.blockedExternalAttempts,0);
  const entry={...group,exitCode:code,tests:count('tests'),passed:count('pass'),failed:count('fail'),skipped:count('skipped'),blockedExternalAttempts,
   guardProcesses:guardReports.length,status:code===0&&count('tests')>0&&count('fail')===0&&count('skipped')===0?'LOCAL_CHECKS_PASSED':'CHECK_FAILURE'};
  results.groups.push(entry);await writeFile(resolve(root,'rehearsal-results.json'),JSON.stringify(results,null,2));
  console.log(JSON.stringify(entry));
  // A failed linked slice must not prevent independently seeded diagnostic
  // journeys from reporting their own outcomes. Nothing touches live data.
 }
 results.completed=true;results.localChecksPassed=results.groups.every(group=>group.status==='LOCAL_CHECKS_PASSED');
 if(results.groups.some(group=>group.id==='continuous-six-week'&&group.status==='LOCAL_CHECKS_PASSED')){
  const journey=JSON.parse(await readFile(resolve(root,'continuous-six-week.json'),'utf8'));
  results.continuousServiceJourneyPassed=journey.passed===true&&journey.foundationAndFiveSprintsContiguous===true;
 }
 if(!results.localChecksPassed)process.exitCode=1;
}catch(error){results.failure={name:error.name,message:error.message};process.exitCode=1;}
finally{await replica.stop();results.finishedAt=new Date().toISOString();await writeFile(resolve(root,'rehearsal-results.json'),JSON.stringify(results,null,2));}
