// Current-build acceptance probes with explicit provider-free child settings.
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile, readdir } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { fixtureEnvironment } from './phase-nineteen-fixtures.mjs';
const root=resolve('artifacts/local-completion/validation');
const groups=[{id:'entry',script:'scripts/check-phase-twenty-entry.mjs'}, {id:'tenant-http',script:'scripts/check-college-http.mjs'}, {id:'devices',script:'scripts/check-quest-devices.mjs'}];
const selected=process.argv.find(arg=>arg.startsWith('--only='))?.slice(7);
const active=selected?groups.filter(group=>group.id===selected):groups;assert.ok(active.length);
for(const group of active) {
 const directory=resolve(root,group.id),guard=resolve(directory,'guard');await mkdir(guard,{recursive:true});
 const env=fixtureEnvironment({getUri:name=>`mongodb://127.0.0.1:1/${name}`},'p19_unconnected_validation');
 Object.assign(env,{NODE_OPTIONS:`--import=${pathToFileURL(resolve('scripts/phase-twenty-offline.mjs')).href}`,P20_GUARD_DIRECTORY:guard});
 const child=spawn(process.execPath,[group.script,`--evidence=${directory}`],{env,windowsHide:true,stdio:['ignore','pipe','pipe']});let log='';
 child.stdout.on('data',bytes=>log+=bytes);child.stderr.on('data',bytes=>log+=bytes);
 const code=await new Promise((done,reject)=>{child.once('error',reject);child.once('exit',done);});
 await writeFile(resolve(directory,'launcher.log'),log);
 const reports=await Promise.all((await readdir(guard)).map(async file=>JSON.parse(await readFile(resolve(guard,file),'utf8'))));
 const blocked=reports.reduce((sum,row)=>sum+row.blockedExternalAttempts,0);
 const result={id:group.id,exitCode:code,externalChecks:'BLOCKED',guardProcesses:reports.length,blockedExternalAttempts:blocked,passed:code===0&&blocked===0};
 await writeFile(resolve(directory,'launcher-result.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result));
 assert.ok(result.passed,log);
}
