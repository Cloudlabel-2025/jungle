import { alumniModules, alumniModulesVersion } from "./alumni-modules.js";
import { alumniAllCheckpoints } from "./alumni-curriculum.js";
import { alumniFileRules } from "./alumni-file-rules.js";
import { functionalModuleTest } from "./alumni-module-scenarios.js";

export function alumniModuleTests() {
  const result={};
  for(const module of alumniModules) {
    const key=module.key;
    result[`course-tests/${key}.test.js`]=`import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import {createTestRepository} from './repository.js';
const operations=${JSON.stringify(module.operations)};
const now=()=>Date.parse('2026-01-01T00:00:00Z');
for(const [key,title,method,path,roles,sample] of operations) {
 test(title+': service enforces identity and role',async()=>{
  const {execute}=await import('../server/modules/${key}/services/'+key+'.js');
  assert.equal(typeof execute,'function','Export execute for '+title);
  const repository=createTestRepository();
  await assert.rejects(()=>execute({actor:null,input:sample,repository,now}),e=>e.status===401,'Anonymous service calls must fail with 401');
  await assert.rejects(()=>execute({actor:{id:'outsider',role:'guest'},input:sample,repository,now}),e=>e.status===403,'Disallowed roles must fail with 403');
 });
 test(title+': route forwards identity/input and formats errors',async t=>{
  const {createRouter}=await import('../server/modules/${key}/routes/'+key+'.js');
  let captured; const app=express(); app.use(express.json());
  app.use('/api/${key}',createRouter({repository:createTestRepository(),now,
   authenticate:(req,res,next)=>{if(!req.headers.authorization)return res.status(401).json({error:{code:'UNAUTHENTICATED',message:'Sign in'}});req.actor={id:'tester',role:roles[0]};next();},
   execute:async args=>{captured=args;if(args.input.fail)throw Object.assign(Error('Invalid input'),{status:400,code:'INVALID'});return {id:'test-record'};}}));
  const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));t.after(()=>{server.closeAllConnections?.();server.close();});
  const url='http://127.0.0.1:'+server.address().port+'/api/${key}'+path.replace(':id','sample');
  const request=async(auth=true,fail=false)=>fetch(url+(method==='GET'?'?page=1'+(fail?'&fail=1':''):''),{method,signal:AbortSignal.timeout(3000),headers:{'content-type':'application/json',...(auth?{authorization:'Bearer fixture'}:{})},...(method==='GET'?{}:{body:JSON.stringify({...sample,...(fail?{fail:true}:{})})})});
  assert.equal((await request(false)).status,401);
  const success=await request();assert.equal(success.status,method==='POST'?201:200);assert.deepEqual(await success.json(),{data:{id:'test-record'}});
  assert.equal(captured.actor.id,'tester');assert.equal(captured.now(),now());
  if(path.includes(':id'))assert.equal(captured.input.id,'sample');
  if(method==='GET')assert.equal(captured.input.page,1,'Convert page query to a number');
  const bad=await request(true,true);assert.equal(bad.status,400);const error=await bad.json();assert.ok(error.error.code);assert.equal(error.error.message,'Invalid input');assert.equal(JSON.stringify(error).includes('stack'),false);
 });
}
test('${key}: actual module rejects anonymous and forbidden calls',async t=>{
 const {createModule}=await import('../server/modules/${key}/app.js');
 const repository=createTestRepository();await repository.collection('accounts').put({id:'member-1',active:true});await repository.collection('posts').put({id:'sample',state:'approved',authorId:'tester'});
 const app=express();app.use(express.json());app.use('/api/${key}',await createModule({repository,now,
  authenticate:(req,res,next)=>{if(!req.headers.authorization)return res.status(401).json({error:{code:'UNAUTHENTICATED',message:'Sign in'}});req.actor={id:'tester',role:req.headers['x-test-role']||'guest'};next();}}));
 const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));t.after(()=>{server.closeAllConnections?.();server.close();});
 for(const [,title,method,path,,sample] of operations){
  const url='http://127.0.0.1:'+server.address().port+'/api/${key}'+path.replace(':id','sample');
  for(const [auth,status] of [[false,401],[true,403]]){
   const response=await fetch(url,{method,signal:AbortSignal.timeout(3000),headers:{'content-type':'application/json',...(auth?{authorization:'Bearer fixture'}:{})},...(method==='GET'?{}:{body:JSON.stringify(sample)})});
   assert.equal(response.status,status,title+' access');const body=await response.json();assert.ok(body.error.code);assert.ok(body.error.message);
  }
 }
 const [,title,method,path,roles,sample]=operations[0];
 const response=await fetch('http://127.0.0.1:'+server.address().port+'/api/${key}'+path.replace(':id','sample'),{method,signal:AbortSignal.timeout(3000),headers:{'content-type':'application/json',authorization:'Bearer fixture','x-test-role':roles[0]},body:JSON.stringify(sample)});
 assert.equal(response.status,method==='POST'?201:200,title+' real service integration');assert.ok((await response.json()).data.id,'Return the saved record from the real service');
});
`+functionalModuleTest(module);
    result[`course-tests/${key}.mongo.test.js`]=`import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import {MongoMemoryServer} from 'mongodb-memory-server';
test('${key}: real model validation and indexes',{timeout:120000},async()=>{
 const mongo=await MongoMemoryServer.create();
 try {await mongoose.connect(mongo.getUri('course_${key}'));
  for(const name of ${JSON.stringify(module.entities)}){
   const {default:Model}=await import('../server/modules/${key}/models/'+name+'.js');
   assert.ok(Model?.schema,'Export a Mongoose model for '+name);
   for(const field of ['ownerId','createdAt','updatedAt'])assert.ok(Model.schema.path(field),name+' requires '+field);
   await assert.rejects(new Model({}).validate(),name+' must reject an empty document');
   await Model.init();assert.ok(Model.schema.indexes().length,name+' needs the published lookup/ownership indexes');
  }
 } finally {await mongoose.disconnect();await mongo.stop();}
});
`;
  }
  return result;
}

export function alumniModuleFiles(level=3) {
  const files={...alumniModuleTests(),
    'course/level.json':JSON.stringify({level,version:alumniModulesVersion}),
    'course-tests/repository.js':`// Portable isolated fixture, not the production database.
export function createTestRepository(){const collections=new Map();let queue=Promise.resolve();
 const repository={collection(name){if(!collections.has(name))collections.set(name,new Map());const rows=collections.get(name);return {
  async get(id){return structuredClone(rows.get(id)||null);},async list(){return structuredClone([...rows.values()]);},
  async put(row){if(!row.id)throw Error('Record needs id');rows.set(row.id,structuredClone(row));return structuredClone(row);},async remove(id){return rows.delete(id);}};},
 async transact(callback){const run=queue.then(()=>callback(repository));queue=run.catch(()=>{});return run;}};return repository;}
`,
    'course/run-tests.js':`import {readFile,readdir} from 'node:fs/promises';
import {spawn} from 'node:child_process';
const {level}=JSON.parse(await readFile(new URL('./level.json',import.meta.url),'utf8'));
const modules=${JSON.stringify(alumniModules.map(m=>({key:m.key,level:m.level})))};
const mongo=process.argv.includes('--mongo'),selected=['course-tests/'+(mongo?'persistence':'onboarding')+'.test.js'];
for(const module of modules.filter(m=>m.level<=level))selected.push('course-tests/'+module.key+(mongo?'.mongo':'')+'.test.js');
async function walk(dir){try{for(const item of await readdir(dir,{withFileTypes:true})){const path=dir+'/'+item.name;if(item.isDirectory())await walk(path);else if(path.endsWith('.test.js'))selected.push(path);}}catch(e){if(e.code!=='ENOENT')throw e;}}
await walk(mongo?'mongo-tests':'tests');
const active=selected.filter(path=>!modules.some(m=>m.level>level&&path.includes('/'+m.key+'/')));
console.log('Published assessment: level '+level+'; '+(mongo?'disposable MongoDB':'portable HTTP/services')+'. Future levels excluded.');
const child=spawn(process.execPath,['--test',...active],{stdio:'inherit',windowsHide:true});child.on('error',e=>{console.error(e.message);process.exitCode=1;});child.on('exit',code=>process.exitCode=code??1);
`,
  };
  files['.github/workflows/checks.yml']='name: Portal checks\non: [push, pull_request]\njobs:\n  verify:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v4\n      - uses: actions/setup-node@v4\n        with:\n          node-version: 22\n      - run: npm install --ignore-scripts\n      - run: npm test\n      - run: npm run test:mongo\n      - run: npm run build\n';
  files['course/GIT_GUIDE.md']=`# Git practice in the shared portal
Saving in Code Lab updates the team project. It does not create a Git commit.
Use your team's real Git repository locally or in a Git-capable development environment.
CC/MC creates the repository in a college-managed Git account/organization and assigns
its URL to your team in the portal. Use your own collaborator Git account; do not share
passwords or create separate personal repositories. The portal uses the assigned URL
automatically. Submit your own commit or pull-request link from it, with no credentials,
query parameters or fragments. CC/MC sends collaborator invitations in the Git provider.
Export/download the saved project and inspect the diff before committing. Never commit
credentials, .env, node_modules, private tokens or production data. Commit your assigned
files only. Ask their owner to change shared files; Git does not override Code Lab ownership.

## Starter commands
Clone: git clone <team-repository-url>
Inspect: git status; git diff
Branch: git switch -c feature/<your-name>-<task-id>
Stage specific paths: git add <your-assigned-file>
Record: git commit -m "Implement <task-id> and its tests"
Share: git push -u origin <your-branch>
Inspect history: git log --oneline; git show <commit>; git diff <base>...<branch>
Resolve conflicts on a practice branch first. Read both changes, edit only permitted files,
stage the resolution and run tests. Do not force-push or reset shared history.
Release rehearsal: git tag v1.0.0; git revert <practice-commit>
Pull requests, reviews, Actions results and release notes belong in your repository host.

## Evidence
${alumniModules.map(m=>`Level ${m.level}: read your checkpoint's Git exercise. Include its requested branch/commit/PR/run/tag links and what you learned.`).join('\n')}
Level 3: repository setup, meaningful commit and explanation of your diff.
CC/MC reviews each player's Git contribution alongside code and test/learning evidence.
`;
  for(const task of alumniAllCheckpoints)files[`course/requirements/${task.id}.md`]=`# Level ${task.level} · ${task.title}\nAssigned files: ${alumniFileRules(task).files.join(', ')}\n${task.requirements.join('\n\n')}\n`;
  for(const task of alumniAllCheckpoints.filter(t=>t.level>3)) {
    const path=task.artifacts[0], key=task.id.replace(/-\d+$/,'');
    if(path.endsWith('.jsx'))files[path]=`import React from 'react';\n// ${task.id}: implement the screen described in Objectives.\nexport default function Screen(){return <section aria-label=${JSON.stringify(task.title)}><h2>${task.title}</h2><p>Build this screen in Level ${task.level}.</p></section>;}\n`;
    else if(task.slot===1)files[path]=`// ${task.id}: ${task.title}; read COURSE_REQUIREMENTS.md.\nexport async function execute({actor,input,repository,now}){throw Object.assign(Error('Implement ${task.id}'),{status:501,code:'NOT_IMPLEMENTED'});}\n`;
    else if(task.slot===2)files[path]=`import {Router} from 'express';\n// ${task.id}: wire the exact method/path and error contract in Objectives.\nexport function createRouter({execute,authenticate,repository,now}){const router=Router();return router;}\n`;
    else if(task.slot===3)files[path]=`import mongoose from 'mongoose';\n// ${task.id}: define fields, validation and indexes; export your model.\n`;
    else files[path]=`import test from 'node:test';\nimport assert from 'node:assert/strict';\ntest('${task.id}: ${task.title}',()=>{assert.fail('Implement and run the scenarios in Objectives');});\n`;
    if(task.slot===0&&task.taskIndex===4)files[`src/modules/${key}/index.jsx`]=`// Compose this level's five screens and export the module UI here.\n`;
    if(task.slot===4&&task.taskIndex===0)files[`server/modules/${key}/app.js`]=`import {Router} from 'express';\n// Compose all five routers and services. Use onboarding authentication in the running portal.\nexport async function createModule({repository,authenticate,now}){return Router();}\n`;
    if(task.slot===4&&task.taskIndex===4)files[`docs/${key}-release.md`]=`# Level ${task.level} release evidence\n\nRecord actual test results, Git evidence and limitations.\n`;
  }
  return files;
}

export function alumniRequirements() {
  return '# Alumni portal · Levels 3–10\n\nOne shared project, 25 checkpoints per level. Read the full requirements in Objectives or the linked course files. Future modules are visible but inactive. Git evidence is required for each player.\n\n'+alumniAllCheckpoints.map(t=>`- Level ${t.level} · ${t.id} · ${t.role}: [${t.title}](course/requirements/${t.id}.md)`).join('\n');
}

// Add the later modules without overwriting a team's existing implementation.
export function expandAlumniProject(saved,level) {
  const published=alumniModuleFiles(level),files={...published,...saved};
  for(const [path,source] of Object.entries(published))if(path.startsWith('course/')||path.startsWith('course-tests/'))files[path]=source;
  files['course/level.json']=JSON.stringify({level,version:alumniModulesVersion});
  files['COURSE_REQUIREMENTS.md']=alumniRequirements();
  return files;
}

export function upgradeAlumniProject(saved,level) {
  const files=expandAlumniProject(saved,level);
  files['course/run-tests.js']=alumniModuleFiles(level)['course/run-tests.js'];
  const pkg=JSON.parse(files['package.json']);
  pkg.scripts={...pkg.scripts,test:'node course/run-tests.js','test:mongo':'node course/run-tests.js --mongo','test:all':'npm test && npm run test:mongo && npm run build'};
  files['package.json']=JSON.stringify(pkg,null,2);
  return files;
}
