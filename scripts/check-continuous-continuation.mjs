// Diagnostic resumption of our own executed foundation backup. A passing run
// here is not relabelled as the uninterrupted six-week acceptance run.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import mongoose from 'mongoose';
import { disposableReplica, fixtureEnvironment } from './phase-nineteen-fixtures.mjs';
import { restoreBackup } from '../lib/college-admin.js';
import { connect, models } from '../lib/db.js';
import { continueSixWeekProgramme } from '../tests/local-six-week-journey.mjs';
const replica=await disposableReplica();
try{
 Object.assign(process.env,fixtureEnvironment(replica,'p19_continuous_diagnostic'),{P20_LOCAL_ONLY:'true',P20_SAVE_FOUNDATION:'false',P20_EVIDENCE_DIRECTORY:resolve(process.argv.find(x=>x.startsWith('--evidence='))?.slice(11)||'artifacts/local-completion/continuation-diagnostic')});
 await mkdir(process.env.P20_EVIDENCE_DIRECTORY,{recursive:true});
 await connect();assert.equal(mongoose.connection.host,'127.0.0.1');
 await restoreBackup(mongoose.connection,'artifacts/local-completion/continuous-retest-2/foundation-checkpoint');
 const users=await models.User.find().lean(),cc=users.find(u=>u._id==='cc'),mc=users.find(u=>u._id==='mc'),gamers=users.filter(u=>/^g\d\d$/.test(u._id));
 await continueSixWeekProgramme({cc,mc,gamers});
 console.log('Diagnostic continuation passed; uninterrupted run still required.');
}finally{await mongoose.disconnect();await replica.stop();}
