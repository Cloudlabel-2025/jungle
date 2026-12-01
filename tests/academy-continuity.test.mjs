import test from "node:test";
import assert from "node:assert/strict";
import { preferredAcademyWork } from "../lib/academy-navigation.js";
import { build } from "esbuild";
import { resolve } from "node:path";
import { createRequire } from "node:module";
import React from "react";

test("continue opens a player's unfinished task, skips completed work, and never chooses another active teammate",()=>{
  const works=[{_id:"done",level:1,slot:0,userId:"me",state:"ACCEPTED",canWork:true},{_id:"other",level:1,slot:1,userId:"other",state:"WORKING",canWork:false},{_id:"mine",level:1,slot:2,userId:"me",state:"WORKING",canWork:true},{_id:"later",level:2,slot:0,userId:"me",state:"WORKING",canWork:true}];
  const before=structuredClone(works);
  assert.equal(preferredAcademyWork(works,1,"me")._id,"mine");
  assert.equal(preferredAcademyWork(works.filter(w=>w._id!=="mine"),1,"me")._id,"done");
  assert.equal(preferredAcademyWork(works,1,"no-task"),works[2]);
  assert.equal(preferredAcademyWork(works.map(w=>({...w,canWork:false})),1,"no-task"),null);
  assert.equal(preferredAcademyWork(works,2,"me")._id,"later");
  assert.deepEqual(works,before);
});

test("writing the explanation after passing checks permits completion; changing code requires new checks",async()=>{
  const output=await build({entryPoints:["components/PhaseTwoAcademy.js"],bundle:true,packages:"external",platform:"node",format:"cjs",write:false,alias:{"@":resolve(".")},loader:{".js":"jsx"},jsx:"automatic"});
  const slots=[],refs=[];let cursor=0,refCursor=0;
  const react={...React,useEffect:()=>{},useRef(initial){const index=refCursor++;return refs[index]||=( {current:initial} );},useState(initial){const index=cursor++;if(!(index in slots))slots[index]=typeof initial==="function"?initial():initial;return[slots[index],value=>{slots[index]=typeof value==="function"?value(slots[index]):value;}];}};
  const module={exports:{}},require=createRequire(import.meta.url);
  new Function("require","module","exports",output.outputFiles[0].text)(id=>id==="react"?react:require(id),module,module.exports);
  const work={_id:"task",version:0,state:"WORKING",canWork:true,answers:{0:"<label>Name</label>",2:"<button>Save</button>"},evidence:{explanation:""},result:{passed:true,checks:[{passed:true,label:"HTML structure"}]},puzzle:{title:"Repair the camp",goal:"Restore the missing HTML",language:"html",gaps:[0,2],lines:[null,"<input>",null]}};
  const render=()=>{cursor=0;refCursor=0;const element=module.exports.RepairMission({work,run:async()=>({}),busy:false,staff:false});return element.type(element.props);};
  function find(node,predicate){if(!node)return null;if(Array.isArray(node)){for(const child of node){const found=find(child,predicate);if(found)return found;}return null;}if(typeof node!=="object")return null;if(predicate(node))return node;return find(node.props?.children,predicate);}
  const complete=tree=>find(tree,node=>node.type==="button"&&JSON.stringify(node.props.children).includes("Complete repair"));
  let tree=render();
  assert.equal(complete(tree).props.disabled,true);
  find(tree,node=>node.type==="textarea").props.onChange({target:{value:"This label identifies the input and makes the field accessible to the player."}});
  tree=render();assert.equal(complete(tree).props.disabled,false);
  assert.ok(find(tree,node=>node.props?.className==="academy-repair-steps"));
  find(tree,node=>node.type==="input").props.onChange({target:{value:"<label>Changed field</label>"}});
  tree=render();assert.equal(complete(tree).props.disabled,true);
});
