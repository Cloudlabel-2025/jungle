import test from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { resolve } from "node:path";
import { createRequire } from "node:module";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { publicFoundation } from "../lib/academy-foundation-project.js";
import { teamFoundationVersion } from "../lib/academy-foundation.js";
async function load(file){const result=await build({entryPoints:[file],bundle:true,packages:"external",platform:"node",format:"cjs",write:false,alias:{"@":resolve(".")},loader:{".js":"jsx"},jsx:"automatic"});const module={exports:{}},require=createRequire(import.meta.url);new Function("require","module","exports",result.outputFiles[0].text)(id=>id==="next/navigation"?{...require(id),useRouter:()=>({push:()=>{}})}:require(id),module,module.exports);return module.exports.default;}
test("map levels open Objectives rather than embedding a coding workspace",async()=>{
 const Modal=await load("components/AcademyLevelMission.js");
 const html=renderToStaticMarkup(React.createElement(Modal,{level:{_id:"academy-1",number:1,name:"Restore the camp"},user:{_id:"p",role:"GAMER",teamId:"t"},close:()=>{}}));
 assert.match(html,/Opening your mission objectives/);
 assert.doesNotMatch(html,/Complete repair|Missing code at line|academy-repair-code/);
});
test("investigation workspace has a whole-file editor and sandboxed preview without missing-line inputs",async()=>{
 const Mission=await load("components/InvestigationRepairMission.js");
 const html=renderToStaticMarkup(React.createElement(Mission,{work:{_id:"w",version:0,state:"WORKING",canWork:true,puzzle:{mode:"INVESTIGATE",language:"html",title:"Camp screen",goal:"Restore the accessible screen",source:"<main><h1>Camp</h1></main>"}},busy:false,staff:false,run:async()=>{}}));
 assert.match(html,/Investigate the file/);assert.match(html,/camp.html/);assert.match(html,/Complete repair/);assert.match(html,/Content-Security-Policy/);assert.match(html,/sandbox=""/);
 assert.doesNotMatch(html,/Missing code at line|class="is-gap"|Fill the two highlighted/);
});
test("CC and MC reviews open as a page with a back button, without a modal",async()=>{
 const Mission=await load("components/AcademyLevelMission.js");
 for(const role of ["CENTRE_COMMAND","MISSION_COMMANDER"]){
   const html=renderToStaticMarkup(React.createElement(Mission,{level:{number:1,name:"Camp"},user:{_id:"staff",role},teamId:"team",initialPlayerId:"player",close:()=>{}}));
   assert.match(html,/Player work review/);
   assert.match(html,/Back to player monitor/);
   assert.doesNotMatch(html,/<dialog|role="dialog"|aria-modal|modal-overlay|FULL-STACK MISSION/);
 }
});

test("focused Code Lab marks its single output layout and keeps the requirements in the dedicated action",async()=>{
 const Mission=await load("components/FoundationMission.js");
 const work={_id:"layout-check",enrollmentId:"layout",seed:"layout",assignmentVersion:teamFoundationVersion,level:1,slot:0,taskIndex:0,version:0,state:"WORKING",canWork:true};
 work.puzzle=publicFoundation(work);
 const html=renderToStaticMarkup(React.createElement(Mission,{work,teamId:"layout",workspaceOnly:true,staff:true,busy:false,run:async()=>{}}));
 assert.match(html,/data-workspace-only="true"/);
 assert.match(html,/>Requirements</);
 assert.doesNotMatch(html,/aria-label="Required output"/);
 assert.match(html,/class="foundation-output-column"/);
});
