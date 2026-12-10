// Test-only implementation: never included in the learner starter.
import {Router} from 'express';
import {randomUUID} from 'node:crypto';
import {alumniModules} from '../../lib/alumni-modules.js';
const fail=(status,message='Invalid input')=>{throw Object.assign(Error(message),{status,code:`ERROR_${status}`});};
const text=(v,max)=>{if(typeof v!=='string'||!v.trim()||v.trim().length>max)fail(400);return v.trim();};
const future=(v,now)=>{if(typeof v!=='string'||!Number.isFinite(Date.parse(v))||Date.parse(v)<=now())fail(400);return v;};
const record=(data,actor)=>({id:randomUUID(),ownerId:actor.id,...data});
export async function executeOperation(module,key,{actor,input={},repository,now}){
 const def=alumniModules.find(m=>m.key===module),op=def.operations.find(o=>o[0]===key);
 if(!actor)fail(401);if(!op[4].includes(actor.role))fail(403);
 const col=name=>repository.collection(name), get=async(name,id)=>await col(name).get(id)||fail(404), put=(name,row)=>col(name).put(row);
 const list=async(name,predicate=()=>true)=>({items:(await col(name).list()).filter(predicate),total:(await col(name).list()).filter(predicate).length});
 const paged=async(name,predicate=()=>true)=>{if(!Number.isInteger(input.page)||input.page<1)fail(400);const rows=await list(name,predicate);return {...rows,items:rows.items.slice((input.page-1)*10,input.page*10)};};
 if(module==='directory'){
  if(key==='save'){if('ownerId'in input||!Number.isInteger(input.year)||input.year<1950||input.year>2100)fail(400);return put('profiles',{id:actor.id,ownerId:actor.id,visible:false,...await col('profiles').get(actor.id),name:text(input.name,80),department:text(input.department,80),year:input.year});}
  if(key==='privacy'){if(typeof input.visible!=='boolean')fail(400);return put('profiles',{...await get('profiles',actor.id),visible:input.visible});}
  if(key==='list')return paged('profiles',p=>p.visible&&(!input.q||p.name.toLowerCase().includes(input.q.toLowerCase())));
  if(key==='departments')return {items:[...new Set((await col('profiles').list()).filter(p=>p.visible).map(p=>p.department))].sort()};
  if(key==='detail'){const p=await get('profiles',input.id);if(!p.visible&&p.ownerId!==actor.id)fail(404);return p;}
 }
 if(module==='publishing'){
  if(key==='create'){if('authorId'in input||'state'in input)fail(400);return put('posts',record({title:text(input.title,120),body:text(input.body,10000),authorId:actor.id,state:'pending'},actor));}
  if(key==='list')return paged('posts',p=>p.state==='approved');
  const p=await get('posts',input.id);
  if(key==='edit'){if(p.authorId!==actor.id)fail(404);return put('posts',{...p,title:text(input.title,120),body:text(input.body,10000),state:'pending'});}
  if(key==='moderate'){if(!['approve','reject'].includes(input.decision))fail(400);return put('posts',{...p,state:input.decision==='approve'?'approved':'rejected',reviewerId:actor.id,reviewedAt:now()});}
  if(key==='comment'){if(p.state!=='approved')fail(404);return put('comments',record({postId:p.id,body:text(input.body,2000),authorId:actor.id},actor));}
 }
 if(module==='events'){
  if(key==='create'){if(!Number.isInteger(input.capacity)||input.capacity<1||input.capacity>10000)fail(400);return put('events',record({title:text(input.title,120),startsAt:future(input.startsAt,now),capacity:input.capacity},actor));}
  if(key==='list')return paged('events',e=>!e.cancelled&&Date.parse(e.startsAt)>now());
  const e=await get('events',input.id),id=e.id+':'+actor.id;
  if(key==='reserve')return repository.transact(async()=>{const existing=await col('rsvps').get(id);if(existing)return existing;if(e.cancelled||Date.parse(e.startsAt)<=now()||(await col('rsvps').list()).filter(r=>r.eventId===e.id).length>=e.capacity)fail(409);return put('rsvps',{id,eventId:e.id,accountId:actor.id});});
  if(key==='cancel'){await col('rsvps').remove(id);return {id,cancelled:true};}
  if(key==='attendance'){if(typeof input.attended!=='boolean')fail(400);await get('rsvps',e.id+':'+input.accountId);return put('attendance',{id:e.id+':'+input.accountId,attended:input.attended});}
 }
 if(module==='careers'){
  if(key==='create'){if('employerId'in input)fail(400);return put('opportunities',record({title:text(input.title,120),description:text(input.description,10000),closesAt:future(input.closesAt,now),employerId:actor.id},actor));}
  if(key==='list')return paged('opportunities',o=>Date.parse(o.closesAt)>now());
  if(key==='mine')return list('applications',a=>a.applicantId===actor.id);
  if(key==='apply'){const o=await get('opportunities',input.id);if(o.employerId===actor.id||Date.parse(o.closesAt)<=now()||(await col('applications').list()).some(a=>a.opportunityId===o.id&&a.applicantId===actor.id))fail(409);return put('applications',record({opportunityId:o.id,applicantId:actor.id,statement:text(input.statement,4000),status:'pending'},actor));}
  if(key==='review'){const a=await get('applications',input.id),o=await get('opportunities',a.opportunityId);if(o.employerId!==actor.id)fail(404);if(!['shortlisted','rejected','accepted'].includes(input.status))fail(400);return put('applications',{...a,status:input.status});}
 }
 if(module==='mentorship'){
  if(key==='offer'){if(!Array.isArray(input.topics)||input.topics.length<1||input.topics.length>10||!Array.isArray(input.availability)||input.availability.length>20||new Set(input.availability).size!==input.availability.length)fail(400);return put('mentors',{id:actor.id,ownerId:actor.id,active:true,availability:input.availability.map(v=>future(v,now)),topics:input.topics.map(v=>text(v,80)),bio:text(input.bio,2000)});}
  if(key==='list')return paged('mentors',m=>m.active);
  if(key==='request'){const m=await get('mentors',input.id);if(m.ownerId===actor.id||(await col('requests').list()).some(r=>r.mentorId===m.id&&r.menteeId===actor.id&&r.state==='pending'))fail(409);return put('requests',record({mentorId:m.id,menteeId:actor.id,message:text(input.message,2000),state:'pending'},actor));}
  const r=await get('requests',input.id);if(r.mentorId!==actor.id)fail(404);
  if(key==='decide'){if(!['accept','reject'].includes(input.decision))fail(400);if(r.state!=='pending')fail(409);return put('requests',{...r,state:input.decision==='accept'?'accepted':'rejected'});}
  if(key==='schedule'){const startsAt=future(input.startsAt,now),mentor=await get('mentors',r.mentorId);if(r.state!=='accepted'||!mentor.availability.includes(startsAt))fail(409);return repository.transact(async()=>{if((await col('sessions').list()).some(s=>(s.mentorId===r.mentorId||s.menteeId===r.menteeId)&&Math.abs(Date.parse(s.startsAt)-Date.parse(startsAt))<30*60000))fail(409);return put('sessions',record({mentorId:r.mentorId,menteeId:r.menteeId,startsAt},actor));});}
 }
 if(module==='network'){
  if(key==='connect'){if(input.accountId===actor.id)fail(409);await get('accounts',input.accountId);if((await col('connections').list()).some(c=>c.requesterId===actor.id&&c.accountId===input.accountId))fail(409);return put('connections',record({requesterId:actor.id,accountId:input.accountId,state:'pending'},actor));}
  if(key==='accept'){const c=await get('connections',input.id);if(c.accountId!==actor.id)fail(404);if(c.state!=='pending')fail(409);if(!['accept','reject'].includes(input.decision))fail(400);return put('connections',{...c,state:input.decision==='accept'?'accepted':'rejected'});}
  if(key==='message'){if(!(await col('connections').list()).some(c=>c.state==='accepted'&&((c.requesterId===actor.id&&c.accountId===input.accountId)||(c.accountId===actor.id&&c.requesterId===input.accountId))))fail(403);if(input.mode==='read')return list('messages',m=>(m.senderId===actor.id&&m.accountId===input.accountId)||(m.accountId===actor.id&&m.senderId===input.accountId));const id=actor.id+':'+text(input.clientRequestId,120);return await col('messages').get(id)||put('messages',{id,senderId:actor.id,accountId:input.accountId,body:text(input.body,2000)});}
  if(key==='notifications')return list('notifications',n=>n.accountId===actor.id);
  if(key==='preferences'){if(typeof input.messages!=='boolean'||typeof input.events!=='boolean')fail(400);return put('preferences',{id:actor.id,messages:input.messages,events:input.events});}
 }
 if(module==='administration'){
  if(key==='report'){if(!['post','comment','message'].includes(input.targetType))fail(400);const row=await get(input.targetType+'s',input.targetId);if(input.targetType==='post'&&row.state!=='approved')fail(404);return put('reports',record({targetId:input.targetId,targetType:input.targetType,reason:text(input.reason,2000),state:'open'},actor));}
  if(key==='queue')return paged('reports',r=>r.state==='open');
  if(key==='resolve'){if(!['dismiss','remove'].includes(input.decision))fail(400);const r=await get('reports',input.id);if(r.state!=='open')fail(409);return put('reports',{...r,state:'resolved'});}
  if(key==='audit')return paged('audit');
  if(key==='release'){if(!/^v\d+\.\d+\.\d+$/.test(input.tag)||!String(input.url).startsWith('https://')||input.checksPassed!==true)fail(400);if((await col('releases').list()).some(r=>r.tag===input.tag))fail(409);return put('releases',record({tag:input.tag,url:input.url},actor));}
 }
 fail(400);
}
export function routerFor(module,key,{execute,authenticate,repository,now}){
 const op=alumniModules.find(m=>m.key===module).operations.find(o=>o[0]===key),router=Router();
 if(module==='network'&&key==='message')router.get('/messages',authenticate,async(req,res)=>{try{res.json({data:await execute({actor:req.actor,input:{...req.query,mode:'read'},repository,now})});}catch(e){res.status(e.status||500).json({error:{code:e.code||'ERROR',message:e.message}});}});
 router[op[2].toLowerCase()](op[3],authenticate,async(req,res)=>{try{const input={...req.query,...req.body,...req.params};if('page'in input)input.page=Number(input.page);res.status(op[2]==='POST'?201:200).json({data:await execute({actor:req.actor,input,repository,now})});}catch(e){res.status(e.status||500).json({error:{code:e.code||'ERROR',message:e.message}});}});return router;
}
export function moduleFor(module,args){const router=Router();for(const [key] of alumniModules.find(m=>m.key===module).operations)router.use(routerFor(module,key,{...args,execute:context=>executeOperation(module,key,context)}));return router;}
