import assert from 'node:assert/strict';
import { d05Status } from './programme-decision-status.mjs';
import { mkdir, writeFile } from 'node:fs/promises';
import mongoose from 'mongoose';
import { disposableReplica, fixtureEnvironment, questFixture } from './phase-nineteen-fixtures.mjs';
import { realisticHistory, protectedHistory } from './realistic-local-fixtures.mjs';
import { snapshot } from '../lib/snapshot.js';
import { questSnapshot } from '../lib/question-quest.js';
import { models } from '../lib/db.js';
import { teamMessagesSnapshot } from '../lib/team-messages.js';
const directory = process.argv.find(value=>value.startsWith('--evidence='))?.slice(11)||'artifacts/local-readiness';
const replica = await disposableReplica();
try {
  Object.assign(process.env, fixtureEnvironment(replica, `p19_realistic_smoke_${Date.now()}`));
  const f = await questFixture(1), profile = await realisticHistory(f, replica);
  await snapshot(f.gamers[0]);
  const before = JSON.stringify(await protectedHistory());
  for (const actor of f.gamers) {
    const state = await snapshot(actor), quest = await questSnapshot(actor, { week: 1 });
    const messages = await teamMessagesSnapshot(actor, { discussionWeek: 1 });
    assert.equal(state.user._id, actor._id); assert.equal(state.tasks.length, 50); assert.equal(state.projectAttempts.length, 2);
    assert.ok(state.projectAttempts.every(row => row.definitionSnapshot.name.startsWith('Pinned v1:')));
    assert.ok(state.tasks.every(row => row.teamId === actor.teamId));
    assert.equal(state.journals.length, 5); assert.equal(state.support.tickets.length, 2);
    assert.equal(state.support.events.length, 6); assert.equal(quest.questions.length, 6);
    assert.equal(messages.messages.length, 30);
    assert.ok(quest.questions.every(row => row.gamerId === actor._id));
    assert.ok(state.journals.every(row => row.userId === actor._id));
    assert.ok(state.support.tickets.every(row => row.createdBy === actor._id));
  }
  assert.equal(JSON.stringify(await protectedHistory()), before);
  const baselines = await models.DayOneRecord.find().lean();
  assert.ok(baselines.every(row => row.data.assessment.max === 33), 'D05 fixtures retain existing rubric');
  await mkdir(directory, { recursive: true });
  await writeFile(`${directory}/fixture-smoke.json`, JSON.stringify({ passed: true, syntheticOnly: true, profile, preservedHistory: true, d05: d05Status, externalChecks: 'BLOCKED' }, null, 2));
  console.log('Realistic fixture reads, privacy, pinned assignments and history preservation passed.');
} finally { await mongoose.disconnect(); await replica.stop(); }
