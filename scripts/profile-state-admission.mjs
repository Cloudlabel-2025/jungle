// Compare assembly admission limits on an owned, provider-free local fixture.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import mongoose from 'mongoose';
import { disposableReplica, fixtureEnvironment, questFixture } from './phase-nineteen-fixtures.mjs';
import { realisticHistory, protectedHistory } from './realistic-local-fixtures.mjs';
import { createStateReadScheduler } from '../lib/state-read-turns.js';
import { snapshot } from '../lib/snapshot.js';
const directory = 'artifacts/local-completion/admission';
await mkdir(directory, { recursive: true });
const replica = await disposableReplica();
const results = [];
try {
 Object.assign(process.env, fixtureEnvironment(replica, 'p19_admission_profile'));
 const fixture = await questFixture(10);
 await realisticHistory(fixture, replica);
 await snapshot(fixture.gamers[0]);
 const before = JSON.stringify(await protectedHistory());
 // Revisit limits in a different order rather than attributing first-run
 // initialization and cache warming to the admission setting.
 for (const concurrency of [4, 8, 12, 8, 4, 12]) {
  const schedule = createStateReadScheduler(concurrency), samples = [];
  const start = performance.now();
  await Promise.all(fixture.gamers.map(user => {
   const queued = performance.now();
   return schedule(mongoose.connection, async () => {
    const admitted = performance.now(), state = await snapshot(user);
    assert.equal(state.user._id, user._id);
    samples.push({ waitMs: Math.round(admitted - queued), assemblyMs: Math.round(performance.now() - admitted), totalMs: Math.round(performance.now() - queued) });
   });
  }));
  assert.equal(JSON.stringify(await protectedHistory()), before);
  const p95 = field => samples.map(s => s[field]).sort((a,b)=>a-b)[Math.ceil(samples.length*.95)-1];
  const result = { concurrency, repeat: results.filter(row=>row.concurrency===concurrency).length+1, actors: 50, elapsedMs: Math.round(performance.now()-start), p95WaitMs:p95('waitMs'), p95AssemblyMs:p95('assemblyMs'), p95TotalMs:p95('totalMs'), protectedHistoryUnchanged:true };
  results.push(result); console.log(JSON.stringify(result));
 }
 await writeFile(`${directory}/summary.json`, JSON.stringify({ syntheticOnly:true, externalChecks:'BLOCKED', results }, null, 2));
} finally { await mongoose.disconnect(); await replica.stop(); }
