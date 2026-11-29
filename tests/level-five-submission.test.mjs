import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {build} from "esbuild";
import {createRequire} from "node:module";
import {resolve} from "node:path";
import {missionSubmissionReceipt,applyMissionSubmission} from "../lib/mission-submission.js";
import {attemptComplete} from "../lib/final-flight-games.js";
import {researchCase} from "./research-investigation-fixture.mjs";
import {investigationAnswers} from "../lib/research-investigation.js";
import {pack,start,later} from "./week-one-levels.test.mjs";

async function load(path,name="default",hooks) {
 const b=await build({entryPoints:[path],bundle:true,packages:"external",platform:"node",format:"cjs",write:false,alias:{"@":resolve(".")},loader:{".js":"jsx"},jsx:"automatic"});
 const m={exports:{}},req=createRequire(import.meta.url);new Function("require","module","exports",b.outputFiles[0].text)(n=>n==="react"&&hooks?hooks:req(n),m,m.exports);return m.exports[name];
}
const record=()=>{const a=pack(5).activities[0];return {_id:"p:fitness",userId:"p",activityId:a.id,day:5,version:4,data:{activity:a,variant:{reference:"PRIVATE REFERENCE"},startedAt:start.toISOString(),deadline:later(90).toISOString(),draft:{},gameState:{investigation:researchCase()},submissions:[]}};};
function hookSlots(){const slots=[];let cursor=0;return {reset(){cursor=0;},hooks:{useState(v){const i=cursor++;if(!(i in slots))slots[i]=typeof v==="function"?v():v;return [slots[i],n=>slots[i]=typeof n==="function"?n(slots[i]):n];},useRef(v){const i=cursor++;return slots[i]||={current:v};},useEffect(){}}};}

test("submission receipts confirm only the player's own saved work and never disclose answer keys or references",()=>{
 const r=record();r.data.activity.questions=[{correct:2,reference:"SECRET KEY"}];r.data.result={percent:100,status:"ACCEPTED"};r.data.submittedAt=later(10).toISOString();r.data.submissions=[{id:"s1",answers:{url:researchCase().url},complete:true}];
 const receipt=missionSubmissionReceipt(r),encoded=JSON.stringify(receipt);
 assert.doesNotMatch(encoded,/PRIVATE REFERENCE|SECRET KEY|correct|percent/);
 const state={user:{_id:"p"},weekOneProgram:{attempts:[{...r,version:3,data:{...r.data,submissions:[],submittedAt:null}}]}};
 const updated=applyMissionSubmission(state,receipt);
 assert.equal(attemptComplete(updated.weekOneProgram.attempts[0]),true);
 assert.equal(applyMissionSubmission(updated,receipt).weekOneProgram.attempts[0].data.submissions.length,1);
 assert.equal(applyMissionSubmission({...state,user:{_id:"other"}},receipt).weekOneProgram.attempts[0].version,3);
 assert.equal(applyMissionSubmission(updated,{...receipt,version:2}),updated);
});
test("Level 5 sends one atomic submission without a preliminary save, and blocks repeated clicks",async()=>{
 const slots=hookSlots(),Hook=await load("components/useFlightAttempt.js","default",slots.hooks),r=record(),actions=[];let finish;
 const oldFetch=globalThis.fetch;globalThis.fetch=async()=>{throw Error("A separate draft request must not be needed.");};
 const props={record:r,ownerId:"p",now:later(5),open:true,act:async(...args)=>{actions.push(args);return new Promise(resolve=>finish=resolve);}};
 const render=()=>{slots.reset();return Hook(props);};
 try {
  const game=render(),first=game.submit();const second=game.submit();await Promise.resolve();await Promise.resolve();
  assert.equal(actions.length,1);assert.equal(render().busy,true);assert.equal(render().complete,false);
  const [,body,,options]=actions[0];assert.equal(body.atomicSubmission,true);assert.equal(body.useSavedDraft,false);assert.equal(body.attemptStartedAt,r.data.startedAt);assert.equal(options.backgroundRefresh,true);assert.ok(body.draftBase);
  assert.equal(body.gameState.investigation.claims.length,2);assert.match(body.answers.evidence,/Research investigation v1/);
  r.version++;r.data.draft=investigationAnswers(researchCase(),r.data.activity.fields);r.data.submittedAt=later(5).toISOString();r.data.submissions=[{id:"s1",answers:r.data.draft,complete:true}];
  finish({success:true,attemptVersion:r.version,submissionReceipt:missionSubmissionReceipt(r)});await Promise.all([first,second]);assert.equal(render().busy,false);
 }finally{globalThis.fetch=oldFetch;}
});
test("the next-part button opens the unfinished mission and does not start its timer",async()=>{
 const Continue=await load("components/FinalFlightTrial.js","RemainingFlightMission"),activities=pack(5).activities;
 let selected;const props={activities,attempts:[],currentId:activities[0].id,choose:id=>selected=id,busy:false};
 let element=Continue(props),html=renderToStaticMarkup(element);assert.match(html,/Continue to Part 2/);assert.match(html,/timer starts when you begin/);
 const button=React.Children.toArray(element.props.children).find(e=>e.type==="button");button.props.onClick();assert.equal(selected,activities[1].id);
 const resumed=renderToStaticMarkup(Continue({...props,attempts:[{activityId:activities[1].id,data:{}}]}));assert.match(resumed,/Resume Part 2/);
 const complete={activityId:activities[1].id,data:{activity:activities[1],submittedAt:"saved",submissions:[{answers:Object.fromEntries(activities[1].questions.map(q=>[q.id,0]))}]}};
 assert.doesNotMatch(renderToStaticMarkup(Continue({...props,attempts:[complete]})),/<button/);
 const reverse=renderToStaticMarkup(Continue({...props,currentId:activities[1].id}));assert.match(reverse,/Part 1/);
});
test("final submission waits for an in-flight autosave, then uses its acknowledged revision without another save",async()=>{
 const slots=hookSlots(),Hook=await load("components/useSavedWork.js","default",slots.hooks);let release;let posts=0;
 const oldFetch=globalThis.fetch;globalThis.fetch=async()=>{posts++;return new Promise(resolve=>release=()=>resolve({ok:true,json:async()=>({attemptVersion:8})}));};
 const props={value:{answers:{a:"changed"},board:{}},initialValue:{answers:{a:"old"},board:{}},initialVersion:7,ownerId:"p",enabled:true,attemptStartedAt:"start",endpoint:"/api/week1/program/attempt-save",buildBody:(v,version)=>({...v,attemptVersion:version})};
 const render=()=>{slots.reset();return Hook(props);};
 try{
  const work=render(),save=work.flush();await Promise.resolve();await Promise.resolve();let sent;
  const submit=work.transmit({answers:{a:"final"},board:{}},async value=>{sent=value;return{attemptVersion:9};});
  assert.equal(sent,undefined);release();await save;await submit;assert.equal(posts,1);assert.equal(sent.version,8);assert.equal(sent.value.answers.a,"final");assert.equal(sent.base.answers.a,"changed");
 }finally{globalThis.fetch=oldFetch;}
});

