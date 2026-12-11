import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { build } from 'esbuild';
const bundle=await build({entryPoints:['components/ProgrammeRewardsGuide.js'],bundle:true,packages:'external',platform:'node',format:'cjs',write:false,loader:{'.js':'jsx'},jsx:'automatic'});
const module={exports:{}};
new Function('require','module','exports',bundle.outputFiles[0].text)(createRequire(import.meta.url),module,module.exports);
const Guide=module.exports.default;
const config=(rewardVersion,durationMinutes=90)=>({rewardVersion,durationMinutes,baselinePolicy:'scheduled-day1-90m-four-v1',rubric:[{name:'PRIVATE_CRITERION'}],markingInstructions:'PRIVATE_MARKING_PROMPT',championPrompt:'PRIVATE_PRIZE'});
const data={user:{_id:'owner',role:'GAMER'},weekOneProgram:{progression:{mode:'SCHEDULED'}},dayOne:{config:config('day1-v1.2'),records:[{userId:'peer',config:config('day1-v1.2')},{userId:'owner',config:config('day1-v1.1',45)}]}};
const render=props=>renderToStaticMarkup(React.createElement(Guide,{data,...props}));
test('guide honours the player-pinned reward/timer version and never exposes private assessment fields',()=>{
 const html=render();
 assert.match(html,/day1-v1.1/);assert.match(html,/45 minutes/);
 assert.match(html,/\+4 trophies under this retained policy/);
 assert.doesNotMatch(html,/PRIVATE_CRITERION|PRIVATE_MARKING_PROMPT|PRIVATE_PRIZE|<details|<summary|<select|<form/);
 const current=render({data:{...data,dayOne:{...data.dayOne,records:[]}}});
 assert.match(current,/day1-v1.2/);assert.match(current,/No separate trophy bonus/);assert.match(current,/90 minutes/);
 assert.match(render({data:{...data,dayOne:null}}),/has not supplied a saved reward policy/);
});
test('completion accounts retain their own guide; sprint explanations introduce no mutation controls or invented payouts',()=>{
 assert.equal(render({data:{...data,weekOneProgram:{progression:{mode:'COMPLETION'}}}}),'');
 const html=render({sprintOnly:true});
 assert.match(html,/No automatic trophy or XP payment just for saving/);
 assert.match(html,/No fixed numeric payout/);
 assert.match(html,/usual weekly cap is three/);
 assert.doesNotMatch(html,/data-action=|<form|<select|<details/);
});
test('shift explanation follows enabled doubling and disabled policies; Quest quantities stay separate',()=>{
 const shift={name:'Saved shift',startTime:'09:30',endTime:'17:30',graceMinutes:10,energy:{enabled:true,base:1,cap:3,doubleConsecutive:true}};
 const html=render({sprintOnly:true,initialSection:'attendance',attendance:{schedule:shift}});
 assert.match(html,/09:30/);assert.match(html,/double the base charge/);assert.match(html,/capped at 3/);
 const disabled=render({sprintOnly:true,initialSection:'attendance',attendance:{schedule:{...shift,energy:{...shift.energy,enabled:false}}}});
 assert.match(disabled,/energy loss is disabled/);assert.doesNotMatch(disabled,/double the base charge/);
 const unknown=render({sprintOnly:true,initialSection:'attendance',attendance:null});assert.match(unknown,/Do not assume a universal/);
 const quest=render({sprintOnly:true,initialSection:'quest'});assert.match(quest,/maximum 200 points/);assert.match(quest,/maximum 60 points/);assert.match(quest,/adds no extra points/);
});
