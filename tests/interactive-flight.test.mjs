import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {build} from 'esbuild';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {missionTask,taskAnswer,readTaskAnswer,quizOptionOrder,displayTaskAnswer} from '../lib/flight-mission-tasks.js';
import {researchThread,researchLinkStatus} from '../lib/research-thread.js';
import {answersFor,quizScore,publicActivity} from '../lib/week-one-program-rules.js';
import {flightGameState} from '../lib/final-flight-games.js';
import {scoreFlightLevel} from '../lib/week-one-level-rules.js';
import {attemptsFor,pack} from './week-one-levels.test.mjs';
async function load(file,name='default') {
 const b=await build({entryPoints:[file],bundle:true,packages:'external',platform:'node',format:'cjs',write:false,alias:{'@':resolve('.')},loader:{'.js':'jsx'},jsx:'automatic'});
 const m={exports:{}};new Function('require','module','exports',b.outputFiles[0].text)(createRequire(import.meta.url),m,m.exports);return m.exports[name];
}
const render=(C,props)=>renderToStaticMarkup(React.createElement(C,props));
function interactiveRows(day) {
 const rows=attemptsFor(day);
 for(const r of rows) for(const key of r.data.activity.fields) {
  const task=missionTask(r.data.activity,r.data.variant,key);
  if(task)r.data.submissions[0].answers[key]=taskAnswer(task,task.assessment==='focus'?[0]:task.correct);
 }
 return rows;
}

test('Level 4 keeps its existing evidence UI; Level 5 keeps only its link and two personal field notes',()=>{
 for(const a of pack(4).activities)for(const key of a.fields)assert.equal(missionTask(a,a.variants[0],key),null,key);
 const a=pack(5).activities[0];
 assert.deepEqual(a.fields.filter(key=>!missionTask(a,a.variants[0],key)).sort(),['reflection','takeaway','url']);
});
test('server checks canonical task cards, counts, order, and checkpoint identity rather than client success flags',()=>{
 const a=pack(5).activities[0],task=missionTask(a,a.variants[0],'experiment');
 const valid=taskAnswer(task,task.correct);
 assert.equal(readTaskAnswer(task,valid).correct,true);
 const wrong=taskAnswer(task,[...task.correct].reverse());
 assert.equal(readTaskAnswer(task,wrong).correct,false);
 assert.equal(answersFor(a,a.variants[0],{experiment:valid}).experiment,valid);
 for(const value of [valid.replace('Define','Fabricate'),valid.replace('/experiment','/frame'),valid.replace(':0,1,2,3]',':99]')])assert.throws(()=>answersFor(a,a.variants[0],{experiment:value}));
 assert.throws(()=>taskAnswer(task,[0,1]));assert.throws(()=>taskAnswer(task,[0,0,2,3]));
 assert.throws(()=>answersFor(pack(5).activities[0],{}, {reflection:valid}));
 assert.doesNotMatch(displayTaskAnswer(valid),/Flight decision v1/);
});
test('interactive effort earns stars from sound decisions; wrong routes do not pass simply because the text is long',()=>{
 for(const day of [5]) {
  const rows=interactiveRows(day);
  assert.equal(scoreFlightLevel(day,rows).stars,3);
  const a=rows[0].data.activity,task=missionTask(a,rows[0].data.variant,'experiment');
  rows[0].data.submissions[0].answers.experiment=taskAnswer(task,[...task.correct].reverse());
  assert.equal(scoreFlightLevel(day,rows).stars,1);
 }
});
test('partial routes are bounded saved aids and cannot award completion',()=>{
 assert.deepEqual(flightGameState('D5-F01',{taskDrafts:{experiment:[2,0]},stars:3}),{taskDrafts:{experiment:[2,0]}});
 for(const taskDrafts of [null,[],{experiment:[0,0]},{experiment:[999]},{experiment:'win'},{'bad.key':[0]}])assert.throws(()=>flightGameState('D5-F01',{taskDrafts}));
});
test('quiz option order varies A–D, stays stable on resume, and keeps original scoring indices',()=>{
 const a=pack(5).activities[1],positions=[];
 for(const [i,q] of a.questions.entries()) {
  const order=quizOptionOrder(q,i,'same-attempt:started');
  assert.deepEqual([...order].sort(),[0,1,2,3]);
  assert.deepEqual(quizOptionOrder(q,i,'same-attempt:started'),order);
  positions.push(order.indexOf(q.correct));
 }
 assert.equal(new Set(positions).size,4);
 for(const index of [0,1,2,3])assert.ok(positions.filter(i=>i===index).length>=3);
 const answers=Object.fromEntries(a.questions.map(q=>[q.id,q.correct]));
 assert.equal(quizScore(a,answers),100);
 assert.ok(publicActivity(a).questions.every(q=>!('correct' in q)));
});
test('research links accept saved full URLs and unambiguous pasted Markdown without accepting homepages or recycled chats',()=>{
 const url='https://chatgpt.com/share/new-research';
 for(const value of [url,`  ${url}  `,`[My new research](${url})`,`<${url}>`])assert.equal(researchThread(value),url);
 assert.equal(researchLinkStatus(url).valid,true);
 for(const value of ['https://chatgpt.com','https://chatgpt.com/','http://chatgpt.com/share/a','not a url',`${url} https://example.org/other`])assert.equal(researchLinkStatus(value).valid,false);
 assert.equal(researchLinkStatus(url+'?source=copy',[url+'/']).valid,false);
 const a=pack(5).activities[0];
 assert.equal(answersFor(a,{}, {url:`[AI thread](${url})`},true).url,url);
});
test('Level 5 tasks render clickable decisions and route slots without answer textareas; legacy notes are retained',async()=>{
 const C=await load('components/FlightEvidenceConsole.js'),a=pack(5).activities[0];
 const game={answers:{experiment:'My earlier written experiment remains safely stored.'},state:{taskDrafts:{experiment:[0,1]}},cursor:a.fields.indexOf('experiment'),count:1,total:a.fields.length,canWrite:true};
 const html=render(C,{game,record:{_id:'sample',data:{activity:a,variant:a.variants[0]}},passport:true});
 assert.match(html,/Your ordered test route/);assert.match(html,/Available moves/);assert.match(html,/2\/4 moves placed/);
 assert.match(html,/My earlier written experiment/);assert.doesNotMatch(html,/<textarea|<input|<select/);
});
test('a filled but invalid AI link is marked for correction before transmission, while valid saved links remain ready',async()=>{
 const C=await load('components/FlightEvidenceConsole.js'),a=pack(5).activities[0],record={_id:'sample',data:{activity:a,variant:a.variants[0]}};
 const game={answers:{url:'https://chatgpt.com'},state:{},cursor:a.fields.indexOf('url'),count:0,total:a.fields.length,canWrite:true};
 const invalid=render(C,{game,record,passport:true});
 assert.match(invalid,/aria-invalid="true"/);assert.match(invalid,/AI link needs attention/);
 const valid=render(C,{game:{...game,answers:{url:'https://chatgpt.com/share/new-thread'}},record,passport:true});
 assert.doesNotMatch(valid,/aria-invalid="true"/);assert.match(valid,/Conversation link ready/);
});

async function flightHookHarness(record) {
 const slots=[];let cursor=0;const hooks={useRef(v){const i=cursor++;return slots[i]||={current:v};},useState(v){const i=cursor++;if(!(i in slots))slots[i]=typeof v==='function'?v():v;return[slots[i],next=>slots[i]=typeof next==='function'?next(slots[i]):next];},useEffect(){}};
 const b=await build({entryPoints:['components/useFlightAttempt.js'],bundle:true,packages:'external',platform:'node',format:'cjs',write:false,alias:{'@':resolve('.')},loader:{'.js':'jsx'}});
 const m={exports:{}},req=createRequire(import.meta.url);new Function('require','module','exports',b.outputFiles[0].text)(n=>n==='react'?hooks:req(n),m,m.exports);
 const actions=[];const props={record,ownerId:'p',now:new Date(record.data.startedAt),open:true,act:async(...args)=>{actions.push(args);return true;}};
 return {actions,render(){cursor=0;return m.exports.default(props);}};
}
test('transmitting with a bad saved link opens the exact link checkpoint; correcting it submits without losing task evidence',async()=>{
 const row=interactiveRows(5)[0],a=row.data.activity;
 const record={...row,_id:'link-test',version:7,data:{...row.data,draft:{...row.data.submissions[0].answers,url:'https://chatgpt.com/'},submissions:[],submittedAt:null,gameState:{cursor:a.fields.indexOf('reflection')}}};
 const h=await flightHookHarness(record),previousFetch=globalThis.fetch;let saved;
 globalThis.fetch=async(_url,options)=>{saved=JSON.parse(options.body);return{ok:true,json:async()=>({attemptVersion:8})};};
 try {
  await h.render().submit();let game=h.render();
  assert.equal(game.cursor,a.fields.indexOf('url'));assert.match(game.error,/AI link needs attention/);assert.equal(h.actions.length,0);
  game.update('url','https://chatgpt.com/share/fresh-valid');game=h.render();await game.submit();
  assert.equal(h.actions.length,1);assert.equal(h.actions[0][1].useSavedDraft,true);
  assert.equal(saved.answers.url,'https://chatgpt.com/share/fresh-valid');assert.match(saved.answers.experiment,/Flight decision v1/);
 } finally {globalThis.fetch=previousFetch;}
});
test('a changed but unlocked decision cannot silently submit the earlier locked answer',async()=>{
 const row=interactiveRows(5)[0],a=row.data.activity;
 const record={...row,_id:'decision-test',version:1,data:{...row.data,draft:row.data.submissions[0].answers,submissions:[],submittedAt:null,gameState:{taskDrafts:{experiment:[1,0]}}}};
 const h=await flightHookHarness(record);await h.render().submit();
 const game=h.render();assert.equal(game.cursor,a.fields.indexOf('experiment'));assert.match(game.error,/Lock this decision/);assert.equal(h.actions.length,0);
});


test('research submission flushes the latest case instead of transmitting an older generated summary',async()=>{
 const {researchCase}=await import('./research-investigation-fixture.mjs');
 const {readInvestigation}=await import('../lib/research-investigation.js');
 const row=interactiveRows(5)[0],board=researchCase();board.finding='This is the newest finding written after investigating the actual source and recording the observed result.';
 const record={...row,_id:'research-submit',version:7,data:{...row.data,draft:row.data.submissions[0].answers,submissions:[],submittedAt:null,gameState:{investigation:board}}};
 const h=await flightHookHarness(record),oldFetch=globalThis.fetch;let payload;
 globalThis.fetch=async(_url,options)=>{payload=JSON.parse(options.body);return{ok:true,json:async()=>({attemptVersion:8})};};
 try{await h.render().submit();assert.equal(h.actions.length,1);assert.equal(readInvestigation(payload.answers.evidence).finding,board.finding);assert.equal(payload.gameState.investigation.finding,board.finding);assert.equal(h.actions[0][1].useSavedDraft,true);}finally{globalThis.fetch=oldFetch;}
});
