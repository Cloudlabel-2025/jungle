import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { models, connect, createModels } from '../lib/db.js';
import { snapshotReads } from '../lib/snapshot-reads.js';
import { runWithCollege } from '../lib/college-context.js';

test('batched reads preserve scoped records, order, existing limits and fresh changes without leaking hidden fields', { skip: !process.env.TEST_MONGODB_URI, timeout:120000 }, async () => {
  const uri=new URL(process.env.TEST_MONGODB_URI);uri.pathname=`/snapshot_reads_${Date.now()}`;process.env.MONGODB_URI=uri.toString();
  await connect();
  try {
    for(const model of [models.Task,models.Journal,models.ProjectEvent,models.PrivateReportFile])await model.init();
    await models.Task.insertMany([0,1,2,3].map(i=>({_id:`task-${i}`,teamId:i===3?'foreign':'own',assigneeId:'player',title:`Task ${i}`,status:'Backlog',dueAt:new Date(2000000000000+i*60000)})));
    await models.Journal.insertMany([0,1,2,3].map(i=>({_id:`journal-${i}`,userId:i===3?'foreign':'player',teamId:'own',day:`2026-12-${10+i}`,workDone:`Work ${i}`,learnings:'Retained learning',tomorrowPlan:'Retained plan',submittedAt:new Date(1900000000000+i*60000)})));
    await models.ProjectEvent.insertMany([0,1,2].map(i=>({_id:`event-${i}`,teamId:'own',attemptId:'pinned',actorId:'player',kind:i===2?'TASK_UPDATED':'REVIEWED',details:{pinnedVersion:1},createdAt:new Date(1900000000000+i*60000)})));
    await models.PrivateReportFile.create({_id:'hidden-by-default',cohortId:'alpha',bytes:Buffer.from('private bytes must stay excluded'),sha256:'synthetic-sha'});
    const specs=[{key:'tasks',model:'Task',filter:{teamId:'own'},sort:{dueAt:1}},
      {key:'journals',model:'Journal',filter:{userId:'player'},sort:{submittedAt:-1},limit:2},
      {key:'events',model:'ProjectEvent',filter:{teamId:'own',kind:{$nin:['TASK_UPDATED','REASSIGNED']}},sort:{createdAt:1}},
      {key:'files',model:'PrivateReportFile',filter:{cohortId:'alpha'}}];
    const expected=Object.fromEntries(await Promise.all(specs.map(async read=>{
      let query=models[read.model].find(read.filter);if(read.sort)query=query.sort(read.sort);if(read.limit)query=query.limit(read.limit);
      return [read.key,await query.lean()];
    })));
    const before=JSON.stringify(await models.ProjectEvent.find().sort({_id:1}).lean());
    assert.deepEqual(await snapshotReads(specs),expected);
    assert.equal((await snapshotReads(specs)).files[0].bytes,undefined);
    await models.Journal.updateOne({_id:'journal-2'},{$set:{workDone:'Fresh corrected evidence'}});
    assert.equal((await snapshotReads(specs)).journals[0].workDone,'Fresh corrected evidence');
    const emptyRoot=await snapshotReads([{key:'missing',model:'Task',filter:{teamId:'missing'}},specs[1]]);
    assert.deepEqual(emptyRoot.missing,[]);assert.equal(emptyRoot.journals.length,2);
    assert.equal(JSON.stringify(await models.ProjectEvent.find().sort({_id:1}).lean()),before);
    const text='Preserved history.'.padEnd(1024*1024,'x');
    await models.ProjectEvent.insertMany(Array.from({length:17},(_,i)=>({_id:`large-${i}`,teamId:'large-history',attemptId:'old-attempt',actorId:'player',kind:'REVIEWED',details:{text},createdAt:new Date(1900000000000+i*60000)})));
    const large=await snapshotReads([{key:'history',model:'ProjectEvent',filter:{teamId:'large-history'},sort:{createdAt:1}},specs[0]]);
    assert.equal(large.history.length,17);assert.equal(large.history[16].details.text.length,1024*1024);assert.equal(large.tasks.length,3);
  } finally { await mongoose.connection.dropDatabase();await mongoose.disconnect();globalThis.__codewildMongo=null; }
});

test('union cursors resolve inside each college database, including identical IDs and concurrent contexts', {skip:!process.env.TEST_MONGODB_URI,timeout:120000},async()=>{
  const connections=[];
  try {
    for(const label of ['a','b']) {
      const connection=await mongoose.createConnection(process.env.TEST_MONGODB_URI,{dbName:`snapshot_union_${label}_${Date.now()}`}).asPromise();connections.push(connection);
      const scoped=createModels(connection);await scoped.ProjectEvent.init();await scoped.Progress.init();
      await scoped.ProjectEvent.create({_id:'same-event',teamId:'same-team',attemptId:'same-attempt',actorId:'same-user',kind:'REVIEWED',details:{college:label}});
      await scoped.Progress.create({_id:'same-progress',userId:'same-user',moduleId:`module-${label}`});
    }
    const contexts=connections.map((connection,i)=>({connection,models:createModels(connection),college:{_id:`college-${i}`}}));
    const values=await Promise.all(contexts.map(context=>runWithCollege(context,()=>snapshotReads([
      {key:'events',model:'ProjectEvent',filter:{teamId:'same-team'}},{key:'progress',model:'Progress',filter:{userId:'same-user'}},
    ]))));
    assert.equal(values[0].events[0].details.college,'a');assert.equal(values[1].events[0].details.college,'b');
    assert.equal(values[0].progress[0].moduleId,'module-a');assert.equal(values[1].progress[0].moduleId,'module-b');
  } finally {for(const connection of connections){await connection.dropDatabase();await connection.close();}}
});
