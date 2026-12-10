import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeLabLayout,labGeometry,resizeLabPair} from '../lib/lab-layout.js';
import {formatCode} from '../lib/code-format.js';
import {formattedFoundationStarter} from '../lib/foundation-starter-format.js';
import {foundationFiles,foundationReference,checkFoundation} from '../lib/academy-foundation-project.js';
import {teamFoundationVersion,guidedStarterMode} from '../lib/academy-foundation.js';
import {foundationAppRuntimeFiles,foundationPreviewPath} from '../lib/foundation-runtime-preview.js';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {build} from 'esbuild';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';

test('workspace geometry supports hiding, independent maximization, stacking and narrow screens without losing stored sizes',()=>{
 const initial=normalizeLabLayout(),all=labGeometry(initial);assert.equal(all.visible.length,4);assert.ok(all.placements.terminal);assert.equal(all.dividers.length,3);
 assert.equal(all.dividers.find(d=>d.axis==='y').before,'editor');
 assert.deepEqual(normalizeLabLayout(null).hidden,[]);assert.deepEqual(normalizeLabLayout({hidden:3}).hidden,[]);
 const resized=resizeLabPair(initial,'x','editor','output',.72);assert.ok(resized.widths.editor>resized.widths.output);
 const hidden={...resized,hidden:['files','terminal']};assert.deepEqual(labGeometry(hidden).visible,['editor','output']);assert.deepEqual(labGeometry(hidden,undefined,'editor').visible,['editor']);
 assert.deepEqual(labGeometry(resized).placements,all.placements);
 const stack=labGeometry({...initial,below:true});assert.notEqual(stack.placements.output.gridRow,stack.placements.editor.gridRow);
 const narrow=labGeometry(initial,undefined,null,true);assert.equal(new Set(Object.values(narrow.placements).map(p=>p.gridRow)).size,4);
 assert.deepEqual(labGeometry({...initial,hidden:['files','editor','output','terminal']}).visible,[]);
 const corrupt=normalizeLabLayout({fontSize:400,height:-10,widths:{files:NaN},hidden:['unknown']});assert.equal(corrupt.fontSize,22);assert.equal(corrupt.height,360);assert.ok(Number.isFinite(corrupt.widths.files));
});

test('formatting preserves operator semantics and ASI faults, and invalid syntax never produces a replacement',async()=>{
 const code='export function compare(a,b){return a!==b && a>=b && a<=b;}';const formatted=await formatCode('test.js',code);
 assert.match(formatted,/a !== b && a >= b && a <= b/);
 const asi=await formatCode('test.js','function missingResponse(){return\n42;}');assert.equal(new Function(asi+'; return missingResponse();')(),undefined,'Format must retain the missing return value fault');
 await assert.rejects(formatCode('test.jsx','export default function X(){return <div>;}'));
 assert.match(await formatCode('test.css','body{color:orange;background:navy}'),/\n  color: orange;/);
});

test('new Level 1–2 starters format only the repair file, keep the fault and never modify an existing draft',{timeout:120000},async()=>{
 for(const level of [1,2])for(let slot=0;slot<5;slot++)for(let taskIndex=0;taskIndex<5;taskIndex++){
  const work={level,slot,taskIndex,assignmentVersion:teamFoundationVersion,starterMode:guidedStarterMode,seed:'format-test'},before=foundationFiles(work),path=foundationReference(work).task.file;
  const after=await formattedFoundationStarter(work);
  for(const file of Object.keys(before))if(file!==path)assert.equal(after[file],before[file],file+' must remain unchanged');
  const original=checkFoundation(work,before),next=checkFoundation(work,after);
  assert.equal(next.passed,original.passed,`${level}/${slot}/${taskIndex}: formatting must not solve or break the task`);
  assert.deepEqual(next.checks.filter(c=>!c.passed).map(c=>c.label),original.checks.filter(c=>!c.passed).map(c=>c.label));
 }
 const saved={'mine.js':'my saved draft'};assert.equal(await formattedFoundationStarter({projectFiles:saved}),saved);
});

test('browser preview uses the actual HTML/CSS document, and React wrappers do not recolour or replace student source',()=>{
 const html={'public/assignment.json':JSON.stringify({kind:'html',file:'public/missions/frontend/camp.html'})};assert.equal(foundationPreviewPath(html),'/missions/frontend/camp.html');
 assert.equal(foundationPreviewPath({'public/assignment.json':JSON.stringify({kind:'html',file:'public/../secret.html'})}),'/');
 const files={'public/assignment.json':JSON.stringify({kind:'react'}),'public/learning-client.js':'original','public/index.html':'original','ui/main.jsx':"createRoot(document.querySelector('#react-camp')).render(<CampShell/>);\nconst Component = Lesson;",'public/react/task.jsx':'my actual component','public/styles.css':'body{background:orange}'};
 const mounted=foundationAppRuntimeFiles(files);assert.equal(mounted['public/react/task.jsx'],files['public/react/task.jsx']);assert.equal(mounted['public/styles.css'],files['public/styles.css']);assert.doesNotMatch(mounted['public/index.html'],/background|CampShell|styles\.css/);assert.doesNotMatch(mounted['ui/main.jsx'],/render\(<CampShell/);assert.ok(mounted['ui/main.jsx'].includes('Component = Lesson'));
});

test('required output renders values safely and keeps genuine HTTP bodies as JSON',async()=>{
 const bundle=await build({entryPoints:['components/RequiredResult.js'],bundle:true,packages:'external',platform:'node',format:'cjs',write:false,alias:{'@':resolve('.')},loader:{'.js':'jsx'},jsx:'automatic'});
 const require=createRequire(import.meta.url),module={exports:{}};new Function('require','module','exports',bundle.outputFiles[0].text)(require,module,module.exports);const Result=module.exports.default;
 const markup=renderToStaticMarkup(React.createElement(Result,{output:{expected:'<script>alert(1)</script>',input:'Crew'}}));assert.ok(markup.includes('&lt;script&gt;'));assert.ok(!markup.includes('<script>'));assert.ok(!markup.includes('&quot;&lt;script'));
 const http=renderToStaticMarkup(React.createElement(Result,{output:{status:400,input:{method:'GET',path:'/case'},expected:{error:'Owner required'}}}));assert.ok(http.includes('Expected status: 400'));assert.ok(http.includes('Expected response body'));assert.ok(http.includes('&quot;error&quot;'));
});
