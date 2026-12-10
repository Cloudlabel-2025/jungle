import mongoose from 'mongoose';import {mongoNetworkOptions} from '../lib/mongo-network.js';
const c=new mongoose.mongo.MongoClient(process.env.TENANT_MONGODB_URI||process.env.MONGODB_URI,{...mongoNetworkOptions(),serverSelectionTimeoutMS:8000});
try{await c.connect();const db=c.db('jng_7bc4fa0f0a2e4ff2abcabea7b4627c0b');
const p=(await db.collection('weekoneprograms').findOne({_id:'alpha'}))?.data;
const e=await db.collection('academyenrollments').findOne({cohortId:'alpha'});
const r=await db.collection('weekonereleases').findOne({_id:'alpha'});
console.log(JSON.stringify({progressionMode:p?.progressionMode,signoff:!!p?.signoff,rules:p?.rules?.length,faq:p?.faq?.length,groups:p?.groups?.length,rounds:p?.rounds?.length,challenges:p?.challenges?.length,settingsKeys:Object.keys(p?.settings||{}),membershipOverrideSizes:Object.values(p?.teamMembershipOverrides||{}).map(t=>t.members?.length),academy:{curriculum:e?.curriculumVersion,reviewPolicy:e?.staffReviewPolicy,levels:e?.definition?.levels?.map(l=>({number:l.number,title:l.title,name:l.name,kind:l.kind,released:l.released,keys:Object.keys(l)})),projectVersion:e?.definition?.projectVersion},days:r?.days?.map(d=>({day:d.day,contentSource:d.contentSource,activities:d.content?.activities?.map(a=>({id:a.id,kind:a.kind,questionCount:a.questions?.length,keys:Object.keys(a)})),classes:d.classes?.length,agenda:!!d.agenda}))}));
const histories=await db.collection('weekonelearners').find({cohortId:'alpha'},{projection:{data:1}}).toArray();console.log(JSON.stringify({learnerDataKeys:histories.map(h=>Object.keys(h.data||{}))}));
}catch(e){console.log(JSON.stringify({error:e.code||e.name}));process.exitCode=1;}finally{await c.close();}
