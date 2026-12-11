import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {build} from 'esbuild';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {buildHandInChecks} from '../lib/build-hand-in.js';

test('first-timer help explains saved code, branches, commits, PR creation and the exact assigned repository link without a modal',async()=>{
 const output=await build({entryPoints:['components/GitContributionGuide.js'],bundle:true,packages:'external',platform:'node',format:'cjs',write:false,alias:{'@':resolve('.')},loader:{'.js':'jsx'},jsx:'automatic'});
 const module={exports:{}},require=createRequire(import.meta.url);let open=false;
 new Function('require','module','exports',output.outputFiles[0].text)(id=>id==='react'?{...React,useState:()=>[open,value=>{open=value;}]}:require(id),module,module.exports);
 const props={repository:{url:'https://github.com/sasiabinesh292-beep/college-alumni-portal'},work:{_id:'recover',level:3,taskNumber:3,brief:{fileAccess:{files:['src/pages/Recover.jsx']}}},player:{name:'Premothan'}};
 const render=()=>module.exports.default(props);
 let tree=render(),html=renderToStaticMarkup(tree);
 assert.ok(html.includes('/college-alumni-portal/pull/&lt;your-PR-number&gt;'));
 assert.match(html,/Saving in Code Lab does not upload/);assert.match(html,/First time\? Show me how/);assert.ok(!html.includes('role="dialog"'));assert.ok(!html.includes('<details'));assert.ok(!html.includes('<select'));
 const find=n=>Array.isArray(n)?n.map(find).find(Boolean):n?.props?(n.type==='button'?n:find(n.props.children)):undefined;
 find(tree).props.onClick();html=renderToStaticMarkup(render());
 for(const expected of ['accept CC/MC','repository is empty','Download project','premothan/level-3-task-3','Add your code and commit','src/pages/Recover.jsx','before it is merged','Already made a commit?','/college-alumni-portal/compare'])assert.ok(html.includes(expected),expected);
 assert.ok(!html.includes('href="https://github.com/sasiabinesh292-beep/college-alumni-portal/pull/12"'),'examples must not pretend a PR already exists');
 props.repository=null;assert.match(renderToStaticMarkup(render()),/Ask CC\/MC to assign/);
});

test('an empty contribution link points first-timers to the inline guide',()=>{
 const check=buildHandInChecks({repository:{url:'https://github.com/college/portal'},level:3}).find(c=>c.id==='git');
 assert.equal(check.passed,false);assert.match(check.message,/First time\? Show me how/);
});
