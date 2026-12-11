import assert from 'node:assert/strict';
import { d05Status } from './programme-decision-status.mjs';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import mongoose from 'mongoose';
import { models } from '../lib/db.js';
import { disposableReplica, fixtureEnvironment, questFixture, pause } from './phase-nineteen-fixtures.mjs';
import { realisticHistory, protectedHistory } from './realistic-local-fixtures.mjs';
import { STATE_READ_CONCURRENCY } from '../lib/state-read-turns.js';

const directory = resolve(process.argv.find(value=>value.startsWith('--evidence='))?.slice(11)||'artifacts/local-readiness');
const gate = resolve('.data/local-readiness-probe', randomUUID());
const replica = await disposableReplica(), base = 'http://127.0.0.1:3197';
let server, log = '', result = { passed: false, syntheticOnly: true, cases: [], externalChecks: 'BLOCKED', d05: d05Status };
async function events() { try { return JSON.parse(await readFile(resolve(gate, 'events.json'), 'utf8')); } catch { return []; } }
async function until(predicate, label) {
  for (let i = 0; i < 240; i++) { if (await predicate()) return; await pause(50); }
  throw Error(`Timed out: ${label}`);
}
async function request(path, { cookie, body, marker } = {}) {
  const response = await fetch(base + path, { method: body ? 'POST' : 'GET',
    headers: { ...(cookie ? { Cookie: cookie } : {}), ...(body ? { 'Content-Type': 'application/json', Origin: base } : {}), ...(marker ? { 'x-p19-state-probe': marker } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(30000) });
  const text = await response.text();
  let data; try { data = JSON.parse(text); } catch { data = null; }
  return { status: response.status, data, headers: response.headers };
}
try {
  await mkdir(directory, { recursive: true }); await mkdir(gate, { recursive: true });
  const env = fixtureEnvironment(replica, `p19_queue_probe_${Date.now()}`); Object.assign(process.env, env);
  const f = await questFixture(2, { credentials: true }); await realisticHistory(f, replica);
  server = spawn(process.execPath, ['--import', pathToFileURL(resolve('scripts/queued-state-probe-runtime.mjs')).href,
    'node_modules/next/dist/bin/next', 'start', '--hostname', '127.0.0.1', '-p', '3197'],
  { windowsHide: true, env: { ...env, APP_ORIGIN: base, P19_DISPOSABLE: 'yes', P19_STATE_PROBE_DIRECTORY: gate, P19_METRICS_FILE: resolve(gate, 'runtime.json') }, stdio: ['ignore','pipe','pipe'] });
  server.stdout.on('data', b => log += b); server.stderr.on('data', b => log += b);
  await until(async () => { assert.equal(server.exitCode, null); try { return (await fetch(base + '/api/health')).ok; } catch { return false; } }, 'disposable server ready');
  async function login(user) {
    const response = await request('/api/auth/login', { body: { email: user.email, password: f.password } });
    assert.equal(response.status, 200);
    return response.headers.getSetCookie().map(value => value.split(';')[0]).join('; ');
  }
  const actors = [];
  for (const user of f.gamers.slice(0, STATE_READ_CONCURRENCY + 2)) actors.push({ user, cookie: await login(user) });
  assert.equal(actors.length, STATE_READ_CONCURRENCY + 2);
  const targetActor = actors[STATE_READ_CONCURRENCY], controlActor = actors[STATE_READ_CONCURRENCY + 1];
  const before = JSON.stringify(await protectedHistory());
  for (const kind of ['version', 'deactivation']) {
    const holders = actors.slice(0, STATE_READ_CONCURRENCY).map((actor, i) => request('/api/state', { cookie: actor.cookie, marker: `${kind}-holder-${i}` }));
    await until(async () => (await events()).filter(event => event.id.startsWith(`${kind}-holder-`) && event.phase === 'admitted').length === STATE_READ_CONCURRENCY, 'all actual state slots held');
    let targetSettled = false;
    const target = request('/api/state', { cookie: targetActor.cookie, marker: `${kind}-target` }).finally(() => targetSettled = true);
    const control = request('/api/state', { cookie: controlActor.cookie, marker: `${kind}-control` });
    await until(async () => {
      const rows = await events();
      return ['target','control'].every(suffix => rows.some(event => event.id === `${kind}-${suffix}` && event.phase === 'queued'));
    }, 'target and control queued after initial authentication');
    const pending = await events();
    assert.ok(!pending.some(event => event.id === `${kind}-target` && event.phase === 'admitted'));
    assert.equal(targetSettled, false);
    if (kind === 'version') await models.User.updateOne({ _id: targetActor.user._id }, { $inc: { authVersion: 1 } });
    else await models.User.updateOne({ _id: targetActor.user._id }, { $set: { active: false } });
    await writeFile(resolve(gate, `${kind}-release`), 'release');
    const [held, denied, neighbour] = await Promise.all([Promise.all(holders), target, control]);
    held.forEach((response, i) => { assert.equal(response.status, 200); assert.equal(response.data.user._id, actors[i].user._id); });
    assert.equal(denied.status, 401); assert.equal(denied.data.user, undefined); assert.equal(denied.data.projectAttempts, undefined);
    assert.equal(neighbour.status, 200); assert.equal(neighbour.data.user._id, controlActor.user._id);
    assert.ok(denied.headers.get('cache-control').includes('no-store'));
    assert.equal(JSON.stringify(await protectedHistory()), before);
    const stale = await request('/api/state', { cookie: targetActor.cookie }); assert.equal(stale.status, 401);
    if (kind === 'deactivation') await models.User.updateOne({ _id: targetActor.user._id }, { $set: { active: true } });
    targetActor.cookie = await login(targetActor.user);
    const recovered = await request('/api/state', { cookie: targetActor.cookie });
    assert.equal(recovered.status, 200); assert.equal(recovered.data.user._id, targetActor.user._id);
    result.cases.push({ kind, queuedBeforeRevocation: true, holderSlots: STATE_READ_CONCURRENCY, rejectedStatus: denied.status, noPrivateState: true,
      healthyQueuedIdentityPreserved: true, staleSessionDenied: true, freshSessionWorks: true, protectedHistoryUnchanged: true });
  }
  result.passed = true;
} catch (error) { result.failure = { name: error.name, message: error.message }; process.exitCode = 1; }
finally {
  if (server && server.exitCode === null) { server.kill(); await new Promise(resolve => server.once('exit', resolve)); }
  await writeFile(resolve(directory, 'queued-session-revocation.json'), JSON.stringify(result, null, 2));
  await writeFile(resolve(directory, 'queued-session-server.log'), log);
  await writeFile(resolve(directory, 'queued-session-events.json'), JSON.stringify(await events(), null, 2));
  await mongoose.disconnect(); await replica.stop();
}
console.log(JSON.stringify(result));
