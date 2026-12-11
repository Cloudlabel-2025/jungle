import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { models, connect } from '../lib/db.js';
import { reconcile } from '../lib/engine.js';
import { ist } from '../lib/rules.js';

test('queued settlement rechecks newly due work, preserves its frozen deadline and releases failures', { skip:!process.env.TEST_MONGODB_URI,timeout:120000 }, async()=>{
  const uri=new URL(process.env.TEST_MONGODB_URI);uri.pathname=`/settlement_turns_${Date.now()}`;process.env.MONGODB_URI=uri.toString();await connect();
  let original,release;
  try {
    for(const model of Object.values(models))await model.init();
    await models.User.create({_id:'person',name:'Synthetic person',email:'person@example.invalid',role:'GAMER',lastSettledDay:ist(new Date(Date.now()-86400000)).day});
    original=models.User.exists;let entered;
    const started=new Promise(resolve=>entered=resolve),gate=new Promise(resolve=>release=resolve);let once=true;
    models.User.exists=async function(...args){const value=await original.apply(this,args);if(once){once=false;entered();await gate;}return value;};
    const first=reconcile(['person']);await started;
    const second=reconcile(['person']);
    const dueAt=new Date(Date.now()-60000);
    await models.Task.create({_id:'newly-due',teamId:'team',assigneeId:'person',title:'Preserve this frozen deadline',status:'Backlog',dueAt});
    release();await Promise.all([first,second]);models.User.exists=original;original=null;
    const task=await models.Task.findById('newly-due').lean();assert.equal(task.deadlineChecked,true);assert.equal(+task.dueAt,+dueAt);
    assert.equal(task.assigneeId,'person');assert.equal(await models.Energy.countDocuments({eventKey:'deadline:newly-due'}),1);
    await reconcile(['person']);assert.equal(await models.Energy.countDocuments({eventKey:'deadline:newly-due'}),1);
    const originalTask=models.Task.exists;let fails=true;
    models.Task.exists=async function(...args){if(fails){fails=false;throw Error('Injected settlement read failure');}return originalTask.apply(this,args);};
    try{const failed=reconcile(['person']);const recovered=reconcile(['person']);await assert.rejects(failed,/Injected/);await recovered;}
    finally{models.Task.exists=originalTask;}
  } finally {
    release?.();if(original)models.User.exists=original;
    await mongoose.connection.dropDatabase();await mongoose.disconnect();globalThis.__codewildMongo=null;
  }
});
