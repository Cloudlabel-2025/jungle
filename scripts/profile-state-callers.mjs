import { mkdir, writeFile } from 'node:fs/promises';
import mongoose from 'mongoose';
import { disposableReplica, fixtureEnvironment, questFixture } from './phase-nineteen-fixtures.mjs';
import { realisticHistory } from './realistic-local-fixtures.mjs';
import { snapshot } from '../lib/snapshot.js';
const replica=await disposableReplica(), directory='artifacts/local-completion/callers', calls=[];
try {
 Object.assign(process.env,fixtureEnvironment(replica,'p19_state_callers'));
 const fixture=await questFixture(1);await realisticHistory(fixture,replica);await snapshot(fixture.gamers[0]);
 const findOne=mongoose.Model.findOne;
 mongoose.Model.findOne=function(...args){if(this.collection?.name==='users')calls.push({filter:args[0],caller:Error().stack});return findOne.apply(this,args);};
 try{await snapshot(fixture.gamers[0]);}finally{mongoose.Model.findOne=findOne;}
 await mkdir(directory,{recursive:true});await writeFile(`${directory}/summary.json`,JSON.stringify(calls,null,2));
 console.log(JSON.stringify(calls));
}finally{await mongoose.disconnect();await replica.stop();}
