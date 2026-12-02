import mongoose from 'mongoose';
import { mkdir, writeFile } from 'node:fs/promises';
import { mongoNetworkOptions } from '../lib/mongo-network.js';
const clients = [];
try {
  const options = { ...mongoNetworkOptions(), serverSelectionTimeoutMS: 8000, maxPoolSize: 1 };
  const registry = new mongoose.mongo.MongoClient(process.env.MASTER_MONGODB_URI || process.env.MONGODB_URI, options);
  clients.push(registry); await registry.connect();
  const college = await registry.db(process.env.MASTER_DB_NAME || 'jungle_platform').collection('colleges').findOne({ slug: 'chc' });
  if (!college) throw Object.assign(Error(), { code: 'CHC_NOT_FOUND' });
  const uri = college.connectionProfile === 'LEGACY' ? process.env.MONGODB_URI : process.env.TENANT_MONGODB_URI || process.env.MONGODB_URI;
  const tenant = new mongoose.mongo.MongoClient(uri, options);
  clients.push(tenant); await tenant.connect();
  const db = tenant.db(college.dbName);
  const users = await db.collection('users').find({ $or: [{ name: /prem|pramo/i }, { username: /prem|pramo/i }] }, { projection: { _id: 1, name: 1, username: 1, teamId: 1, cohortId: 1, active: 1 } }).toArray();
  const records = [];
  for (const user of users) {
    const works = await db.collection('academyworks').find({ $or: [{ userId: user._id }, { originalUserId: user._id }] }).sort({ level: 1, taskIndex: 1 }).toArray();
    const enrollment = await db.collection('academyenrollments').findOne({ teamId: user.teamId });
    const events = await db.collection('academyevents').find({ actorId: user._id }).sort({ createdAt: -1 }).limit(30).toArray();
    records.push({ user, enrollment, works, events });
    console.log(JSON.stringify({ user, curriculum: enrollment?.curriculumVersion, works: works.map(w => ({ id: w._id, level: w.level, taskIndex: w.taskIndex, assignmentVersion: w.assignmentVersion, assignmentId: w.assignmentId, starterMode: w.starterMode, state: w.state, version: w.version, updatedAt: w.updatedAt, archivedAt: w.archivedAt, result: w.result })), events: events.map(e => ({ kind: e.kind, workId: e.workId, createdAt: e.createdAt })) }));
  }
  await mkdir('.data', { recursive: true });
  await writeFile('.data/premothan-runtime-audit.json', JSON.stringify(records, null, 2));
  console.log(JSON.stringify({ matches: users.length, saved: '.data/premothan-runtime-audit.json' }));
} catch (error) {
  console.error(JSON.stringify({ error: 'Read-only CHC lookup failed', code: error.code || error.name }));
  process.exitCode = 1;
} finally { for (const client of clients) await client.close(); }
