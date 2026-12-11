import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { models,connect,transaction } from '../lib/db.js';
import { pilotFixture } from './academy-fixture.mjs';
import { sendTeamMessage } from '../lib/team-messages.js';

test('message turns deliver concurrent sends once and recheck queued users after revocation', {skip:!process.env.TEST_MONGODB_URI,timeout:120000},async()=>{
 const uri=new URL(process.env.TEST_MONGODB_URI);uri.pathname=`/message_turns_${Date.now()}`;process.env.MONGODB_URI=uri.toString();await connect();
 let original,unblock;
 try{
  const f=await pilotFixture(5);
  await Promise.all(f.gamers.map(g=>sendTeamMessage(g,{message:`Concurrent post ${g._id}`,requestId:`turn-${g._id}`})));
  assert.equal(await models.Message.countDocuments(),25);assert.equal(await models.MessageDispatch.countDocuments(),25);
  const before=await models.Message.countDocuments();
  await Promise.all(Array.from({length:8},()=>sendTeamMessage(f.gamers[0],{message:'One retried post',requestId:'turn-identical-retry'})));
  assert.equal(await models.Message.countDocuments(),before+1);
  // Hold the first transaction after access checks; the second request waits
  // outside its transaction and must observe the intervening account change.
  original=models.Cohort.updateOne;let entered;
  const started=new Promise(r=>entered=r),gate=new Promise(r=>unblock=r);let once=true;
  models.Cohort.updateOne=async function(...args){if(once){once=false;entered();await gate;}return original.apply(this,args);};
  const first=sendTeamMessage(f.gamers[0],{message:'Hold this transaction',requestId:'turn-held-request'});
  await started;
  const queued=sendTeamMessage(f.gamers[1],{message:'Revoked before execution',requestId:'turn-revoked-request'});
  // Attach rejection handling before releasing, avoiding unhandled rejections.
  const denied=assert.rejects(queued,e=>[401,403].includes(e.status));
  await models.User.updateOne({_id:f.gamers[1]._id},{$set:{active:false}});
  unblock();await first;await denied;models.Cohort.updateOne=original;original=null;
  assert.equal(await models.Message.countDocuments({requestId:'turn-revoked-request'}),0);
  await assert.rejects(sendTeamMessage(f.gamers[0],{message:'',requestId:'turn-invalid-request'}));
  await sendTeamMessage(f.gamers[0],{message:'Queue still works after failure',requestId:'turn-after-failure'});
  const count=await models.Message.countDocuments();
  await assert.rejects(transaction(async session=>{await sendTeamMessage(f.gamers[0],{message:'Outer rollback',requestId:'turn-outer-rollback'},{session});throw Error('intentional outer rollback');}),/intentional outer rollback/);
  assert.equal(await models.Message.countDocuments(),count);
 }finally{unblock?.();if(original)models.Cohort.updateOne=original;await mongoose.disconnect();globalThis.__codewildMongo=null;}
});
