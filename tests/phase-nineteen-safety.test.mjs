import test from 'node:test';
import assert from 'node:assert/strict';
import { assertDisposableUri,fixtureEnvironment } from '../scripts/phase-nineteen-fixtures.mjs';
const owned={getUri:name=>`mongodb://127.0.0.1:43199/${name}?replicaSet=test`};
test('Phase 19 refuses remote databases, other local servers and non-fixture namespaces',()=>{
 assert.doesNotThrow(()=>assertDisposableUri(owned,owned.getUri('p19_safe')));
 for(const value of ['mongodb+srv://cluster.example.invalid/p19_safe','mongodb://production.example.invalid/p19_safe','mongodb://127.0.0.1:27017/p19_safe',owned.getUri('live_database'),owned.getUri('admin')])assert.throws(()=>assertDisposableUri(owned,value),/owned disposable replica/);
});
test('Phase 19 child environment does not inherit provider credentials or live database settings',()=>{
 const names=['MONGODB_URI','CRON_SECRET','SMTP_CLIENT_SECRET','LIVEKIT_API_SECRET','BLOB_READ_WRITE_TOKEN','MONITOR_S3_SECRET_KEY'],old=Object.fromEntries(names.map(k=>[k,process.env[k]]));
 try{
  for(const key of names)process.env[key]='synthetic-forbidden-inherited-value';
  const env=fixtureEnvironment(owned,'p19_safe');
  assert.equal(env.MONGODB_URI,owned.getUri('p19_safe'));
  for(const key of names.slice(1))assert.equal(env[key],'');
  assert.equal(env.MONITOR_RECORDING_ENABLED,'false');assert.equal(env.DEMO_MODE,'false');
 }finally{for(const key of names)if(old[key]===undefined)delete process.env[key];else process.env[key]=old[key];}
});
