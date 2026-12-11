// Read-only native-driver inspection: no models, indexes, seeding or updates.
import mongoose from 'mongoose';
import { mongoNetworkOptions } from '../lib/mongo-network.js';
import { createHash } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
const clients=[];
const hash=rows=>createHash('sha256').update(mongoose.mongo.BSON.EJSON.stringify(rows.sort((a,b)=>String(a._id).localeCompare(String(b._id))))).digest('hex');
const options={...mongoNetworkOptions(),maxPoolSize:2,serverSelectionTimeoutMS:8000};
try {
  const registry=new mongoose.mongo.MongoClient(process.env.MASTER_MONGODB_URI||process.env.MONGODB_URI,options);
  clients.push(registry);await registry.connect();
  const colleges=await registry.db(process.env.MASTER_DB_NAME||'jungle_platform').collection('colleges').find({},{projection:{slug:1,dbName:1,connectionProfile:1,status:1}}).toArray();
  const output={checkedAt:new Date().toISOString(),readOnly:true,colleges:[]};
  for(const college of colleges){
    if(['DELETING','FAILED','PROVISIONING'].includes(college.status))continue;
    const client=new mongoose.mongo.MongoClient(college.connectionProfile==='LEGACY'?process.env.MONGODB_URI:process.env.TENANT_MONGODB_URI||process.env.MONGODB_URI,options);
    clients.push(client);await client.connect();const db=client.db(college.dbName);
    const cohortRows=await db.collection('cohorts').find({},{projection:{name:1,currentWeek:1}}).toArray();
    const cohorts=[];
    for(const cohort of cohortRows){
      const id=cohort._id;
      const [programs,sprints,enrollments,works,assignments,dayOneSetups,dayOneRecords,researchSelections]=await Promise.all([
        db.collection('weekoneprograms').find({_id:id}).toArray(),
        db.collection('pilotsprints').find({cohortId:id}).toArray(),
        db.collection('academyenrollments').find({cohortId:id}).toArray(),
        db.collection('academyworks').find({cohortId:id},{projection:{enrollmentId:1,teamId:1,userId:1,level:1,state:1,archivedAt:1,version:1,assignmentId:1,seed:1,levelReview:1}}).toArray(),
        db.collection('users').find({cohortId:id},{projection:{role:1,active:1,teamId:1,assignment:1,teamRoleCode:1,teamRoleCodes:1}}).toArray(),
        db.collection('dayonesetups').find({_id:id}).toArray(),
        db.collection('dayonerecords').find({cohortId:id}).toArray(),
        db.collection('researchselections').find({cohortId:id}).toArray(),
      ]);
      const p=programs[0]?.data;
      cohorts.push({id,name:cohort.name,currentWeek:cohort.currentWeek,
        progressionMode:p?.progressionMode||null,graduationPolicy:p?.flightGraduation?.policy||null,
        recoveryPublished:Boolean(p?.recovery?.published),publications:p?.publications?.length||0,
        sprints:sprints.map(s=>({id:s._id,number:s.data?.number,state:s.state,teams:s.data?.teams?.map(t=>({teamId:t.teamId,members:t.members?.length,kickoff:Boolean(t.kickoff)}))})),
        academy:enrollments.map(e=>({id:e._id,teamId:e.teamId,curriculumVersion:e.curriculumVersion,projectVersion:e.definition?.projectVersion,works:works.filter(w=>w.enrollmentId===e._id&&!w.archivedAt).reduce((o,w)=>(o[w.state]=(o[w.state]||0)+1,o),{})})),
        baselineRecords:dayOneRecords.length,
        fingerprints:{programs:hash(programs),sprints:hash(sprints),enrollments:hash(enrollments),works:hash(works),assignments:hash(assignments),dayOneSetups:hash(dayOneSetups),dayOneRecords:hash(dayOneRecords),researchSelections:hash(researchSelections)},
        players:assignments.filter(u=>u.role==='GAMER').length});
    }
    output.colleges.push({college:college.slug,cohorts});
  }
  await writeFile(process.env.PHASE4_AUDIT_OUTPUT||'tmp/phase-four-cohort-inspection.json',JSON.stringify(output,null,2));
  console.log(JSON.stringify(output,null,2));
}catch(error){console.log(JSON.stringify({error:error.code||error.name}));process.exitCode=1;}
finally{for(const client of clients)await client.close();}
