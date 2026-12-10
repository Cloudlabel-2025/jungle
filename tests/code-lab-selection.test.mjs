import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {build} from 'esbuild';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';

test('Code Lab follows level/task query changes and never supplies its own level picker',async()=>{
 const result=await build({entryPoints:['components/CodeLab.js'],bundle:true,packages:'external',platform:'node',format:'cjs',write:false,alias:{'@':resolve('.')},loader:{'.js':'jsx'},jsx:'automatic'});
 let query=new URLSearchParams('level=2&workId=task-two');
 const require=createRequire(import.meta.url),module={exports:{}};
 new Function('require','module','exports',result.outputFiles[0].text)(id=>{
  if(id==='next/navigation')return {useSearchParams:()=>query};
  if(id==='next/dynamic')return ()=>props=>React.createElement('div',{'data-selected-level':props.initialLevel,'data-selected-task':props.initialWorkId});
  return require(id);
 },module,module.exports);
 const Lab=module.exports.default,props={data:{user:{_id:'player',role:'GAMER',teamId:'crew'}}};
 const render=()=>renderToStaticMarkup(React.createElement(Lab,props));
 assert.match(render(),/data-selected-level="2" data-selected-task="task-two"/);
 query=new URLSearchParams('level=3&workId=module-three');
 assert.match(render(),/data-selected-level="3" data-selected-task="module-three"/);
 for(const value of ['','level=0','level=11','level=wrong']){
  query=new URLSearchParams(value);
  const html=render();
  assert.match(html,/View objectives/);
  assert.doesNotMatch(html,/data-selected-level|<select|Full-stack levels/);
 }
});
