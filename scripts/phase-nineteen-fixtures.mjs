// Synthetic-only helpers. No dotenv, provisioning, adoption or live DB fallback.
import { randomBytes } from 'node:crypto';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { models } from '../lib/db.js';
import { pilotFixture } from '../tests/academy-fixture.mjs';
import { fixtureConfig } from '../tests/day-one-fixture.mjs';
import { initialDays } from '../lib/week-one-rules.js';
import { SCHEDULED_BASELINE_POLICY } from '../lib/day-one-policy.js';
import { day } from '../lib/pilot-calendar.js';
import { hashPassword } from '../lib/password.js';
export const pause=ms=>new Promise(r=>setTimeout(r,ms));
export async function disposableReplica(){return MongoMemoryReplSet.create({binary:{version:'7.0.24'},replSet:{count:1,storageEngine:'wiredTiger'}});}
export function fixtureEnvironment(replica,name){
 const env={};
 for(const key of ['PATH','SystemRoot','SystemDrive','WINDIR','TEMP','TMP','USERPROFILE','APPDATA','LOCALAPPDATA','PROGRAMDATA','COMSPEC','USERNAME','USERDOMAIN','HOMEDRIVE','HOMEPATH','OS','NUMBER_OF_PROCESSORS','PROCESSOR_ARCHITECTURE','PROGRAMFILES','PROGRAMFILES(X86)'])if(process.env[key])env[key]=process.env[key];
 for(const key of ['SMTP_HOST','SMTP_PORT','SMTP_USER','SMTP_PASS','SMTP_TENANT_ID','SMTP_CLIENT_ID','SMTP_CLIENT_SECRET','CMS_EMAIL_FROM','CMS_PUBLIC_ORIGIN','LIVEKIT_URL','LIVEKIT_API_KEY','LIVEKIT_API_SECRET','MONITOR_JOB_SECRET','BLOB_READ_WRITE_TOKEN','CRON_SECRET','WEEK1_NOTIFICATION_WEBHOOK_URL','WEEK1_NOTIFICATION_WEBHOOK_TOKEN','GITHUB_CLIENT_ID','GITHUB_CLIENT_SECRET','GITHUB_CALLBACK_URL','COLLEGE_ROOT_DOMAIN','ROOT_DOMAIN'])env[key]='';
 for(const key of ['MONITOR_S3_BUCKET','MONITOR_S3_REGION','MONITOR_S3_ACCESS_KEY','MONITOR_S3_SECRET_KEY','MONITOR_S3_ENDPOINT'])env[key]='';
 const uri=replica.getUri(name);assertDisposableUri(replica,uri);
 return {...env,MONGODB_URI:uri,MASTER_MONGODB_URI:uri,TENANT_MONGODB_URI:uri,MASTER_DB_NAME:`${name}_registry`,
  SESSION_SECRET:randomBytes(48).toString('hex'),DEMO_MODE:'false',TENANCY_ENABLED:'false',MONITOR_RECORDING_ENABLED:'false',WEEK1_COLLEGE_CONTACTS_JSON:'{}'};
}
export function assertDisposableUri(replica,uri){
 const expected=new URL(replica.getUri('safety')),actual=new URL(uri);
 if(actual.protocol!=='mongodb:'||actual.hostname!=='127.0.0.1'||actual.host!==expected.host||!/^\/p19_[a-z0-9_]+$/.test(actual.pathname))throw Error('Phase 19 permits only owned disposable replica databases.');
}
export async function questFixture(teams=5,{credentials=false}={}){
 const f=await pilotFixture(teams),now=new Date(),date=day(now,{timeZone:'Asia/Kolkata'});
 const groups=f.teams.map((g,i)=>({...g,name:`Synthetic group ${i}`,commanderId:f.mc._id}));
 const config={...fixtureConfig(),version:1,durationMinutes:90,baselinePolicy:SCHEDULED_BASELINE_POLICY,day:date,
  officialStart:new Date(+now-2*3600000).toISOString(),closingCutoff:new Date(+now+3600000).toISOString()};
 await models.WeekOneProgram.updateOne({_id:f.cohortId},{$set:{'data.progressionMode':'SCHEDULED','data.groups':groups}});
 const days=initialDays();days[0]={...days[0],state:'OPEN',content:config,openedAt:config.officialStart,scheduledEnd:config.closingCutoff};
 await models.WeekOneRelease.create({_id:f.cohortId,revision:1,days});
 await models.DayOneSetup.create({_id:f.cohortId,revision:1,released:config});
 await models.DayOneRecord.insertMany(f.gamers.map(g=>({_id:`baseline:${g._id}`,cohortId:f.cohortId,userId:g._id,version:1,
  data:{config,submissions:[{id:`baseline-${g._id}`,url:'https://example.invalid/synthetic',at:config.officialStart}],
   questSeal:{revision:`baseline-${g._id}`},verification:{revision:`baseline-${g._id}`,status:'VERIFIED',actorId:f.cc._id},
   startedAt:config.officialStart,deadline:new Date(+now-3600000).toISOString(),ledger:[],assessment:{total:0,max:33}}})));
 await models.QuestWeek.create({_id:'p19-week',cohortId:f.cohortId,week:1,state:'OPEN',version:0,data:{policy:'scheduled-quest-v1',groups,
  reference:{kind:'TEMPORARY_GROUPS'},calendar:{timeZone:'Asia/Kolkata',startMinute:0,weekdays:[0,1,2,3,4,5,6],holidays:[]},from:date,to:date}});
 const password='Disposable-Phase19-only-2026!';
 if(credentials){const passwordHash=await hashPassword(password);await models.Credential.insertMany([...f.gamers,f.cc,f.mc].map(u=>({_id:u._id,passwordHash,mustChangePassword:false})));}
 return {...f,groups,password,now};
}
