// Disposable UI verification only. No workspace env file or live database.
process.env.TENANCY_ENABLED = 'false';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { pilotFixture, sprintConfig } from '../tests/academy-fixture.mjs';
import { models } from '../lib/db.js';
import { academyAction } from '../lib/academy.js';
import { hashPassword } from '../lib/password.js';
import { defaultAvatar } from '../lib/avatar.js';
import partA from '../lib/pilot-manifests.json' with {type:'json'};
const replica=await MongoMemoryReplSet.create({binary:{version:'7.0.24'},replSet:{count:1,storageEngine:'wiredTiger'}});
process.env.MONGODB_URI=replica.getUri('phase_four_disposable');
let server;
const close=async()=>{server?.kill();await mongoose.disconnect();await replica.stop();};
try {
  const f=await pilotFixture(2);
  await models.User.updateMany({cohortId:f.cohortId},{$set:{avatar:defaultAvatar(),rewardVersion:2,hp:5,energy:3}});
  for(const user of [f.gamers[0],f.gamers[5],f.mc,f.cc])
    await models.Credential.create({_id:user._id,passwordHash:await hashPassword('Fictional-QA-2026!')});
  const config=sprintConfig(f.teams.slice(0,1),f.mc);
  await models.PilotSprint.create({_id:'phase4-preview',cohortId:f.cohortId,state:'PREVIEW',version:1,createdAt:new Date(),data:{...config,template:partA.sprints[0],acceptances:[],gates:[],teams:config.teams.map(t=>({...t,kickoff:null}))}});
  await academyAction(f.gamers[5],{teamId:f.teams[1].id,action:'ENTER_LEVEL',level:1});
  server=spawn(process.execPath,['node_modules/next/dist/bin/next','start','--hostname','127.0.0.1','--port','3194'],{windowsHide:true,stdio:'inherit',env:{...process.env,TENANCY_ENABLED:'false',MONGODB_URI:process.env.MONGODB_URI,SESSION_SECRET:randomBytes(48).toString('hex'),APP_ORIGIN:'http://127.0.0.1:3194',DEMO_MODE:'false',WEEK1_NOTIFICATION_WEBHOOK_URL:'',WEEK1_NOTIFICATION_WEBHOOK_TOKEN:'',WEEK1_COLLEGE_CONTACTS_JSON:'{}',BLOB_READ_WRITE_TOKEN:'',NEXT_TELEMETRY_DISABLED:'1'}});
  server.once('exit',async()=>{await close();process.exit();});
  process.once('SIGINT',async()=>{await close();process.exit();});
  console.log('Disposable Phase 4 UI: http://127.0.0.1:3194 — g0@pilot.invalid sprint / g5@pilot.invalid academy / mc@pilot.invalid staff. Fictional password: Fictional-QA-2026!');
}catch(e){console.error(e);await close();process.exitCode=1;}
