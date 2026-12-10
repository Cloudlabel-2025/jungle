// Published, learner-visible functional cases. Staff additionally reviews UI,
// concurrency, MongoDB and Git evidence against the same written requirements.
export const alumniModuleScenarios={
directory:`const p=await call('save',member,{name:' Asha ',department:' Computing ',year:2024});assert.ok(p.id);assert.equal(p.name,'Asha');
await rejects('save',member,{name:'x'.repeat(81),department:'Computing',year:2024},400);
await rejects('save',member,{name:'Asha',department:'Computing',year:'2024'},400);
await rejects('save',member,{name:'Asha',department:'Computing',year:2024,ownerId:'other'},400);
await call('privacy',member,{visible:true});assert.ok((await call('list',student,{page:1})).items.some(row=>row.id===p.id));
assert.equal((await call('detail',student,{id:p.id})).id,p.id);
await call('privacy',member,{visible:false});assert.equal((await call('list',student,{page:1})).items.some(row=>row.id===p.id),false);
await rejects('detail',student,{id:p.id},404);await rejects('list',student,{page:0},400);
assert.equal((await call('detail',member,{id:p.id})).id,p.id);`,
publishing:`const p=await call('create',member,{title:' Story ',body:'A college story.'});assert.ok(p.id);assert.equal(p.title,'Story');
assert.equal((await call('list',student,{page:1})).items.length,0);
await rejects('create',member,{title:'',body:'Text'},400);
await rejects('edit',other,{id:p.id,title:'Stolen',body:'Text'},404);
await call('moderate',staff,{id:p.id,decision:'approve'});assert.equal((await call('list',student,{page:1})).items[0].id,p.id);
const c=await call('comment',student,{id:p.id,body:' Good story '});assert.equal(c.body,'Good story');
await call('edit',member,{id:p.id,title:'Edited',body:'Changed story.'});assert.equal((await call('list',student,{page:1})).items.length,0);
await rejects('comment',student,{id:p.id,body:'Hello'},404);await rejects('list',student,{page:0},400);`,
events:`const e=await call('create',staff,{title:' Reunion ',startsAt:'2099-01-01T10:00:00.000Z',capacity:1});assert.ok(e.id);assert.equal(e.title,'Reunion');
await rejects('create',staff,{title:'Bad',startsAt:'2000-01-01',capacity:0},400);
assert.ok((await call('list',student,{page:1})).items.some(row=>row.id===e.id));
await call('reserve',member,{id:e.id});await call('reserve',member,{id:e.id});await rejects('reserve',student,{id:e.id},409);
await call('cancel',member,{id:e.id});await call('cancel',member,{id:e.id});await call('reserve',student,{id:e.id});
const a=await call('attendance',staff,{id:e.id,accountId:student.id,attended:true});assert.equal(a.attended,true);
await rejects('attendance',staff,{id:e.id,accountId:'missing',attended:true},404);`,
careers:`const o=await call('create',member,{title:' Developer ',description:'Build good software.',closesAt:'2099-01-01T10:00:00.000Z'});assert.ok(o.id);assert.equal(o.title,'Developer');
await rejects('create',member,{title:'',description:'Text',closesAt:'2000-01-01'},400);
await rejects('apply',member,{id:o.id,statement:'Own posting'},409);
const a=await call('apply',student,{id:o.id,statement:' My experience '});assert.ok(a.id);assert.equal(a.statement,'My experience');
await rejects('apply',student,{id:o.id,statement:'Duplicate'},409);
assert.equal((await call('mine',student,{})).items[0].id,a.id);assert.equal((await call('mine',other,{})).items.length,0);
await rejects('review',other,{id:a.id,status:'accepted'},404);assert.equal((await call('review',member,{id:a.id,status:'shortlisted'})).status,'shortlisted');`,
mentorship:`const mentor=await call('offer',member,{topics:[' JavaScript '],bio:' I build web apps. ',availability:['2099-01-01T10:00:00.000Z']});assert.ok(mentor.id);assert.equal(mentor.bio,'I build web apps.');
await rejects('offer',member,{topics:[],bio:'Text'},400);
await rejects('request',member,{id:mentor.id,message:'Self'},409);
const r=await call('request',student,{id:mentor.id,message:' Please guide me. '});assert.ok(r.id);
await rejects('request',student,{id:mentor.id,message:'Duplicate'},409);await rejects('decide',other,{id:r.id,decision:'accept'},404);
await call('decide',member,{id:r.id,decision:'accept'});const s=await call('schedule',member,{id:r.id,startsAt:'2099-01-01T10:00:00.000Z'});assert.ok(s.id);
await rejects('schedule',member,{id:r.id,startsAt:'2099-02-01T10:00:00.000Z'},409);
await rejects('schedule',member,{id:r.id,startsAt:'2099-01-01T10:00:00.000Z'},409);`,
network:`await repository.collection('accounts').put({id:student.id,active:true});
await rejects('connect',member,{accountId:member.id},409);
await rejects('message',member,{accountId:student.id,body:'Hello',clientRequestId:'before'},403);
const c=await call('connect',member,{accountId:student.id});assert.ok(c.id);await rejects('connect',member,{accountId:student.id},409);
await rejects('accept',other,{id:c.id,decision:'accept'},404);await call('accept',student,{id:c.id,decision:'accept'});
const m=await call('message',member,{accountId:student.id,body:' Hello ',clientRequestId:'message-1'});assert.equal(m.body,'Hello');
assert.equal((await call('message',member,{accountId:student.id,body:' Hello ',clientRequestId:'message-1'})).id,m.id);
assert.equal((await call('message',student,{accountId:member.id,mode:'read'})).items[0].id,m.id);
await rejects('message',other,{accountId:member.id,mode:'read'},403);
assert.ok(Array.isArray((await call('notifications',student,{})).items));await call('preferences',member,{messages:false,events:true});
await rejects('preferences',member,{messages:'yes',events:true},400);`,
administration:`await repository.collection('posts').put({id:'post-1',state:'approved',authorId:member.id,title:'Public post'});
const r=await call('report',student,{targetType:'post',targetId:'post-1',reason:' Review this. '});assert.ok(r.id);
assert.ok((await call('queue',staff,{page:1})).items.some(row=>row.id===r.id));
await rejects('resolve',staff,{id:r.id,decision:'invalid'},400);await call('resolve',staff,{id:r.id,decision:'dismiss'});
await rejects('resolve',staff,{id:r.id,decision:'dismiss'},409);
assert.ok(Array.isArray((await call('audit',admin,{page:1})).items));
await rejects('release',admin,{tag:'bad',url:'http://example.test',checksPassed:false},400);
const rel=await call('release',admin,{tag:'v1.0.0',url:'https://example.test',checksPassed:true});assert.ok(rel.id);
await rejects('release',admin,{tag:'v1.0.0',url:'https://example.test',checksPassed:true},409);`,
};

export function functionalModuleTest(module){return `
test('${module.key}: published functional journey, ownership and boundaries',async()=>{
 const repository=createTestRepository(), member={id:'member-a',role:'alumni'},student={id:'student-b',role:'student'},other={id:'other-c',role:'alumni'},staff={id:'staff-d',role:'staff'},admin={id:'admin-e',role:'admin'};
 async function call(key,actor,input){const {execute}=await import('../server/modules/${module.key}/services/'+key+'.js');return execute({actor,input,repository,now});}
 async function rejects(key,actor,input,status){await assert.rejects(()=>call(key,actor,input),e=>e.status===status,key+' must return '+status);}
 const pId=p=>p.id;
 ${alumniModuleScenarios[module.key]}
});
`+(module.key==='network'?`
test('network: conversation history uses the same authenticated message route',async t=>{
 const {createRouter}=await import('../server/modules/network/routes/message.js');let captured;
 const app=express();app.use('/api/network',createRouter({repository:createTestRepository(),now,authenticate:(req,res,next)=>{req.actor={id:'member-a',role:'alumni'};next();},execute:async args=>{captured=args;return {items:[],total:0};}}));
 const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));t.after(()=>{server.closeAllConnections?.();server.close();});
 const response=await fetch('http://127.0.0.1:'+server.address().port+'/api/network/messages?accountId=student-b',{signal:AbortSignal.timeout(3000)});
 assert.equal(response.status,200);assert.deepEqual(await response.json(),{data:{items:[],total:0}});assert.equal(captured.input.mode,'read');assert.equal(captured.input.accountId,'student-b');
});
`:'');}
