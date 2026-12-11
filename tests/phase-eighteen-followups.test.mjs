import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { mkdir, writeFile } from 'node:fs/promises';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { build } from 'esbuild';
import { models, connect } from '../lib/db.js';
import { dayOneAction, dayOneSnapshot } from '../lib/day-one.js';
import { weekOneAction, weekOneSnapshot } from '../lib/week-one.js';
import { programAction } from '../lib/week-one-program.js';
import { buildDayOneSetup } from '../lib/day-one-setup.js';
import { validateSetup } from '../lib/day-one-rules.js';
import { SCHEDULED_BASELINE_POLICY } from '../lib/day-one-policy.js';
import { fixtureConfig } from './day-one-fixture.mjs';
import { publishFixtureRules } from './week-one-program-fixture.mjs';

test('W1-06: current setup labels required schedule and permits default optional coaching fields', async () => {
  const bundle = await build({entryPoints:['components/DayOneSetup.js'],bundle:true,packages:'external',platform:'node',format:'cjs',write:false,
    alias:{'@':resolve('.')},loader:{'.js':'jsx'},jsx:'automatic'});
  const module={exports:{}};
  new Function('require','module','exports',bundle.outputFiles[0].text)(createRequire(import.meta.url),module,module.exports);
  const base=fixtureConfig();
  const html=renderToStaticMarkup(React.createElement(module.exports.default,{data:{user:{role:'CENTRE_COMMAND'},
    weekOne:{progressionMode:'SCHEDULED'},dayOne:{draft:base,setupPolicy:SCHEDULED_BASELINE_POLICY,state:'DRAFT',roster:[]}},act:async()=>true}));
  for(const field of ['day','startTime','endTime']) assert.match(html,new RegExp(`name="${field}"[^>]*required|name="${field}"[^>]*`));
  const inputs=[...html.matchAll(/<input[^>]+>/g)].map(m=>m[0]);
  for(const field of ['day','startTime','endTime']) assert.ok(inputs.some(tag=>tag.includes(`name="${field}"`)&&/\brequired=""/.test(tag)));
  assert.doesNotMatch(html,/Optional.*(?:marking|champion)|(?:marking|champion).*Optional/i);
  const values={day:base.day,startTime:'09:00',endTime:'17:00',selectionMode:'legacy',preparing:true,setupPolicy:SCHEDULED_BASELINE_POLICY};
  const config=buildDayOneSetup({...base,markingInstructions:'',championPrompt:''},values);
  assert.doesNotThrow(()=>validateSetup(config,{scheduled:true}));
  assert.ok(config.markingInstructions && config.championPrompt);
  assert.throws(()=>buildDayOneSetup(base,{...values,day:''}),/date, start time and finish time/);
  const blank={...config,genres:config.genres.map((g,i)=>i===0?{...g,question:''}:g)};
  assert.throws(()=>validateSetup(blank,{scheduled:true}));
  await mkdir('tmp/phase-eighteen-evidence',{recursive:true});
  await writeFile('tmp/phase-eighteen-evidence/W1-06-setup.html',html);
});

test('Phase 18 negative submissions retain records, balances and audit history', {skip:!process.env.TEST_MONGODB_URI},async t=>{
  const uri=new URL(process.env.TEST_MONGODB_URI); uri.pathname=`/phase18_negative_${Date.now()}`;
  process.env.MONGODB_URI=uri.toString();
  process.env.TENANCY_ENABLED='false';
  await connect(); for(const model of Object.values(models))await model.init();
  const g={_id:'p18-player',name:'Synthetic Player',email:'player@phase18.invalid',role:'GAMER',cohortId:'alpha'};
  const cc={...g,_id:'p18-cc',email:'cc@phase18.invalid',role:'CENTRE_COMMAND'};
  const config=fixtureConfig(),now=new Date(config.officialStart);
  const digest=async()=>createHash('sha256').update(JSON.stringify(await Promise.all([
    models.DayOneRecord.find().sort({_id:1}).lean(),models.WeekOneAttempt.find().sort({_id:1}).lean(),
    models.WeekOneEvent.find().sort({_id:1}).lean(),models.User.find().sort({_id:1}).lean(),
    models.WeekOneLearner.find().sort({_id:1}).lean(),
  ]))).digest('hex');
  try{
    await models.User.insertMany([g,cc]);
    await models.Cohort.create({_id:'alpha',name:'Disposable Phase 18',college:'Synthetic',startDate:config.day,currentWeek:1});
    await dayOneAction(cc,'release',{config,revision:0},now);
    await publishFixtureRules(cc,now);
    await programAction(cc,'settings',{settings:{...(await import('../lib/week-one-program-rules.js')).defaultSettings(),progressionMode:'SCHEDULED'}},now);
    await t.test('W1-18: direct unreleased activity start and final submission create no attempt or event',async()=>{
      const before=await digest();
      await assert.rejects(programAction(g,'attempt-start',{activityId:'D2-G01',variantId:'variant-1'},now));
      await assert.rejects(programAction(g,'attempt-submit',{attemptId:'unreleased-nonexistent',answers:{url:'https://example.invalid/fixture'}},now));
      assert.equal(await models.WeekOneAttempt.countDocuments(),0);
      assert.equal(await digest(),before);
    });
    await weekOneAction(cc,'open',{day:1,revision:(await weekOneSnapshot(cc)).revision},now);
    for(const [action,body]of [['clock',{}],['genre',{genreId:'genre-1'}],['acknowledge',{}],['start',{}]])await dayOneAction(g,action,body,now);
    await t.test('W1-A01: blank final research link fails without submission, reward or audit event',async()=>{
      const before=await digest();
      const record=(await dayOneSnapshot(g)).records[0];
      await assert.rejects(dayOneAction(g,'submit',{url:'   ',version:record.version},new Date(now.getTime()+60000)),e=>e.status===400);
      assert.equal(await digest(),before);
      assert.equal((await models.DayOneRecord.findOne({userId:g._id}).lean()).data.submissions.length,0);
    });
    await t.test('W1-A02: blank EOD fails without reflection, reward or audit event',async()=>{
      const before=await digest();
      await assert.rejects(dayOneAction(g,'eod',{text:'   '},new Date(now.getTime()+60000)),e=>e.status===400);
      assert.equal(await digest(),before);
      assert.ok(!(await models.DayOneRecord.findOne({userId:g._id}).lean()).data.eod);
    });
  }finally{await mongoose.disconnect();}
});
