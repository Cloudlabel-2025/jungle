import test from 'node:test';
import assert from 'node:assert/strict';
import { AsyncLocalStorage } from 'node:async_hooks';
import { createStateReadScheduler } from '../lib/state-read-turns.js';

test('queued jobs retain their own request cookies/account context on the same connection', async () => {
  const storage = new AsyncLocalStorage(), schedule = createStateReadScheduler(1), connection = {};
  let release;
  const first = storage.run({ account: 'first' }, () => schedule(connection, async () => {
    await new Promise(resolve => release = resolve); return storage.getStore().account;
  }));
  await new Promise(resolve => setImmediate(resolve));
  const second = storage.run({ account: 'second' }, () => schedule(connection, async () => {
    await Promise.resolve(); return storage.getStore().account;
  }));
  const third = storage.run({ account: 'third' }, () => schedule(connection, () => storage.getStore().account));
  release(); assert.deepEqual(await Promise.all([first, second, third]), ['first', 'second', 'third']);
});

test('state assembly is bounded per connection, FIFO, fresh and isolated from another connection', async () => {
  const schedule = createStateReadScheduler(4), a = {}, b = {};
  let release, active = 0, peak = 0, revision = 0;
  const gate = new Promise(resolve => release = resolve), started = [];
  const jobs = Array.from({ length: 25 }, (_, i) => schedule(a, async () => {
    active++; peak = Math.max(peak, active); started.push(i);
    await gate; active--; return { i, revision };
  }));
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(started, [0, 1, 2, 3]);
  assert.equal(await schedule(b, () => 'other college'), 'other college');
  revision = 2; release();
  const results = await Promise.all(jobs);
  assert.equal(peak, 4); assert.deepEqual(started, Array.from({ length: 25 }, (_, i) => i));
  assert.ok(results.every(value => value.revision === 2));
  assert.equal(new Set(results).size, 25, 'each callback returns its own fresh result');
});

test('aborted queued work never executes, overload is bounded and failures release turns', async () => {
  const schedule = createStateReadScheduler(1, 1), connection = {}, controller = new AbortController();
  let release, called = false;
  const first = schedule(connection, () => new Promise(resolve => release = resolve));
  await new Promise(resolve => setImmediate(resolve));
  const queued = schedule(connection, () => { called = true; }, controller.signal);
  await assert.rejects(schedule(connection, () => {}), error => error.status === 503);
  controller.abort(); await assert.rejects(queued, error => error.name === 'AbortError');
  assert.equal(called, false); release(); await first;
  await assert.rejects(schedule(connection, () => { throw Error('failed read'); }), /failed read/);
  assert.equal(await schedule(connection, () => 'recovered'), 'recovered');
  await assert.rejects(schedule(connection, () => { called = true; }, controller.signal), error => error.name === 'AbortError');
  assert.equal(called, false);
});
