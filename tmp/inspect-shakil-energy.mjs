import mongoose from 'mongoose';
import { mongoNetworkOptions } from '../lib/mongo-network.js';
const clients = [];
try {
  const options = { ...mongoNetworkOptions(), serverSelectionTimeoutMS: 8000, maxPoolSize: 1 };
  const masterUri = process.env.MASTER_MONGODB_URI || process.env.MONGODB_URI;
  if (!masterUri) throw Object.assign(Error(), { code: 'NO_CONFIGURATION' });
  const registry = new mongoose.mongo.MongoClient(masterUri, options);
  clients.push(registry); await registry.connect();
  const colleges = await registry.db(process.env.MASTER_DB_NAME || 'jungle_platform').collection('colleges').find({}, { projection: { _id: 1, name: 1, slug: 1, dbName: 1, connectionProfile: 1 } }).toArray();
  const sources = colleges.map(c => ({ ...c, uri: c.connectionProfile === 'LEGACY' ? process.env.MONGODB_URI : process.env.TENANT_MONGODB_URI || process.env.MONGODB_URI }));
  if (process.env.MONGODB_URI) sources.push({ name: 'Legacy workspace', dbName: new URL(process.env.MONGODB_URI).pathname.slice(1), uri: process.env.MONGODB_URI });
  const seen = new Set();
  let matches = 0;
  for (const source of sources) {
    if (!source.uri || !source.dbName || seen.has(source.dbName)) continue;
    seen.add(source.dbName);
    const client = source.uri === masterUri ? registry : new mongoose.mongo.MongoClient(source.uri, options);
    if (client !== registry) { clients.push(client); await client.connect(); }
    const db = client.db(source.dbName);
    const users = await db.collection('users').find({ $or: [{ name: /shakil/i }, { username: /shakil/i }] }, { projection: { _id: 1, name: 1, username: 1, role: 1, cohortId: 1, teamId: 1, active: 1, hp: 1, energy: 1, drops: 1 } }).toArray();
    for (const user of users) {
      matches++;
      const energy = await db.collection('energies').find({ userId: user._id }).sort({ createdAt: -1 }).limit(20).toArray();
      const attendance = await db.collection('attendanceenergydecisions').find({ userId: user._id }).sort({ day: -1 }).limit(10).toArray();
      const team = await db.collection('teams').findOne({ _id: user.teamId }, { projection: { name: 1 } });
      console.log(JSON.stringify({ college: source.name, slug: source.slug, user, team, energy, attendance }));
      const names = (await db.listCollections({}, { nameOnly: true }).toArray()).map(c => c.name).filter(n => /energ|ledger|rescue|conduct|academyevent|weekoneevent|dayoneevent|managementevent/.test(n));
      for (const name of names) {
        const rows = await db.collection(name).find({ $or: [{ userId: user._id }, { actorId: user._id }, { 'details.playerId': user._id }] }, { projection: { _id: 1, userId: 1, kind: 1, action: 1, reason: 1, resource: 1, change: 1, result: 1, energyResult: 1, lifeChange: 1, eventKey: 1, day: 1, createdAt: 1, at: 1, status: 1 } }).sort({ createdAt: -1 }).limit(15).toArray();
        console.log(JSON.stringify({ collection: name, records: rows }));
      }
    }
  }
  console.log(JSON.stringify({ matches }));
} catch (error) {
  console.error(JSON.stringify({ error: 'Read-only player lookup failed', code: error.code || error.name }));
  process.exitCode = 1;
} finally { for (const client of clients) await client.close(); }
