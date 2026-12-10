import mongoose from 'mongoose';
import {mongoNetworkOptions} from '../lib/mongo-network.js';
import {writeFile} from 'node:fs/promises';
const clients=[]; const output=[];
const keys=x=>x?Object.keys(x):[];
const tally=rows=>rows.reduce((a,r)=>(a[r.state||'UNSET']=(a[r.state||'UNSET']||0)+1,a),{});
try{
 const opts={...mongoNetworkOptions(),serverSelectionTimeoutMS:8000,maxPoolSize:2};
 const reg=new mongoose.mongo.MongoClient(process.env.MASTER_MONGODB_URI||process.env.MONGODB_URI,opts);clients.push(reg);await reg.connect();
 const colleges=await reg.db(process.env.MASTER_DB_NAME||'jungle_platform').collection('colleges').find({slug:{$in:['chc','college-for-test']}}).toArray();
 for(const college of colleges){
  const c=new mongoose.mongo.MongoClient(college.connectionProfile==='LEGACY'?process.env.MONGODB_URI:process.env.TENANT_MONGODB_URI||process.env.MONGODB_URI,opts);clients.push(c);await c.connect();const db=c.db(college.dbName); const cohortId='alpha';
  const users=await db.collection('users').find({role:'GAMER',cohortId},{projection:{_id:1,active:1,teamId:1}}).toArray();
  const p=(await db.collection('weekoneprograms').findOne({_id:cohortId}))?.data;
  const release=await db.collection('weekonereleases').findOne({_id:cohortId});
  const setup=await db.collection('dayonesetups').findOne({_id:cohortId});
  const sprints=await db.collection('pilotsprints').find({cohortId}).toArray();
  const enroll=await db.collection('academyenrollments').find({cohortId}).toArray();
  const summary={college:college.slug,cohort:await db.collection('cohorts').findOne({_id:cohortId},{projection:{_id:1,name:1,currentWeek:1,startDate:1}}),players:{total:users.length,active:users.filter(u=>u.active!==false).length},program:p?{keys:keys(p),progressionPolicy:p.progressionPolicy,locked:p.locked,correction:!!p.correction,publications:p.publications?.length||0,rules:Array.isArray(p.rules)?p.rules.length:keys(p.rules),days:Array.isArray(p.days)?p.days.map(d=>({day:d.day,keys:keys(d),state:d.state,approved:!!d.approval})):keys(p.days),recovery:{keys:keys(p.recovery),published:!!p.recovery?.published,participants:p.recovery?.participants?.length||0},flightGraduation:{policy:p.flightGraduation?.policy,entries:keys(p.flightGraduation?.entries).length,releases:p.flightGraduation?.releases?.map(r=>({at:r.at,releasedAt:r.releasedAt,teams:r.teams?.map(t=>({id:t.id,members:t.members?.length}))}))}}:null,
  weekOneRelease:release?{revision:release.revision,days:release.days?.map(d=>({day:d.day,state:d.state,date:d.date,officialStart:d.officialStart,scheduledEnd:d.scheduledEnd,keys:keys(d),contentKeys:keys(d.content)}))}:null,
  dayOne:setup?{draft:!!setup.draft,released:!!setup.released,revision:setup.revision,releasedKeys:keys(setup.released)}:null,
  sprints:sprints.map(s=>({id:s._id,state:s.state,number:s.data.number,approval:!!s.data.approval,createdAt:s.createdAt,kickoffStart:s.data.kickoffStart,kickoffEnd:s.data.kickoffEnd,dueAt:s.data.dueAt,teams:s.data.teams?.map(t=>({id:t.teamId,members:t.members?.length,kickoff:!!t.kickoff})),keys:keys(s.data)})),
  academy:enroll.map(e=>({id:e._id,teamId:e.teamId,curriculum:e.curriculumVersion,roster:e.roster?.length,createdAt:e.createdAt,definitionKeys:keys(e.definition)})),collections:{}};
  for(const name of ['pilottasks','pilotreviews','pilotclients','pilotdailies','pilotledgers','pilotpolicies','pilotevidences','pilotbatches','pilotrecoveries','pilotbanks','weekoneattempts','dayonerecords','weekonelearners','weekonetickets','weekonebatches','weekonedeliveries','weekonelevels','flightopenings','crasharrivals','academyworks','academycertificates']){
   const q={cohortId};const rows=await db.collection(name).find(q,{projection:{state:1,level:1,archivedAt:1,data:1}}).toArray();summary.collections[name]={count:rows.length,states:tally(rows)};
   if(name==='academyworks')summary.collections[name].levels=[...new Set(rows.map(r=>r.level))].map(level=>({level,active:tally(rows.filter(r=>r.level===level&&!r.archivedAt)),archived:rows.filter(r=>r.level===level&&r.archivedAt).length}));
   if(name==='weekoneattempts')summary.collections[name].submitted=rows.filter(r=>r.data?.submittedAt||r.data?.submissions?.length).length;
   if(name==='dayonerecords')summary.collections[name].submitted=rows.filter(r=>r.data?.submissions?.length).length;
   if(name==='pilotpolicies')summary.collections[name].types=rows.map(r=>({state:r.state,keys:keys(r.data)}));
  }
  output.push(summary);console.log(JSON.stringify(summary));
 }
 await writeFile('tmp/current-cohort-programme-audit.json',JSON.stringify({checkedAt:new Date().toISOString(),colleges:output},null,2));
}catch(e){console.log(JSON.stringify({error:e.code||e.name}));process.exitCode=1;}finally{for(const c of clients)await c.close();}
