import test from 'node:test';
import assert from 'node:assert/strict';
import {alumniAllCheckpoints,alumniAssignments,alumniBrief,alumniLevels,alumniProjectId} from '../lib/alumni-curriculum.js';
import {alumniModules,alumniGit} from '../lib/alumni-modules.js';
import {alumniStarter} from '../lib/alumni-starter.js';
import {expandAlumniProject,alumniModuleTests} from '../lib/alumni-module-starter.js';
import {alumniProjectFileAccess,assertAlumniProjectSave} from '../lib/alumni-file-access.js';
import {canEditProjectFile,projectFileGrant,projectFilePresentation} from '../lib/alumni-file-rules.js';
import {academyLevels} from '../lib/academy-curriculum.js';
import {buildAcademyMap} from '../lib/academy-map.js';
import {validateAlumniFiles} from '../lib/team-lab-project.js';
import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {spawn} from 'node:child_process';

test('200 published checkpoints distribute exactly 25 in every level and rotate extra work fairly',()=>{
 assert.equal(alumniAllCheckpoints.length,200);assert.equal(new Set(alumniAllCheckpoints.map(t=>t.id)).size,200);
 for(let size=1;size<=5;size++){
  const roster=Array.from({length:size},(_,i)=>`p${i}`),totals=roster.map(()=>0);
  for(let level=3;level<=10;level++){
   const rows=alumniAssignments('team',roster,level);assert.equal(rows.length,25);
   assert.equal(new Set(rows.map(w=>w.assignmentId)).size,25);
   const counts=roster.map(id=>rows.filter(w=>w.userId===id).length);
   assert.ok(Math.max(...counts)-Math.min(...counts)<=1);
   counts.forEach((n,i)=>totals[i]+=n);
   for(const row of rows){const brief=alumniBrief(row);assert.equal(brief.level,level);assert.ok(brief.requirements.includes(alumniGit[level]));}
  }
  assert.ok(Math.max(...totals)-Math.min(...totals)<=1);
 }
 assert.deepEqual(alumniAssignments('t',['a','b','c','d'],3).reduce((n,w)=>(n[w.userId]++,n),{a:0,b:0,c:0,d:0}),{a:7,b:6,c:6,d:6});
 assert.throws(()=>alumniAssignments('t',['a'],11));
});

test('future module files are visible, dimmed and server read-only; current owners alone can save and shared ownership rotates',()=>{
 const files=alumniStarter(),members=Array.from({length:5},(_,i)=>({_id:`p${i}`,name:`Name ${i}`}));
 let works=[];
 for(let level=3;level<=10;level++){
  works=works.map(w=>({...w,state:'ACCEPTED'}));
  works.push(...alumniAssignments('team',members.map(m=>m._id),level).map(w=>({...w,state:'WORKING'})));
  const accesses=members.map(m=>alumniProjectFileAccess(works,members,{...m,role:'GAMER'},[level]));
  for(const work of works.filter(w=>w.level===level)){
   for(const path of alumniBrief(work).fileAccess.files){
    const grants=accesses.filter(a=>canEditProjectFile(a,path));assert.equal(grants.length,1,`${level} ${path}`);
    assert.equal(projectFileGrant(grants[0],path).userId,work.userId);
   }
  }
  if(level<10){const task=alumniAllCheckpoints.find(t=>t.level===level+1);const path=task.artifacts[0];assert.ok(files[path]);
   assert.equal(projectFilePresentation(accesses[0],path,level,'p0').outside,true);
   for(const a of accesses)assert.throws(()=>assertAlumniProjectSave(a,files,{...files,[path]:'forged'}),e=>e.status===403);
  }
  for(const access of accesses){
   assert.throws(()=>assertAlumniProjectSave(access,files,{...files,'course/level.json':'{"level":10}'}),e=>e.status===403);
   assert.throws(()=>assertAlumniProjectSave(access,files,{...files,'course/run-tests.js':'bypass'}),e=>e.status===403);
  }
 }
 assert.ok(validateAlumniFiles(files));
});

test('upgrading an existing team preserves implementations and project identity and adds every future file',()=>{
 const saved={'src/App.jsx':'completed app','server/app.js':'completed API','course/level.json':'{"level":3}'};
 const upgraded=expandAlumniProject(saved,4);
 assert.equal(upgraded['src/App.jsx'],saved['src/App.jsx']);assert.equal(upgraded['server/app.js'],saved['server/app.js']);
 assert.equal(JSON.parse(upgraded['course/level.json']).level,4);
 for(const t of alumniAllCheckpoints.filter(t=>t.level>3))assert.ok(upgraded[t.artifacts[0]]);
 assert.deepEqual(expandAlumniProject(upgraded,4),upgraded);
 assert.equal(alumniProjectId({_id:'team',definition:{projectVersion:'alumni-onboarding-v1'}}),'team:alumni-onboarding-v1');
});

test('stored alumni enrolments see all releases but cannot skip the previous level',()=>{
 const definition={projectVersion:'alumni-onboarding-v1',levels:alumniLevels(academyLevels).map(l=>({...l,released:l.number<=3}))};
 const map=buildAcademyMap({_id:'p0',teamId:'t'},{definition,curriculumVersion:'fullstack-team-v5'},[]);
 assert.ok(map.filter(l=>l.number>=3).every(l=>l.released));
 assert.ok(map.filter(l=>l.number>=3).every(l=>!l.canOpen));
});

function run(folder,args){return new Promise((res,rej)=>{const child=spawn(process.execPath,args,{cwd:folder,windowsHide:true,env:{...process.env,MONGOMS_VERSION:'7.0.24',NODE_TEST_CONTEXT:undefined}});let output='';child.stdout.on('data',b=>output+=b);child.stderr.on('data',b=>output+=b);child.on('error',rej);child.on('exit',code=>res({code,output}));});}

test('published module tests run over HTTP against a reference and reject broken service ownership',{timeout:120000},async t=>{
 const parent=resolve('.data');await mkdir(parent,{recursive:true});const folder=await mkdtemp(resolve(parent,'alumni-modules-'));
 t.after(()=>rm(folder,{recursive:true,force:true}));
 const files=alumniStarter();
 for(const [path,source] of Object.entries(files)){await mkdir(dirname(resolve(folder,path)),{recursive:true});await writeFile(resolve(folder,path),source);}
 const {pathToFileURL}=await import('node:url');const reference=pathToFileURL(resolve('tests/fixtures/alumni-module-reference.mjs')).href;
 for(const module of alumniModules){
  for(const [key] of module.operations){
   await writeFile(resolve(folder,`server/modules/${module.key}/services/${key}.js`),`import {executeOperation} from ${JSON.stringify(reference)};export const execute=args=>executeOperation(${JSON.stringify(module.key)},${JSON.stringify(key)},args);`);
   await writeFile(resolve(folder,`server/modules/${module.key}/routes/${key}.js`),`import {routerFor} from ${JSON.stringify(reference)};export const createRouter=args=>routerFor(${JSON.stringify(module.key)},${JSON.stringify(key)},args);`);
  }
  await writeFile(resolve(folder,`server/modules/${module.key}/app.js`),`import {moduleFor} from ${JSON.stringify(reference)};export const createModule=args=>moduleFor(${JSON.stringify(module.key)},args);`);
 }
 const paths=Object.keys(alumniModuleTests()).filter(p=>!p.includes('.mongo.'));
 let result=await run(folder,['--test',...paths]);assert.equal(result.code,0,result.output);
 if(process.env.TEST_MONGODB_URI){
  for(const module of alumniModules)for(const name of module.entities)await writeFile(resolve(folder,`server/modules/${module.key}/models/${name}.js`),`import mongoose from 'mongoose';const schema=new mongoose.Schema({ownerId:{type:String,required:true},createdAt:{type:Date,required:true},updatedAt:{type:Date,required:true}});schema.index({ownerId:1});export default mongoose.models[${JSON.stringify(name)}]||mongoose.model(${JSON.stringify(name)},schema);`);
  result=await run(folder,['--test','--test-concurrency=1',...Object.keys(alumniModuleTests()).filter(p=>p.includes('.mongo.'))]);assert.equal(result.code,0,result.output);
 }
 await writeFile(resolve(folder,'server/modules/directory/services/save.js'),"export async function execute(){return {id:'forged',name:'not validated'};}");
 result=await run(folder,['--test','course-tests/directory.test.js']);assert.notEqual(result.code,0);assert.match(result.output,/Anonymous service calls|Missing expected rejection/);
 // Future unfinished placeholders must never run in a Level 3 assessment.
 await writeFile(resolve(folder,'course-tests/onboarding.test.js'),"import test from 'node:test';test('fixture onboarding',()=>{});");
 for(const path of Object.keys(files).filter(p=>p.startsWith('tests/')&&!p.includes('/modules/')))await writeFile(resolve(folder,path),"import test from 'node:test';test('fixture existing',()=>{});");
 result=await run(folder,['course/run-tests.js']);assert.equal(result.code,0,result.output);assert.doesNotMatch(result.output,/directory:|mentorship:/);
});
