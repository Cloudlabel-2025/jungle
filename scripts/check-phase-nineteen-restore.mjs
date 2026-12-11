import assert from 'node:assert/strict';
import { d05Status } from './programme-decision-status.mjs';
import { createHash,randomUUID } from 'node:crypto';
import { mkdir,readFile,writeFile,cp,unlink } from 'node:fs/promises';
import { resolve,join } from 'node:path';
import mongoose from 'mongoose';
import { performance } from 'node:perf_hooks';
import { createModels } from '../lib/db.js';
import { runWithCollege } from '../lib/college-context.js';
import { backupDatabase,restoreBackup,inventoryDatabase } from '../lib/college-admin.js';
import { questAction,questSnapshot } from '../lib/question-quest.js';
import { sendTeamMessage,teamMessagesSnapshot } from '../lib/team-messages.js';
import { discussionChannel } from '../lib/group-discussion.js';
import { hashPassword,checkPassword } from '../lib/password.js';
import { disposableReplica,fixtureEnvironment,assertDisposableUri,questFixture } from './phase-nineteen-fixtures.mjs';
const {BSON}=mongoose.mongo,sha=b=>createHash('sha256').update(b).digest('hex');
const replica=await disposableReplica(),prefix=`p19_b_${randomUUID().replaceAll('-','')}`;
Object.assign(process.env,fixtureEnvironment(replica,prefix));
const directory=resolve('.data/phase-nineteen-backups',prefix),connections=[],owned=new Set(),checks=[];
const result={syntheticOnly:true,externalServices:'BLOCKED',d05:d05Status,databases:[],checks};
async function connection(name){assertDisposableUri(replica,replica.getUri(name));owned.add(name);const c=await mongoose.createConnection(replica.getUri(name)).asPromise();connections.push(c);return c;}
function expect(label,fn){return Promise.resolve().then(fn).then(()=>checks.push(label));}
// Validate the complete artifact before restoreBackup can create any collection.
async function preflight(dir){
 const manifest=BSON.deserialize(await readFile(join(dir,'manifest.bson'))),names=new Set();
 assert.ok(Array.isArray(manifest.collections)&&manifest.collections.length>0);
 for(const item of manifest.collections){
  assert.match(item.name,/^[a-zA-Z0-9_.-]+$/);assert.ok(!item.name.startsWith('system.')&&!names.has(item.name));names.add(item.name);
  const bytes=await readFile(join(dir,`${item.name}.bson`));assert.equal(sha(bytes),item.sha256);
  let count=0;for(let offset=0;offset<bytes.length;){assert.ok(bytes.length-offset>=4);const size=bytes.readInt32LE(offset);assert.ok(size>=5&&offset+size<=bytes.length);BSON.deserialize(bytes.subarray(offset,offset+size));count++;offset+=size;}
  assert.equal(count,item.count);assert.ok(Array.isArray(item.indexes));
 }
 return manifest;
}
async function safeRestore(target,dir){assert.ok(owned.has(target.name)&&target.name.includes('_restore'));await preflight(dir);return restoreBackup(target,dir);}
try{
 await mkdir(directory,{recursive:true});await mkdir('artifacts/phase-nineteen',{recursive:true});
 const registry=await connection(`${prefix}_registry`),sources=[],contexts=[];
 await registry.db.collection('colleges').createIndex({slug:1},{unique:true});
 const fixturePassword='Private-disposable-registry-2026!';
 await registry.db.collection('platformadmins').insertOne({_id:'fixture-admin',email:'fixture@registry.invalid',passwordHash:await hashPassword(fixturePassword)});
 await registry.db.collection('platformsessions').createIndex({expiresAt:1},{expireAfterSeconds:0});
 await registry.db.collection('platformsessions').insertOne({_id:'fixture-session',adminId:'fixture-admin',expiresAt:new Date(Date.now()+86400000)});
 for(let i=0;i<2;i++){
  const c=await connection(`${prefix}_tenant${i}`),ctx={connection:c,models:createModels(c),college:{_id:`college-${i}`,dbName:c.name}};contexts.push(ctx);sources.push(c);
  await runWithCollege(ctx,async()=>{
   const f=await questFixture(1,{credentials:true});ctx.fixture=f;
   await questAction(f.gamers[0],'submit',{week:1,entryKind:'HELP',text:`Private synthetic college ${i} question`,requestId:'p19-restore-question'});
   await sendTeamMessage(f.gamers[0],{discussionWeek:1,teamId:discussionChannel(f.cohortId,1,f.groups[0].id),message:`Private college ${i} message`,requestId:'p19-message-key'});
   await ctx.models.PrivateReportFile.create({_id:'same-file',cohortId:f.cohortId,bytes:Buffer.from(`Synthetic private report ${i}`),sha256:sha(Buffer.from(`Synthetic private report ${i}`))});
   await c.db.collection('restore_expiry_fixture').createIndex({expiresAt:1},{expireAfterSeconds:0});
   const boundary=new Date(Date.now()+86400000);ctx.boundary=boundary;
   await c.db.collection('restore_expiry_fixture').insertMany([{_id:'boundary',expiresAt:boundary},{_id:'future',expiresAt:new Date(+boundary+1)}]);
   await c.db.createCollection('restore_options_fixture',{validator:{value:{$type:'string'}},validationLevel:'strict'});
   await c.db.collection('restore_options_fixture').insertOne({_id:'settings',value:'unchanged policy'});
  });
  await registry.db.collection('colleges').insertOne({_id:`college-${i}`,slug:`p19-${i}`,dbName:c.name,status:'ACTIVE'});
 }
 const sourceInventories=await Promise.all([registry,...sources].map(inventoryDatabase));
 for(const [i,source]of [registry,...sources].entries()){
  const dir=join(directory,`source${i}`),target=await connection(`${prefix}_restore${i}`),start=performance.now();
  const saved=await backupDatabase(source,dir);await safeRestore(target,dir);
  const restored=await inventoryDatabase(target);assert.deepEqual(restored.collections,saved.collections);
  result.databases.push({kind:i?'tenant':'registry',collections:saved.collections.length,documents:saved.collections.reduce((n,c)=>n+c.count,0),backupAndRestoreMs:Math.round(performance.now()-start),verified:true});
  if(i){
   const ctx=contexts[i-1],restoredContext={...ctx,connection:target,models:createModels(target)};
   await runWithCollege(restoredContext,async()=>{
    assert.equal((await questSnapshot(ctx.fixture.gamers[0])).questions[0].text,`Private synthetic college ${i-1} question`);
    const messages=await teamMessagesSnapshot(ctx.fixture.gamers[0],{discussionWeek:1});assert.equal(messages.messages[0].message,`Private college ${i-1} message`);
    const file=await restoredContext.models.PrivateReportFile.findById('same-file').select('+bytes').lean();assert.equal(sha(file.bytes.buffer||file.bytes),file.sha256);
    const credential=await restoredContext.models.Credential.findById(ctx.fixture.gamers[0]._id).lean();assert.ok(await checkPassword(ctx.fixture.password,credential.passwordHash));
   });
   checks.push(`tenant ${i}: Quest, discussion, private bytes and credential verification after restore`);
   const ttl=(await target.db.collection('restore_expiry_fixture').indexes()).find(x=>x.expireAfterSeconds!==undefined);assert.equal(ttl.expireAfterSeconds,0);
   const expired=await target.db.collection('restore_expiry_fixture').find({expiresAt:{$lte:ctx.boundary}}).toArray();assert.deepEqual(expired.map(x=>x._id),['boundary']);checks.push(`tenant ${i}: TTL definition and expiry boundary retained`);
  }else await expect('registry mappings and unique indexes preserved',async()=>{
   assert.equal(await target.db.collection('colleges').countDocuments(),2);await assert.rejects(target.db.collection('colleges').insertOne({_id:'duplicate',slug:'p19-0'}),e=>e.code===11000);
   assert.ok(await checkPassword(fixturePassword,(await target.db.collection('platformadmins').findOne({_id:'fixture-admin'})).passwordHash));
   assert.equal((await target.db.collection('platformsessions').findOne({_id:'fixture-session'})).adminId,'fixture-admin');
  });
 }
 for(const kind of ['corrupt','truncated','missing']){
  const altered=join(directory,kind);await cp(join(directory,'source1'),altered,{recursive:true});
  const manifest=BSON.deserialize(await readFile(join(altered,'manifest.bson'))),item=manifest.collections.find(c=>c.count>0),file=join(altered,`${item.name}.bson`),bytes=await readFile(file);
  if(kind==='missing')await unlink(file);else if(kind==='truncated')await writeFile(file,bytes.subarray(0,Math.max(0,bytes.length-1)));else{bytes[bytes.length-1]^=1;await writeFile(file,bytes);}
  const target=await connection(`${prefix}_restore_${kind}`);await assert.rejects(safeRestore(target,altered));assert.equal((await target.db.listCollections().toArray()).length,0);checks.push(`${kind} backup refused before target writes`);
 }
 const finalInventories=await Promise.all([registry,...sources].map(inventoryDatabase));assert.deepEqual(finalInventories,sourceInventories);checks.push('all source contents, collection options and indexes unchanged');
 result.passed=true;result.actualProviderRestore=false;result.fixtureBackups=directory;
 await writeFile('artifacts/phase-nineteen/19b-restore.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result));
}catch(e){await writeFile('artifacts/phase-nineteen/19b-failure.txt',e.stack);throw e;}
finally{for(const c of connections)await c.close();await mongoose.disconnect();await replica.stop();}
