import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import {build} from "esbuild";
import {createRequire} from "node:module";
import {resolve} from "node:path";
import {renderToStaticMarkup} from "react-dom/server";
import {researchCase} from "./research-investigation-fixture.mjs";
import {investigationState,investigationChecks,requireInvestigation,investigationAnswers,readInvestigation,displayInvestigation} from "../lib/research-investigation.js";
import {answersFor} from "../lib/week-one-program-rules.js";
import {flightGameState} from "../lib/final-flight-games.js";
import {scoreFlightLevel} from "../lib/week-one-level-rules.js";
import {attemptsFor} from "./week-one-levels.test.mjs";

async function load(mockHooks) {
 const built=await build({entryPoints:["components/ResearchWorkbench.js"],bundle:true,packages:"external",platform:"node",format:"cjs",write:false,alias:{"@":resolve(".")},loader:{".js":"jsx"},jsx:"automatic"});
 const m={exports:{}},req=createRequire(import.meta.url);new Function("require","module","exports",built.outputFiles[0].text)(name=>name==="react"&&mockHooks?mockHooks:req(name),m,m.exports);return m.exports.default;
}
test("a real investigation requires actual claims, linked source excerpts and an observed test rather than instruction choices",()=>{
 const s=researchCase();assert.equal(investigationChecks(s).complete,true);assert.equal(investigationChecks(s).effort,true);
 for(const modify of [s=>s.claims.pop(),s=>s.evidence.pop(),s=>s.evidence[1].claimId="",s=>s.tests=[],s=>s.tests[0].observed="",s=>s.finding="",s=>s.url="https://chatgpt.com/"]) {
  const broken=researchCase();modify(broken);try{assert.equal(investigationChecks(broken).complete,false);assert.throws(()=>requireInvestigation(broken));}catch(e){if(e.code==="ERR_ASSERTION")throw e;assert.match(e.message,/claim|evidence/);}
 }
 assert.equal(investigationChecks(s,[s.url]).complete,false);
});
test("drafts retain unfinished capture text and a locked prediction without claiming completion",()=>{
 const s=investigationState({...researchCase(),tests:[],capture:{claim:"An unfinished claim "},activeTest:{claimId:"c1",evidenceId:"e1",prediction:"I expect thirty sales to cover fixed costs."}});
 assert.equal(s.capture.claim,"An unfinished claim ");assert.ok(s.activeTest);assert.equal(investigationChecks(s).complete,false);
 assert.deepEqual(flightGameState("D5-F01",{investigation:s}).investigation,s);
 assert.throws(()=>flightGameState("D4-G01",{investigation:s}));
});
test("invalid references, unsafe sources, duplicate IDs and oversized boards are rejected",()=>{
 for(const modify of [s=>s.evidence[0].url="javascript:alert(1)",s=>s.evidence[0].claimId="c99",s=>s.tests[0].evidenceId="e99",s=>s.evidence[1].id="e1",s=>s.claims[1].id="c1",s=>s.finding="x".repeat(8000)]) {const s=researchCase();modify(s);assert.throws(()=>investigationState(s));}
});
test("server derives canonical submission fields from the case; factual confidence is left to staff review",()=>{
 const rows=attemptsFor(5),a=rows[0].data.activity,s=researchCase();
 const report=investigationAnswers(s,a.fields);
 assert.equal(readInvestigation(report.evidence).claims[1].verdict,"unresolved");
 const normal=answersFor(a,{}, {...report,reason:"Forged automatic success",reflection:"Forged reflection"},true);
 assert.deepEqual(normal,report);
 rows[0].data.submissions[0].answers=report;
 assert.equal(scoreFlightLevel(5,rows).stars,3);
 const weak=researchCase();weak.finding="Short finding";rows[0].data.submissions[0].answers=investigationAnswers(weak,a.fields);
 assert.equal(scoreFlightLevel(5,rows).stars,1);
 assert.match(displayInvestigation(report.evidence),/Observed:/);assert.doesNotMatch(displayInvestigation(report.evidence),/Research investigation v1|"version":/);
});
test("duplicate source excerpts or AI-only supporting sources cannot satisfy the independent-evidence effort check",()=>{
 const s=researchCase();s.evidence[1]={...s.evidence[0],id:"e2",claimId:"c2"};assert.equal(investigationChecks(s).effort,false);
 const ai=researchCase();ai.evidence[0].url=ai.url;assert.equal(investigationChecks(ai).effort,false);
});
test("the research station renders actual artifacts and links without preset instruction answers",async()=>{
 const C=await load(),s=researchCase();
 const html=renderToStaticMarkup(React.createElement(C,{record:{data:{}},game:{answers:{},state:{investigation:s},patch(){}}}));
 for(const text of ["Claim signals","Evidence vault","Collect evidence","Capture claim","fictional campus shop","fictional-survey"])assert.ok(html.includes(text),text);
 assert.doesNotMatch(html,/MAKE YOUR CALL|PACK 2 CARDS|Choose the move|Keep the same original question/);
});
test("players can collect, connect, test and resolve their own case through the actual event handlers",async()=>{
 const C=await load({useState:()=>["",()=>{}]}),saved=[];let submitted=false;
 const game={answers:{},canWrite:true,state:{investigation:investigationState({version:1})},patch(next){game.state={...game.state,...next};saved.push(next);},submit(){submitted=true;}};
 const render=()=>C({game,record:{data:{}}});
 const nodes=(element,out=[])=>{if(!element||typeof element!=="object")return out;out.push(element);React.Children.forEach(element.props?.children,c=>nodes(c,out));return out;};
 const text=e=>typeof e==="string"?e:Array.isArray(e)?e.map(text).join(""):e?.props?text(e.props.children):"";
 const input=(id,value)=>{const e=nodes(render()).find(e=>e.props?.id===id);assert.ok(e,id);e.props.onChange({target:{value}});};
 const click=label=>{const b=nodes(render()).find(e=>e.type==="button"&&text(e).includes(label));assert.ok(b,label);assert.ok(!b.props.disabled,label);b.props.onClick();};
 input("research-chat-url",researchCase().url);
 for(const c of researchCase().claims){input("capture-claim",c.text);click("Capture claim");}
 for(const [i,e] of researchCase().evidence.entries()) {
  input("capture-source",e.url);input("capture-quote",e.quote);click("Collect evidence");
  const cards=nodes(render()).filter(n=>n.type==="button"&&n.props.className==="artifact-select");
  cards.find(n=>text(n).includes(`C${i+1} · FROM`)).props.onClick();
  nodes(render()).find(n=>n.type==="button"&&n.props.className==="artifact-select"&&text(n).includes(`E${i+1} · UNCONNECTED`)).props.onClick();
  click(e.relation);
 }
 click("Go to test bench");
 click("C1 ·");click("E1 ·");input("research-prediction",researchCase().tests[0].prediction);click("Lock prediction & investigate");
 assert.ok(game.state.investigation.activeTest);assert.equal(game.state.investigation.tests.length,0);
 input("research-observed",researchCase().tests[0].observed);click("Record observation");
 assert.equal(game.state.investigation.tests.length,1);
 click("Build your finding");input("research-finding",researchCase().finding);input("research-reflection",researchCase().reflection);
 click("Transmit investigation");assert.equal(submitted,true);assert.equal(investigationChecks(game.state.investigation).complete,true);assert.ok(saved.length>15);
});
