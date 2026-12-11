import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { connect, models } from '../lib/db.js';
import { snapshot } from '../lib/snapshot.js';
import { createStateReadScheduler } from '../lib/state-read-turns.js';
import { questFixture } from '../scripts/phase-nineteen-fixtures.mjs';

test('queued state reads recheck account access; independent reads see current policy and preserve assigned records', { skip: !process.env.TEST_MONGODB_URI, timeout: 120000 }, async () => {
  const uri = new URL(process.env.TEST_MONGODB_URI); uri.pathname = `/state_freshness_${Date.now()}`;
  process.env.MONGODB_URI = uri.toString(); await connect();
  try {
    const fixture = await questFixture(1), player = fixture.gamers[0];
    await snapshot(player);
    const protectedModels = ['WeekOneProgram', 'Team', 'DayOneRecord', 'WeekOneRelease', 'DayOneSetup',
      'WeekOneLearner', 'WeekOneLevel', 'WeekOneAttempt', 'WeekOneEvent', 'PilotSprint', 'PilotTask', 'PilotEvent',
      'ProjectAttempt', 'ProjectEvent', 'Task', 'Progress', 'AcademyEnrollment', 'AcademyWork'];
    const protectedRows = async () => JSON.stringify(await Promise.all(protectedModels.map(name => models[name].find().sort({ _id: 1 }).lean())));
    const before = await protectedRows();
    const first = await snapshot(player);
    await models.Cohort.updateOne({ _id: fixture.cohortId }, { $set: { name: 'Fresh cohort policy display', comparisonReviewers: [fixture.mc._id] } });
    const second = await snapshot(player);
    assert.notEqual(first.cohort.name, second.cohort.name);
    assert.equal(second.cohort.name, 'Fresh cohort policy display');
    assert.deepEqual(second.dayOne.records, first.dayOne.records);
    assert.equal(await protectedRows(), before, 'programme, team, baseline, sprint, academy, progress, assignments and history are unchanged');
    const schedule = createStateReadScheduler(1); let release;
    const firstTurn = schedule(mongoose.connection, () => new Promise(resolve => release = resolve));
    await new Promise(resolve => setImmediate(resolve));
    const queued = schedule(mongoose.connection, () => snapshot(player));
    const denied = assert.rejects(queued, error => error.status === 401);
    await models.User.updateOne({ _id: player._id }, { $set: { active: false } });
    release(); await firstTurn; await denied;
  } finally {
    await mongoose.connection.dropDatabase(); await mongoose.disconnect(); globalThis.__codewildMongo = null;
  }
});
