// Owned synthetic database only. Does not load dotenv or contact providers.
import assert from 'node:assert/strict';
import { d05Status } from './programme-decision-status.mjs';
import { Session } from 'node:inspector';
import { promisify } from 'node:util';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import mongoose from 'mongoose';
import { disposableReplica, fixtureEnvironment, questFixture } from './phase-nineteen-fixtures.mjs';
import { snapshot } from '../lib/snapshot.js';
import { realisticHistory } from './realistic-local-fixtures.mjs';

const replica = await disposableReplica();
const directory = resolve(process.argv.find(v => v.startsWith('--evidence='))?.slice(11) || 'artifacts/phase-nineteen-state-tuning/cpu');
const session = new Session();
let connected = false;
try {
  Object.assign(process.env, fixtureEnvironment(replica, `p19_state_cpu_${Date.now()}`));
  const fixture = await questFixture(5);
  const fixtureProfile = process.argv.includes('--realistic') ? await realisticHistory(fixture, replica) : null;
  await snapshot(fixture.gamers[0]);
  session.connect(); connected = true;
  const post = promisify(session.post.bind(session));
  await post('Profiler.enable');
  await post('Profiler.start');
  const start = performance.now();
  const states = await Promise.all(fixture.gamers.map(user => snapshot(user)));
  const elapsedMs = Math.round(performance.now() - start);
  const { profile } = await post('Profiler.stop');
  states.forEach((state, i) => assert.equal(state.user._id, fixture.gamers[i]._id));
  const nodes = new Map(profile.nodes.map(node => [node.id, node]));
  const totals = new Map();
  profile.samples.forEach((id, i) => totals.set(id, (totals.get(id) || 0) + (profile.timeDeltas[i] || 0)));
  const hottest = [...totals].map(([id, microseconds]) => ({ ...nodes.get(id).callFrame, selfMs: Math.round(microseconds / 1000) })).sort((a, b) => b.selfMs - a.selfMs);
  await mkdir(directory, { recursive: true });
  await writeFile(resolve(directory, 'state.cpuprofile'), JSON.stringify(profile));
  const grouped = new Map();
  for (const row of hottest) {
    const key = JSON.stringify([row.functionName, row.url, row.lineNumber]);
    const existing = grouped.get(key);
    if (existing) existing.selfMs += row.selfMs; else grouped.set(key, { ...row });
  }
  const result = { syntheticOnly: true, users: states.length, elapsedMs, fixtureProfile,
    hottest: hottest.slice(0, 60), groupedHottest: [...grouped.values()].sort((a,b) => b.selfMs-a.selfMs).slice(0,40), externalServices: 'BLOCKED', d05: d05Status };
  await writeFile(resolve(directory, 'summary.json'), JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result));
} finally {
  if (connected) session.disconnect();
  await mongoose.disconnect();
  await replica.stop();
}
