import test from 'node:test';
import assert from 'node:assert/strict';
import { stateResponseTransport } from '../lib/state-response-transport.js';
import { decodeStateResponse,stateRequestHeaders } from '../lib/state-client-transport.js';
const state=()=>({college:{id:'college-a'},user:{_id:'player',role:'GAMER',cohortId:'alpha',authVersion:1},
 projectLevels:[{_id:'assigned',version:3,criteria:['Retain pinned acceptance'],brief:'A preserved definition. '.repeat(1000)}],
 projectAttempts:[{levelId:'assigned',deadline:'2026-12-15T10:00:00Z',definitionSnapshot:{version:2},history:['accepted earlier']}],
 progress:[{_id:'saved',completed:false}],serverTime:'2026-12-11T12:00:00Z'});
const encode=(data,cache)=>stateResponseTransport(data,new Headers(stateRequestHeaders(cache)));
test('legacy state clients retain the full response; negotiated definitions round-trip without losing frozen work',()=>{
 const original=state();assert.equal(stateResponseTransport(original,new Headers()),original);
 const full=encode(original,null),first=decodeStateResponse(full,null);
 assert.deepEqual(first.state,original);
 const compact=encode(original,first.catalogue);
 assert.equal(compact.projectLevels,undefined);assert.ok(JSON.stringify(compact).length<JSON.stringify(original).length*.2);
 assert.deepEqual(decodeStateResponse(compact,first.catalogue).state,original);
});
test('progress, deadlines and history remain fresh when only definitions are omitted',()=>{
 const original=state(),first=decodeStateResponse(encode(original,null),null);
 const fresh={...original,progress:[{_id:'saved',completed:true}],projectAttempts:[{...original.projectAttempts[0],history:['accepted earlier','reviewed']}],serverTime:'2026-12-11T12:00:05Z'};
 const decoded=decodeStateResponse(encode(fresh,first.catalogue),first.catalogue);
 assert.deepEqual(decoded.state,fresh);assert.deepEqual(decoded.state.projectAttempts[0].definitionSnapshot,{version:2});
});
test('published corrections and tenant, account, cohort, role or auth changes force full definitions',()=>{
 const original=state(),cache=decodeStateResponse(encode(original,null),null).catalogue;
 for(const changed of [{...original,college:{id:'college-b'}},...['_id','role','cohortId','authVersion'].map(k=>({...original,user:{...original.user,[k]:k==='authVersion'?2:'changed'}})),
 {...original,projectLevels:[{...original.projectLevels[0],brief:'A newly published correction'}]}]){
  const frame=encode(changed,cache);assert.equal(frame.stateTransport.projectLevelsOmitted,false);
  assert.deepEqual(decodeStateResponse(frame,cache).state,changed);
 }
});
test('missing definition cache fails explicitly; a full reread recovers and UI edits cannot poison the cache',()=>{
 const original=state(),first=decodeStateResponse(encode(original,null),null);
 first.state.projectLevels[0].criteria.push('Local UI edit');
 const compact=encode(state(),first.catalogue);
 assert.throws(()=>decodeStateResponse(compact,null),e=>e.code==='STATE_DEFINITIONS_MISSING');
 const recovered=decodeStateResponse(encode(state(),null),null);
 assert.deepEqual(recovered.state,state());
 assert.deepEqual(decodeStateResponse(compact,first.catalogue).state,state());
});
