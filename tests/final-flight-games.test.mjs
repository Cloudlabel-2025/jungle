import test from "node:test";
import assert from "node:assert/strict";
import {build} from "esbuild";
import {createRequire} from "node:module";
import {resolve} from "node:path";
import React from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {flightGameState,attemptComplete,experimentFeedback,firstUnanswered,fireJourney,finalFlightJourney} from "../lib/final-flight-games.js";
import {pack,start,later} from "./week-one-levels.test.mjs";
const noAction=()=>assert.fail("Rendering must not mutate progress");
async function load(file,name="default") {
  const b=await build({entryPoints:[file],bundle:true,packages:"external",platform:"node",format:"cjs",write:false,alias:{"@":resolve(".")},loader:{".js":"jsx"},jsx:"automatic"});
  const m={exports:{}};new Function("require","module","exports",b.outputFiles[0].text)(createRequire(import.meta.url),m,m.exports);return m.exports[name];
}
const render=(C,props)=>renderToStaticMarkup(React.createElement(C,props));
function fixture(day,index=0,draft={},gameState) {
  const activity=pack(day).activities[index];
  return {_id:`p:${activity.id}`,activityId:activity.id,day,version:3,data:{activity,variant:activity.variants?.[0]||null,startedAt:start.toISOString(),deadline:later(activity.durationMinutes).toISOString(),draft,gameState,extensions:[],submissions:[]}};
}
function player(day,attempts=[]) {return {user:{_id:"p"},weekOneProgram:{days:[{...pack(day),state:"OPEN"}],attempts,levelResults:[],progression:{mode:"COMPLETION",levels:[{day,available:true}]}}};}

test("board metadata is bounded and cannot award completion or rewards",()=>{
  assert.deepEqual(flightGameState("D4-G02",{actor:"other",policy:"owner",runs:1,stars:3,xp:999,completed:true}),{runs:1,actor:"other",policy:"owner"});
  assert.throws(()=>flightGameState("D1-R01",{}));
  for(const state of [{cursor:-1},{runs:1000},{policy:"admin"},{mode:"win"},{actor:[]},null])assert.throws(()=>flightGameState("D4-G01",state));
  assert.equal(experimentFeedback(true,{actor:"other",policy:"signin"}).safe,false);
  assert.equal(experimentFeedback(true,{actor:"other",policy:"owner"}).safe,true);
  assert.match(experimentFeedback(true,{actor:"self",policy:"owner"}).text,/another identity/);
  assert.equal(experimentFeedback(false,{plan:"success"}).safe,false);
  assert.equal(experimentFeedback(false,{plan:"fair"}).safe,true);
});
test("quiz completion requires saved submission and every valid answer; saved cursor fallback finds unanswered questions",()=>{
  const r=fixture(5,1),q=r.data.activity.questions;
  r.data.submittedAt=later(10).toISOString();r.data.submissions=[{answers:{[q[0].id]:0},expired:true}];
  assert.equal(attemptComplete(r),false);
  const answers=Object.fromEntries(q.map(a=>[a.id,0]));r.data.submissions[0].answers=answers;
  assert.equal(attemptComplete(r),true);delete answers[q[3].id];
  assert.equal(firstUnanswered(r.data.activity,answers),3);assert.equal(attemptComplete(r),false);
});
test("Level 4 dossier board and Level 5 cockpit have distinct gameplay and protected locks",async()=>{
  const C=await load("components/FlightFinale.js");
  const four=render(C,{data:player(4),dayNumber:4,act:noAction,now:later(5)});
  const five=render(C,{data:player(5),dayNumber:5,act:noAction,now:later(5)});
  assert.match(four,/Investigation Deck/);assert.match(four,/Break the seal/);assert.match(four,/deck-dossier/);
  assert.doesNotMatch(four,/trial-flightplan|l2-comic|signal-lab-bays|<textarea|<select/);
  assert.match(five,/Captain’s Run/);assert.match(five,/trial-flightplan/);assert.match(five,/Then vs. now/);assert.match(five,/Clear the checkpoints/);
  assert.doesNotMatch(five,/deck-dossier|l2-comic|signal-lab-bays|<textarea|<select/);
  const locked=player(4);locked.weekOneProgram.progression.levels[0].available=false;
  const html=render(C,{data:locked,dayNumber:4,act:noAction,now:later(5)});
  assert.match(html,/Complete Level 3/);assert.doesNotMatch(html,/Break the seal/);
});
test("saved dossiers restore the board, report and pinned custom scenario with original timers",async()=>{
  const C=await load("components/FlightFinale.js"),r=fixture(4,1,{}, {actor:"other",policy:"owner",runs:1,mode:"board"});
  r.data.variant.brief="A custom case supplied by CC. Never replace this saved briefing.";
  const html=render(C,{data:player(4,[r]),dayNumber:4,act:noAction,now:later(5)});
  assert.match(html,/Request blocked/);assert.match(html,/Another crew record/);assert.match(html,/custom case supplied by CC/);
  r.data.gameState={mode:"report",cursor:2};r.data.draft={reason:"My saved reasoning about a custom permission failure."};
  const restored=render(C,{data:player(4,[r]),dayNumber:4,act:noAction,now:later(5)});
  assert.match(restored,/My saved reasoning/);assert.match(restored,/25:00/);
  const expired=render(C,{data:player(4,[r]),dayNumber:4,act:noAction,now:later(1000)});
  assert.match(expired,/readOnly|readonly/);assert.match(expired,/Transmit saved evidence/);
});
test("Level 5 restores the saved quiz answer and current checkpoint without exposing the whole quiz as a form",async()=>{
  const C=await load("components/FlightFinale.js"),r=fixture(5,1,{}, {cursor:3});
  const q=r.data.activity.questions[3];r.data.draft[q.id]=2;
  const html=render(C,{data:player(5,[r]),dayNumber:5,act:noAction,now:later(5)});
  assert.ok(html.includes(q.question));assert.match(html,/Knowledge checkpoint/);assert.match(html,/aria-pressed="true"/);
  assert.doesNotMatch(html,/<select|<textarea|type="radio"/);
  assert.match(html,/25:00/);
  assert.equal(r.data.deadline,later(30).toISOString());
});

test("Level 4 exposes both mission states and a complete report can be transmitted with local save feedback",async()=>{
  const C=await load("components/FlightFinale.js"),activity=pack(4).activities[1];
  const answers=Object.fromEntries(activity.fields.map(key=>[key,`Saved ${key} evidence and a distinct verification explanation.`]));
  const r=fixture(4,1,answers,{mode:"report",cursor:8});
  const html=render(C,{data:player(4,[r]),dayNumber:4,act:noAction,now:later(5)});
  assert.match(html,/aria-label="Level 4 missions"/);
  for(const a of pack(4).activities)assert.ok(html.includes(a.name));
  assert.match(html,/Short MC update/);
  assert.match(html,/9\/9 checkpoints filled · 9\/9 saved/);
  assert.match(html,/<button class="finale-button"><svg[^]*?Transmit discovery<\/button>/);
  assert.match(html,/evidence-submit-status/);
  assert.match(html,/aria-label="FIRE investigation journey"/);
  assert.match(html,/Brief the crew/);
});

test("the FIRE journey groups every required answer once and preserves both investigation contracts",()=>{
  for(const activity of pack(4).activities){
    const stages=fireJourney(activity.fields),keys=stages.flatMap(stage=>stage.fields);
    assert.deepEqual([...keys].sort(),[...activity.fields].sort());
    assert.equal(new Set(keys).size,activity.fields.length);
    assert.deepEqual(stages.slice(0,4).map(stage=>stage.mark),["F","I","R","E"]);
    assert.equal(stages[1].title,"Integrate");
  }
});

test("the final discovery flight groups all evidence once and resumes using original saved field indices",()=>{
  const activity=pack(5).activities[0],stages=finalFlightJourney(activity.fields);
  assert.equal(stages.length,4);
  assert.deepEqual(stages.flatMap(stage=>stage.fields).sort(),[...activity.fields].sort());
  assert.equal(firstUnanswered(activity,{}),activity.fields.indexOf("scene"));
  assert.equal(firstUnanswered(activity,{scene:"My original question",need:"What I need to check"}),activity.fields.indexOf("url"));
});

test("Level 5 discovery uses a research workbench and companion instead of the old stamp checklist",async()=>{
  const C=await load("components/FlightFinale.js"),r=fixture(5,0,{}, {cursor:5});
  r.data.variant={brief:"Our original fictional question remains pinned.",sourceUrl:"https://example.org/original"};
  const html=render(C,{data:player(5,[r]),dayNumber:5,act:noAction,now:later(5)});
  for(const text of ["Level 5 missions","Discovery flight","Research investigation workbench","Collect &amp; connect","Test the claim","Resolve the case","Kiko / Flight guidance","original fictional question"])assert.ok(html.includes(text),text);
  assert.doesNotMatch(html,/PASSPORT STAMP|STAMP 01|RECORDED/);
  assert.match(html,/Go to test bench/);
});

test("an incomplete saved quiz keeps its evidence available without obsolete staff-only replay advice",async()=>{
  const Debrief=await load("components/FlightEvidenceConsole.js","AttemptDebrief"),r=fixture(5,1);
  r.data.submissions=[{id:"saved-quiz",answers:{}}];
  const html=render(Debrief,{game:{complete:false,sealed:true,expired:true,canWrite:true},record:r});
  assert.match(html,/Your answers remain saved for review/);
  assert.doesNotMatch(html,/Ask MC or CC to allow a replay/);
});

test("FIRE navigation follows the stage order while retaining saved answer field indices",async()=>{
  const Console=await load("components/FlightEvidenceConsole.js"),r=fixture(4,1);let moved;
  const game={answers:{},cursor:2,count:0,total:r.data.activity.fields.length,canWrite:true,move:index=>{moved=index;}};
  function buttons(element,result=[]){if(!element||typeof element!=="object")return result;if(element.type==="button")result.push(element);React.Children.forEach(element.props?.children,child=>buttons(child,result));return result;}
  const text=element=>typeof element==="string"?element:Array.isArray(element)?element.map(text).join(""):element?.props?text(element.props.children):"";
  const next=buttons(Console({game,record:r})).find(button=>text(button).includes("Continue investigation"));
  next.props.onClick();assert.equal(r.data.activity.fields[moved],"layer","reasoning continues to the affected layer before experiments");
  const back=buttons(Console({game:{...game,cursor:moved},record:r})).find(button=>text(button).includes("Back"));
  back.props.onClick();assert.equal(moved,2);
});

test("a failed report submission displays its exact error next to the transmit action",async()=>{
  const Console=await load("components/FlightEvidenceConsole.js"),r=fixture(4,1);
  const game={answers:{},cursor:8,count:0,total:9,canWrite:true,expired:false,error:"Attempt changed in another session. Refresh before saving.",status:"Not saved",busy:false};
  const html=render(Console,{game,record:r});
  assert.match(html,/evidence-submit-error[^]*?Attempt changed in another session/);
  assert.match(html,/Still needed:/);
  assert.match(html,/Diagnostic check 2/);
});
