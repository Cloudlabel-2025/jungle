import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import {connect,models} from '../lib/db.js';
import {pilotFixture} from './academy-fixture.mjs';
import {academyAction,academyProject,academySnapshot} from '../lib/academy.js';
import {alumniProjectId} from '../lib/alumni-curriculum.js';
import {canEditProjectFile,projectFilePresentation} from '../lib/alumni-file-rules.js';

test('Mongo-backed progression through all alumni levels retains one project, 25 tasks, ownership and staff gates',
 {skip:!process.env.TEST_MONGODB_URI,timeout:180000},async()=>{
 const uri=new URL(process.env.TEST_MONGODB_URI);uri.pathname=`/alumni_modules_${Date.now()}`;process.env.MONGODB_URI=uri.toString();await connect();
 try {
  const {gamers,teams}=await pilotFixture(1),teamId=teams[0].id,enrollmentId=`academy:${teamId}`;
  await models.User.updateMany({_id:{$in:gamers.slice(4).map(p=>p._id)}},{$set:{active:false}});
  const active=gamers.slice(0,4);
  const enter=level=>academyAction(active[0],{teamId,action:'ENTER_LEVEL',level});
  for(const level of [1,2]){
   await enter(level);await models.AcademyWork.updateMany({enrollmentId,level},{$set:{state:'ACCEPTED',levelReview:{decision:'ACCEPT',stars:3}}});
  }
  let projectId,retained={};
  for(let level=3;level<=10;level++){
   await enter(level);await enter(level);
   const enrollment=await models.AcademyEnrollment.findById(enrollmentId).lean();projectId ||= alumniProjectId(enrollment);assert.equal(alumniProjectId(enrollment),projectId);
   const snapshot=await academySnapshot(active[0],teamId),rows=snapshot.works.filter(w=>w.level===level&&w.core);
   assert.equal(rows.length,25);assert.deepEqual(active.map(p=>rows.filter(w=>w.userId===p._id).length).sort(),[6,6,6,7]);
   let project=await academyProject(active[0],teamId);
   if(level===3){
    const legacyFiles={...project.files};delete legacyFiles['course/level.json'];delete legacyFiles['src/modules/directory/Overview.jsx'];
    legacyFiles['src/pages/Register.jsx']+='\n// retained existing student work';
    await models.AcademyProject.updateOne({_id:projectId},{$set:{files:legacyFiles}});
    project=await academyProject(active[0],teamId);
    assert.ok(project.files['src/modules/directory/Overview.jsx'],'Existing Level 3 players get the full tree on refresh');
    assert.match(project.files['src/pages/Register.jsx'],/retained existing student work/);
    assert.equal(JSON.parse(project.files['course/level.json']).level,3);
   }
   assert.equal(JSON.parse(project.files['course/level.json']).level,level);
   for(const [path,value] of Object.entries(retained))assert.equal(project.files[path],value,'Earlier source is preserved');
   const own=rows.find(w=>w.userId===active[0]._id),other=rows.find(w=>w.userId!==active[0]._id),path=own.brief.artifacts[0],otherPath=other.brief.artifacts[0];
   const scoped=await academyProject(active[0],teamId,undefined,level);
   assert.equal(canEditProjectFile(scoped.fileAccess,path),true,'current-level assigned source is editable');
   assert.equal(canEditProjectFile(scoped.fileAccess,otherPath),false,'teammate source stays read-only');
   assert.equal(projectFilePresentation(scoped.fileAccess,path,level,active[0]._id).taskNumber,own.taskNumber,'file overlay matches the Objectives task number');
   await assert.rejects(academyAction(active[0],{teamId,action:'SAVE_PROJECT',version:project.version,files:{...project.files,[otherPath]:'forged teammate change'}}),e=>e.status===403);
   await assert.rejects(academyAction(active[0],{teamId,action:'SAVE_PROJECT',version:project.version,files:{...project.files,'course/level.json':'{"level":10}'}}),e=>e.status===403);
   const changed={...project.files,[path]:project.files[path]+`\n// player contribution level ${level}`};
   await academyAction(active[0],{teamId,action:'SAVE_PROJECT',version:project.version,files:changed});retained[path]=changed[path];
   await assert.rejects(academyAction(active[0],{teamId,action:'SAVE_PROJECT',version:project.version,files:changed}),e=>e.status===409);
   if(level<10){await assert.rejects(enter(level+1),/previous level/);
    await models.AcademyWork.updateMany({enrollmentId,level},{$set:{state:'ACCEPTED'}});
    await assert.rejects(enter(level+1),/previous level/);
   }
   await models.AcademyWork.updateMany({enrollmentId,level},{$set:{state:'ACCEPTED',levelReview:{decision:'ACCEPT',stars:3}}});
  }
  assert.equal(await models.AcademyWork.countDocuments({enrollmentId,level:{$gte:3},core:true}),200);
  assert.equal(await models.AcademyProject.countDocuments({_id:projectId}),1);
 } finally {await mongoose.connection.dropDatabase();await mongoose.disconnect();}
});
