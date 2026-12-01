import { learningCatalog } from "./academy-learning-catalog.js";
import { assignmentRole, guidedStarterMode } from "./academy-foundation.js";
import { createHash } from "node:crypto";

export function learningTask(work) {
  const role = assignmentRole(work);
  const positions = [];
  for (let slot = 0; slot < 5; slot++)
    for (let taskIndex = 0; taskIndex < 5; taskIndex++)
      if (assignmentRole({ ...work, taskIndex, slot }) === role)
        positions.push([slot, taskIndex]);
  const index = positions.findIndex(
    ([slot, taskIndex]) => slot === work.slot && taskIndex === work.taskIndex,
  );
  const task = learningCatalog.filter(
    (row) => row.level === work.level && row.role === role,
  )[index];
  if (!task) throw Error("Invalid learning assignment.");
  return task;
}

export function learningReference(work, base) {
  const task = learningTask(work),
    catalog = learningCatalog.filter((row) => row.level === work.level),
    files = { ...base.files };
  for (const row of catalog) files[row.file] = row.source;
  files["server/fixtures/config.json"] = JSON.stringify({ limit: 25 });
  files["server/utilities.js"] =
    `export const normalize = value => String(value).trim();\n`;
  const manifest = catalog.map(
    ({
      id,
      role,
      title,
      goal,
      file,
      kind,
      args,
      expected,
      request,
      status,
    }) => ({
      id,
      role,
      title,
      goal,
      file,
      kind,
      args,
      expected,
      request,
      status,
    }),
  );
  const publicTask = manifest.find((row) => row.id === task.id);
  files["public/assignment.json"] = JSON.stringify(publicTask, null, 2);
  const routes = catalog.filter((row) => row.kind === "express");
  files["server/learning-router.js"] =
    `import express from 'express';\n${routes.map((row, i) => `import route${i} from '../${row.file}';`).join("\n")}\nexport const learning=express.Router();\n${routes.map((row, i) => `learning.use('/${row.id}',route${i}());`).join("\n")}\nconst manifest=${JSON.stringify(manifest.filter((row) => row.kind === "function"))};\nlearning.post('/run',async(req,res)=>{\n  const entry=manifest.find(row=>row.id===req.body?.id);\n  if(!entry)return res.status(404).json({error:'Unknown scenario'});\n  try{const {default:solve}=await import('../'+entry.file);res.json({output:await solve(req.body.input)});}catch(error){res.status(422).json({error:error.message});}\n});\n`;
  files["server/app.js"] =
    `import {learning} from './learning-router.js';\n` + files["server/app.js"];
  files["server/app.js"] = files["server/app.js"].replace(
    /(app\.use\(express\.json[^\n]*\n)/,
    "$1  app.use('/api/mission',learning);\n  app.get('/api/learning',(req,res)=>res.json({message:'Express connected'}));\n",
  );
  files["public/index.html"] = files["public/index.html"].replace(
    "</body>",
    `<section class="container py-4"><h2 id="learning-title">Your investigation</h2><p id="learning-goal"></p><div id="learning-output" aria-live="polite"></div></section><script type="module" src="/learning-client.js"></script></body>`,
  );
  files["public/learning-client.js"] =
    `const task=await fetch('/assignment.json').then(r=>r.json());\ndocument.querySelector('#learning-title').textContent=task.title;\ndocument.querySelector('#learning-goal').textContent=task.goal;\nconst host=document.querySelector('#learning-output');\nif(task.kind==='react'){await import('/react-app.js');}\nelse if(task.kind==='html'||task.kind==='css'){const frame=document.createElement('iframe');frame.title='Assigned screen';frame.style='width:100%;height:300px;border:0';frame.src=task.kind==='html'?'/'+task.file.replace(/^public\\//,''):'/css-preview.html';host.append(frame);}\nelse{const button=document.createElement('button');button.textContent='Try the scenario';button.type='button';host.append(button);const output=document.createElement('pre');host.append(output);button.addEventListener('click',async()=>{button.disabled=true;try{let value;if(task.role==='FRONTEND'){const {default:solve}=await import('/'+task.file.replace(/^public\\//,''));if(task.id==='browser-events'){const form=document.createElement('form'),input=document.createElement('input'),message=document.createElement('output');input.value='Crew';form.append(input,message);host.append(form);solve({form,input,output:message});form.dispatchEvent(new Event('submit',{cancelable:true}));value=message.textContent;}else value=await solve(task.args?.[0]);}else{const request=task.request;const response=await fetch(request?'/api/mission/'+task.id+request.path:'/api/mission/run',{method:request?.method||'POST',headers:{'Content-Type':'application/json'},...(request?.body||!request?{body:JSON.stringify(request?.body||{id:task.id,input:task.args?.[0]})}:{})});value=await response.json();}output.textContent=JSON.stringify(value,null,2);}catch(error){output.textContent=error.message;}finally{button.disabled=false;}});}\n`;
  files["public/css-preview.html"] =
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Camp layout</title><link rel="stylesheet" href="/missions/frontend/camp-layout.css"></head><body><main class="camp"><article>Tent</article><article>Water</article><article>Food</article></main><button>Tab here to inspect focus</button></body></html>`;
  files["public/bootstrap.css"] =
    `/* Served from the installed Bootstrap package by build-ui.js. */`;
  const pkg = JSON.parse(files["package.json"]);
  if (work.level === 2) {
    pkg.scripts["practice:mongo"] = "node scripts/practice-mongo.js";
    files["scripts/practice-mongo.js"] =
      `import {spawn} from 'node:child_process';\nconst uri=process.env.PRACTICE_MONGO_URI;\nif(!uri||!/^mongodb(?:\\+srv)?:\\/\\//.test(uri)||!new URL(uri).pathname.startsWith('/vow_practice_'))throw Error('Set PRACTICE_MONGO_URI to your own disposable vow_practice_ database.');\nconst child=spawn(process.execPath,['--test','test/mongo.test.js'],{stdio:'inherit',env:process.env});\nchild.on('exit',code=>process.exitCode=code||0);\n`;
    Object.assign(pkg.dependencies, {
      react: "19.3.1",
      "react-dom": "19.3.1",
      "esbuild-wasm": "0.28.2",
      jsdom: "26.1.0",
    });
    const components = catalog.filter((row) => row.kind === "react");
    files["public/index.html"] = files["public/index.html"].replace(
      '<section class="container py-4"><h2 id="learning-title">',
      '<div id="react-camp"></div><section class="container py-4"><h2 id="learning-title">',
    );
    files["public/learning-client.js"] =
      "await import('/react-app.js');\n" + files["public/learning-client.js"];
    files["ui/main.jsx"] =
      `import React,{useState} from 'react';\nimport {createRoot} from 'react-dom/client';\n${components.map((row, i) => `import C${i} from '../${row.file}';`).join("\n")}\nconst components={${components.map((row, i) => `${JSON.stringify(row.id)}:C${i}`).join(",")}};\nfunction CampShell(){const [query,setQuery]=useState('');const [rows]=useState(['Tent','Water','Food']);return <section className="container py-4"><h2>React camp desk</h2><label htmlFor="react-search">Find supplies</label><input id="react-search" className="form-control" value={query} onChange={event=>setQuery(event.target.value)}/><ul>{rows.filter(row=>row.toLowerCase().includes(query.toLowerCase())).map(row=><li key={row}>{row}</li>)}</ul></section>;}\ncreateRoot(document.querySelector('#react-camp')).render(<CampShell/>);\nconst task=await fetch('/assignment.json').then(r=>r.json());\nconst Component=components[task.id];\nif(Component)createRoot(document.querySelector('#learning-output')).render(<Component/>);\n`;
    files["server/build-ui.js"] =
      `import {build} from 'esbuild-wasm';\nawait build({entryPoints:['ui/main.jsx'],bundle:true,format:'esm',outfile:'public/react-app.js',jsx:'automatic',logLevel:'silent'});\n`;
    files["server/index.js"] =
      `await import('./build-ui.js');\n` + files["server/index.js"];
    files["test/react.test.js"] = reactTests(components);
  }
  files["package.json"] = JSON.stringify(pkg, null, 2);
  // Bootstrap assets are supplied; learners repair the actual HTML and CSS.
  files["server/app.js"] = files["server/app.js"].replace(
    "export function createApp(repository) {",
    "export function createApp(repository) {\n  // Package assets are local to this private runner.",
  );
  files["test/learning.test.js"] = nativeTests(catalog);
  files["README.md"] +=
    `\n## Level ${work.level} learning\n${work.level === 1 ? "HTML, CSS, Bootstrap, browser JavaScript and Express. Startup is supplied; you do not need to configure Node.js." : "Convert the familiar screens to React: components, state, forms and effects. Explore Node.js modules, async work, files and environment configuration."}\nPrivate copies share code. Restore affects this device only. npm test runs the regression suite.\n`;
  if (work.level === 2)
    files["README.md"] +=
      "\nDatabase connection exercise: set PRACTICE_MONGO_URI to a disposable vow_practice_ database, then run npm run practice:mongo. It verifies connection, create, read, update, owner isolation and cleanup. Memory and schema checks alone are not a connection result.\n";
  return {
    ...base,
    files,
    task: {
      ...task,
      args: task.args || [
        task.kind === "react"
          ? { action: "Use the component controls" }
          : { action: "Open the assigned screen" },
      ],
      expected: task.expected ?? task.goal,
    },
  };
}

function nativeTests(catalog) {
  const cases = catalog
    .filter((row) => row.kind !== "react")
    .map(
      (row) =>
        `test(${JSON.stringify(row.id + ": " + row.title)},async()=>{${row.kind === "express" ? `const response=await fetch(root+'/api/mission/${row.id}'+${JSON.stringify(row.request.path)},{method:${JSON.stringify(row.request.method)},headers:{'Content-Type':'application/json'},${row.request.body ? `body:JSON.stringify(${JSON.stringify(row.request.body)})` : ""}});assert.equal(response.status,${row.status});assert.deepEqual(await response.json(),${JSON.stringify(row.expected)});` : row.kind === "html" || row.kind === "css" ? `const source=await readFile(${JSON.stringify(row.file)},'utf8');${row.verify}` : `const {default:solve}=await import('../${row.file}');${row.verify || `assert.deepEqual(await solve(structuredClone(${JSON.stringify(row.args?.[0])})),${JSON.stringify(row.expected)});`}`}});`,
    )
    .join("\n");
  return `import test,{before,after} from 'node:test';\nimport assert from 'node:assert/strict';\nimport {readFile} from 'node:fs/promises';\nimport {createApp} from '../server/app.js';\nimport {createRepository} from '../server/repository.js';\nlet server,root;\nbefore(async()=>{server=createApp(createRepository([])).listen(0,'127.0.0.1');await new Promise(done=>server.once('listening',done));root='http://127.0.0.1:'+server.address().port;});\nafter(async()=>{if(server)await new Promise(done=>server.close(done));});\n${cases}\n`;
}
function reactTests(components) {
  return `import test,{before} from 'node:test';\nimport assert from 'node:assert/strict';\nimport {build} from 'esbuild-wasm';\nimport {JSDOM} from 'jsdom';\nimport React,{act} from 'react';\nlet createRoot,components;\nbefore(async()=>{\n  const dom=new JSDOM('<!doctype html><html><body></body></html>',{url:'http://practice.local'});\n  for(const key of ['window','document','navigator','HTMLElement','Event','MouseEvent'])Object.defineProperty(globalThis,key,{value:dom.window[key],configurable:true,writable:true});\n  globalThis.IS_REACT_ACT_ENVIRONMENT=true;\n  ({createRoot}=await import('react-dom/client'));\n  globalThis.fetch=async()=>({ok:true,json:async()=>({message:'Express connected'})});\n  await build({stdin:{contents:${JSON.stringify(components.map((row, i) => `export {default as C${i}} from './${row.file}';`).join("\n"))},resolveDir:process.cwd(),loader:'js'},bundle:true,packages:'external',platform:'node',format:'esm',outfile:'.runtime-tests/components.mjs',jsx:'automatic'});\n  components=await import('../.runtime-tests/components.mjs');\n});\n${components.map((row, i) => `test(${JSON.stringify(row.id + ": " + row.title)},async()=>{const host=document.createElement('div');document.body.append(host);const root=createRoot(host);const click=async selector=>act(async()=>host.querySelector(selector).dispatchEvent(new MouseEvent('click',{bubbles:true})));const type=async(selector,value)=>act(async()=>{const input=host.querySelector(selector);Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set.call(input,value);input.dispatchEvent(new Event('input',{bubbles:true}));});try{await act(async()=>root.render(React.createElement(components.C${i})));${row.verify}}finally{await act(async()=>root.unmount());host.remove();}});`).join("\n")}\n`;
}

export function learningFaults(work, reference) {
  const lines = reference.files[reference.task.file].split("\n");
  const entries = reference.task.repairs.map((source) => ({
    path: reference.task.file,
    index: lines.indexOf(source),
  }));
  if (entries.some((row) => row.index < 0))
    throw Error("Authored repair source missing.");
  // Old attempts keep two/three omissions. Explicitly pinned guided starters
  // have one/two; no original offsets or repair markers are published.
  const digest = createHash("sha256")
    .update(work.seed || work.assignmentId || reference.task.id)
    .digest();
  return entries
    .sort(
      (a, b) =>
        digest[a.index % 32] - digest[b.index % 32] || a.index - b.index,
    )
    .slice(
      0,
      work.starterMode === guidedStarterMode
        ? work.level === 1
          ? 1
          : 2
        : work.level === 1
          ? 2
          : 3,
    );
}
