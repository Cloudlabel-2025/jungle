// Server-only teaching sources. v3 remains pinned; this is the v4 progression.
import { individualCatalog } from "./academy-individual-catalog.js";
const entry = (
  level,
  role,
  id,
  title,
  goal,
  file,
  source,
  repairs,
  extra = {},
) => ({ level, role, id, title, goal, file, source, repairs, ...extra });
const js = (level, role, id) => {
  const original = individualCatalog.find((row) => row.id === id);
  if (!original) throw Error("Unknown authored objective " + id);
  const source = `export default function solve(input) {\n${original.body
    .split("\n")
    .map((line) => "  " + line)
    .join("\n\n")}\n}\n`;
  return entry(
    level,
    role,
    id,
    original.title,
    original.goal,
    `${role === "FRONTEND" ? "public" : "server"}/${original.file}`,
    source,
    original.body.split("\n").map((line) => "  " + line),
    { kind: "function", args: original.args, expected: original.expected },
  );
};
const react = (role, id, title, goal, body, repairs, verify) =>
  entry(
    2,
    role,
    id,
    title,
    goal,
    `public/react/${id}.jsx`,
    `import React, {useState,useEffect,useContext,useReducer,createContext} from 'react';\n${body}`,
    repairs,
    { kind: "react", verify },
  );
const route = (
  id,
  title,
  goal,
  body,
  repairs,
  request,
  expected,
  status = 200,
) =>
  entry(
    1,
    "BACKEND",
    id,
    title,
    goal,
    `server/missions/backend/${id}.js`,
    `import {Router} from 'express';\nexport default function createRouter() {\n  const router = Router();\n${body}\n  return router;\n}\n`,
    repairs,
    { kind: "express", request, expected, status },
  );
export const learningCatalog = [
  entry(
    1,
    "FRONTEND",
    "semantic-camp",
    "Build the camp screen",
    "Use semantic HTML, a labelled required input and a live result.",
    "public/missions/frontend/semantic-camp.html",
    `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Camp desk</title></head>
<body>
<main>
  <h1>Camp desk</h1>

  <label for="crew-name">Crew name</label>

  <input id="crew-name" name="crewName" required>

  <output aria-live="polite">Ready</output>
</main>
</body></html>
`,
    [
      '  <label for="crew-name">Crew name</label>',
      '  <input id="crew-name" name="crewName" required>',
      '  <output aria-live="polite">Ready</output>',
    ],
    {
      kind: "html",
      verify: `assert.ok(source.includes('for="crew-name"'));assert.ok(source.includes('id="crew-name" name="crewName" required'));assert.ok(source.includes('aria-live="polite"'));`,
    },
  ),
  entry(
    1,
    "FRONTEND",
    "camp-layout",
    "Repair the camp layout",
    "Use responsive CSS with readable spacing and keyboard focus.",
    "public/missions/frontend/camp-layout.css",
    `/* Styles used by the exercise screen */
.camp { display: grid; }
.camp {
  gap: 1rem;

  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
}
button:focus-visible {
  outline: 3px solid #b4d989;
}
`,
    [
      "  gap: 1rem;",
      "  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));",
      "  outline: 3px solid #b4d989;",
    ],
    {
      kind: "css",
      verify: `assert.match(source,/gap:\\s*1rem/);assert.ok(source.includes('repeat(auto-fit, minmax(220px, 1fr))'));assert.ok(source.includes('outline: 3px solid'));`,
    },
  ),
  entry(
    1,
    "FRONTEND",
    "bootstrap-cards",
    "Arrange Bootstrap supply cards",
    "Use Bootstrap rows, columns and consistent card structure.",
    "public/missions/frontend/bootstrap-cards.html",
    `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Supply cards</title><link rel="stylesheet" href="/bootstrap.css"></head><body>
<main class="container py-4">
  <div class="row g-3">

    <article class="col-12 col-md-6"><div class="card"><div class="card-body">Tent</div></div></article>

    <article class="col-12 col-md-6"><div class="card"><div class="card-body">Water</div></div></article>
  </div>
</main></body></html>
`,
    [
      '  <div class="row g-3">',
      '    <article class="col-12 col-md-6"><div class="card"><div class="card-body">Tent</div></div></article>',
      '    <article class="col-12 col-md-6"><div class="card"><div class="card-body">Water</div></div></article>',
    ],
    {
      kind: "html",
      verify: `assert.ok(source.includes('row g-3'));assert.equal((source.match(/col-12 col-md-6/g)||[]).length,2);assert.equal((source.match(/card-body/g)||[]).length,2);`,
    },
  ),
  entry(
    1,
    "FRONTEND",
    "browser-events",
    "Wire the arrival button",
    "Update the screen from an event without allowing form navigation.",
    "public/missions/frontend/browser-events.js",
    `export default function connect({form,input,output}) {
  function submit(event) {
    event.preventDefault();

    const name = input.value.trim();

    output.textContent = name ? 'Welcome, '+name : 'Enter your name';
  }
  form.addEventListener('submit', submit);
  return submit;
}
`,
    [
      "    event.preventDefault();",
      "    const name = input.value.trim();",
      "    output.textContent = name ? 'Welcome, '+name : 'Enter your name';",
    ],
    {
      kind: "function",
      verify: `const form={addEventListener(){}},input={value:'  Crew  '},output={};let stopped=false;solve({form,input,output})({preventDefault(){stopped=true;}});assert.equal(stopped,true);assert.equal(output.textContent,'Welcome, Crew');`,
    },
  ),
  js(1, "FRONTEND", "safe-text"),
  route(
    "express-params",
    "Read a route parameter",
    "Read a named Express parameter and return JSON.",
    `  router.get('/case/:name', (req,res) => {
    const name = req.params.name.trim();

    const body = {welcome:name};

    res.json(body);
  });`,
    [
      "    const name = req.params.name.trim();",
      "    const body = {welcome:name};",
      "    res.json(body);",
    ],
    { method: "GET", path: "/case/Crew" },
    { welcome: "Crew" },
  ),
  route(
    "express-json",
    "Create through Express",
    "Read JSON and return an HTTP creation response.",
    `  router.post('/case', (req,res) => {
    const title = String(req.body.title || '').trim();

    const body = {title};

    res.status(201).json(body);
  });`,
    [
      "    const title = String(req.body.title || '').trim();",
      "    const body = {title};",
      "    res.status(201).json(body);",
    ],
    { method: "POST", path: "/case", body: { title: " Tent " } },
    { title: "Tent" },
    201,
  ),
  route(
    "express-middleware",
    "Guard a route with middleware",
    "Use next() only after an owner header passes validation.",
    `  router.use((req,res,next) => {
    const owner = req.get('x-owner-id');

    if(!owner) return res.status(400).json({error:'Owner required'});

    next();
  });
  router.get('/case', (req,res) => res.json({ok:true}));`,
    [
      "    const owner = req.get('x-owner-id');",
      "    if(!owner) return res.status(400).json({error:'Owner required'});",
      "    next();",
    ],
    { method: "GET", path: "/case" },
    { error: "Owner required" },
    400,
  ),
  route(
    "express-query",
    "Filter through an Express query",
    "Read the query string and produce the matching records.",
    `  router.get('/case', (req,res) => {
    const query = String(req.query.q || '').toLowerCase();

    const records = ['Tent','Water'].filter(value => value.toLowerCase().includes(query));

    res.json({records});
  });`,
    [
      "    const query = String(req.query.q || '').toLowerCase();",
      "    const records = ['Tent','Water'].filter(value => value.toLowerCase().includes(query));",
      "    res.json({records});",
    ],
    { method: "GET", path: "/case?q=water" },
    { records: ["Water"] },
  ),
  route(
    "express-errors",
    "Handle Express errors",
    "Pass an error to the four-argument error middleware.",
    `  router.get('/case', (req,res,next) => {
    const error = new Error('Practice failure');

    next(error);
  });
  router.use((error,req,res,next) => {
    res.status(500).json({error:'Try again'});
  });`,
    [
      "    const error = new Error('Practice failure');",
      "    next(error);",
      "    res.status(500).json({error:'Try again'});",
    ],
    { method: "GET", path: "/case" },
    { error: "Try again" },
    500,
  ),
  ...[
    "created-response",
    "media-type",
    "owner-header",
    "method-contract",
    "error-envelope",
  ].map((id) => js(1, "API", id)),
  ...["owner-filter", "insert-snapshot", "schema-defaults", "projection"].map(
    (id) => js(1, "DATABASE", id),
  ),
  entry(
    1,
    "DATABASE",
    "schema-types",
    "Validate a document",
    "Define required fields and numeric constraints in Mongoose.",
    "server/missions/database/schema-types.js",
    `import mongoose from 'mongoose';
export default function solve(input) {
  const schema = new mongoose.Schema({title:{type:String,required:true},quantity:{type:Number,min:1}});

  const Model = mongoose.models.PracticeTypes || mongoose.model('PracticeTypes',schema);

  return {valid:!new Model(input).validateSync()};
}
`,
    [
      "  const schema = new mongoose.Schema({title:{type:String,required:true},quantity:{type:Number,min:1}});",
      "  const Model = mongoose.models.PracticeTypes || mongoose.model('PracticeTypes',schema);",
      "  return {valid:!new Model(input).validateSync()};",
    ],
    {
      kind: "function",
      args: [{ title: "Tent", quantity: 0 }],
      expected: { valid: false },
    },
  ),
  ...[
    "request-encoding",
    "response-contract",
    "retry-policy",
    "search-order",
    "owner-propagation",
  ].map((id) => js(1, "INTEGRATION", id)),
  react(
    "FRONTEND",
    "react-props",
    "Render a camp component",
    "Use JSX and props to display the supplied record.",
    `export default function CampCard({title='Tent',quantity=2}) {
  const heading = title;

  const detail = quantity+' available';

  return <article><h2>{heading}</h2><p>{detail}</p></article>;
}
`,
    [
      "  const heading = title;",
      "  const detail = quantity+' available';",
      "  return <article><h2>{heading}</h2><p>{detail}</p></article>;",
    ],
    `assert.equal(host.querySelector('h2').textContent,'Tent');assert.equal(host.querySelector('p').textContent,'2 available');`,
  ),
  react(
    "FRONTEND",
    "react-state",
    "Update the supply counter",
    "Use a functional state update for repeated clicks.",
    `export default function Counter() {
  const [count,setCount] = useState(0);

  const add = () => setCount(value => value+1);

  return <button onClick={add}>Supplies: {count}</button>;
}
`,
    [
      "  const [count,setCount] = useState(0);",
      "  const add = () => setCount(value => value+1);",
      "  return <button onClick={add}>Supplies: {count}</button>;",
    ],
    `await click('button');await click('button');assert.equal(host.textContent,'Supplies: 2');`,
  ),
  react(
    "FRONTEND",
    "react-form",
    "Control the crew-name field",
    "Keep an input and its displayed value synchronized through state.",
    `export default function CrewForm() {
  const [name,setName] = useState('Crew');

  const change = event => setName(event.target.value);

  return <label>Crew<input value={name} onChange={change}/><output>{name}</output></label>;
}
`,
    [
      "  const [name,setName] = useState('Crew');",
      "  const change = event => setName(event.target.value);",
      "  return <label>Crew<input value={name} onChange={change}/><output>{name}</output></label>;",
    ],
    `await type('input','Rescue');assert.equal(host.querySelector('output').textContent,'Rescue');`,
  ),
  react(
    "FRONTEND",
    "react-list",
    "Render a stable crew list",
    "Render data with keys derived from each record ID.",
    `export default function CrewList() {
  const crew = [{id:'a',name:'Asha'},{id:'b',name:'Dev'}];

  const rows = crew.map(person => <li key={person.id}>{person.name}</li>);

  return <ul>{rows}</ul>;
}
`,
    [
      "  const crew = [{id:'a',name:'Asha'},{id:'b',name:'Dev'}];",
      "  const rows = crew.map(person => <li key={person.id}>{person.name}</li>);",
      "  return <ul>{rows}</ul>;",
    ],
    `assert.deepEqual([...host.querySelectorAll('li')].map(row=>row.textContent),['Asha','Dev']);`,
  ),
  react(
    "FRONTEND",
    "react-conditional",
    "Explain an empty React screen",
    "Render an empty state from the component state.",
    `export default function EmptyCamp() {
  const [rows] = useState([]);

  const empty = rows.length===0;

  return <section>{empty ? <p role="status">No supplies yet</p> : <ul>{rows.map(row=><li key={row.id}>{row.title}</li>)}</ul>}</section>;
}
`,
    [
      "  const [rows] = useState([]);",
      "  const empty = rows.length===0;",
      '  return <section>{empty ? <p role="status">No supplies yet</p> : <ul>{rows.map(row=><li key={row.id}>{row.title}</li>)}</ul>}</section>;',
    ],
    `assert.equal(host.querySelector('[role=status]').textContent,'No supplies yet');`,
  ),
  entry(
    2,
    "BACKEND",
    "node-file",
    "Read a configuration file",
    "Use fs/promises and parse a local JSON file.",
    "server/missions/backend/node-file.js",
    `import {readFile} from 'node:fs/promises';
export default async function solve() {
  const content = await readFile(new URL('../../fixtures/config.json',import.meta.url),'utf8');

  const config = JSON.parse(content);

  return {limit:config.limit};
}
`,
    [
      "  const content = await readFile(new URL('../../fixtures/config.json',import.meta.url),'utf8');",
      "  const config = JSON.parse(content);",
      "  return {limit:config.limit};",
    ],
    { kind: "function", args: [{}], expected: { limit: 25 } },
  ),
  entry(
    2,
    "BACKEND",
    "node-environment",
    "Read Node environment settings",
    "Read a practice environment variable and validate the server port.",
    "server/missions/backend/node-environment.js",
    `export default function solve(input) {
  const value = Number(input || process.env.VOW_PRACTICE_PORT || 3000);

  const valid = Number.isInteger(value) && value >= 1024 && value <= 65535;

  return valid ? value : 3000;
}
`,
    [
      "  const value = Number(input || process.env.VOW_PRACTICE_PORT || 3000);",
      "  const valid = Number.isInteger(value) && value >= 1024 && value <= 65535;",
      "  return valid ? value : 3000;",
    ],
    { kind: "function", args: ["99999"], expected: 3000 },
  ),
  entry(
    2,
    "BACKEND",
    "node-modules",
    "Compose Node modules",
    "Import and call a named export from another module.",
    "server/missions/backend/node-modules.js",
    `import {normalize} from '../../utilities.js';
export default function solve(input) {
  const title = normalize(input);

  const result = {title};

  return result;
}
`,
    [
      "  const title = normalize(input);",
      "  const result = {title};",
      "  return result;",
    ],
    { kind: "function", args: [" Tent "], expected: { title: "Tent" } },
  ),
  entry(
    2,
    "BACKEND",
    "node-async",
    "Coordinate asynchronous work",
    "Await all jobs while retaining their input order.",
    "server/missions/backend/node-async.js",
    `export default async function solve(input) {
  const jobs = input.map(value => Promise.resolve(value*2));

  const results = await Promise.all(jobs);

  return results;
}
`,
    [
      "  const jobs = input.map(value => Promise.resolve(value*2));",
      "  const results = await Promise.all(jobs);",
      "  return results;",
    ],
    { kind: "function", args: [[3, 1, 2]], expected: [6, 2, 4] },
  ),
  entry(
    2,
    "BACKEND",
    "node-events",
    "Listen for a lifecycle event",
    "Use a once listener so completion is handled only once.",
    "server/missions/backend/node-events.js",
    `import {EventEmitter} from 'node:events';
export default function solve() {
  const events = new EventEmitter();let count=0;

  events.once('ready',()=>count++);

  events.emit('ready');events.emit('ready');return {count};
}
`,
    [
      "  const events = new EventEmitter();let count=0;",
      "  events.once('ready',()=>count++);",
      "  events.emit('ready');events.emit('ready');return {count};",
    ],
    { kind: "function", args: [{}], expected: { count: 1 } },
  ),
  ...[
    "query-pagination",
    "not-found",
    "no-content",
    "cache-control",
    "retry-after",
  ].map((id) => js(2, "API", id)),
  ...[
    "compound-unique",
    "timestamp-history",
    "connection-uri",
    "storage-update",
    "aggregate-stock",
  ].map((id) => js(2, "DATABASE", id)),
  react(
    "INTEGRATION",
    "react-effect",
    "Load data with an effect",
    "Load data after mounting and ignore work after unmount.",
    `export default function Supplies() {
  const [text,setText] = useState('Loading');
  useEffect(()=>{
    let live = true;

    Promise.resolve('Tent loaded').then(value=>{if(live)setText(value);});

    return ()=>{live=false;};
  },[]);
  return <output>{text}</output>;
}
`,
    [
      "    let live = true;",
      "    Promise.resolve('Tent loaded').then(value=>{if(live)setText(value);});",
      "    return ()=>{live=false;};",
    ],
    `assert.equal(host.querySelector('output').textContent,'Tent loaded');`,
  ),
  react(
    "INTEGRATION",
    "react-api",
    "Connect React to Express",
    "Fetch a JSON response and show loading, success and failure.",
    `export default function ApiPanel() {
  const [text,setText] = useState('Loading');
  useEffect(()=>{
    const controller = new AbortController();

    fetch('/api/learning',{signal:controller.signal}).then(response=>{if(!response.ok)throw Error('Request failed');return response.json();}).then(body=>{if(!controller.signal.aborted)setText(body.message);}).catch(error=>{if(!controller.signal.aborted)setText(error.message);});

    return ()=>controller.abort();
  },[]);
  return <output>{text}</output>;
}
`,
    [
      "    const controller = new AbortController();",
      "    fetch('/api/learning',{signal:controller.signal}).then(response=>{if(!response.ok)throw Error('Request failed');return response.json();}).then(body=>{if(!controller.signal.aborted)setText(body.message);}).catch(error=>{if(!controller.signal.aborted)setText(error.message);});",
      "    return ()=>controller.abort();",
    ],
    `assert.equal(host.querySelector('output').textContent,'Express connected');`,
  ),
  react(
    "INTEGRATION",
    "react-recovery",
    "Recover a failed React action",
    "Clear the loading state and retain the input when a request fails.",
    `export default function Recover() {
  const [text,setText] = useState('Ready');const [busy,setBusy]=useState(false);
  async function save(){
    setBusy(true);

    try {await Promise.reject(Error('Offline'));} catch(error){setText(error.message);}

    finally {setBusy(false);}
  }
  return <button disabled={busy} onClick={save}>{text}</button>;
}
`,
    [
      "    setBusy(true);",
      "    try {await Promise.reject(Error('Offline'));} catch(error){setText(error.message);}",
      "    finally {setBusy(false);}",
    ],
    `await click('button');assert.equal(host.textContent,'Offline');assert.equal(host.querySelector('button').disabled,false);`,
  ),
  react(
    "INTEGRATION",
    "react-context",
    "Share the current owner",
    "Read an owner from Context without changing global state.",
    `const Owner = createContext('crew-a');
export default function OwnerPanel() {
  const owner = useContext(Owner);

  const request = {'x-owner-id':owner};

  return <output>{request['x-owner-id']}</output>;
}
`,
    [
      "  const owner = useContext(Owner);",
      "  const request = {'x-owner-id':owner};",
      "  return <output>{request['x-owner-id']}</output>;",
    ],
    `assert.equal(host.textContent,'crew-a');`,
  ),
  react(
    "INTEGRATION",
    "react-reducer",
    "Manage request transitions",
    "Use a reducer to move from ready to saved predictably.",
    `function reducer(state,event) {return event.type==='saved' ? {...state,status:'Saved'} : state;}
export default function RequestState() {
  const [state,dispatch] = useReducer(reducer,{status:'Ready'});

  const save = ()=>dispatch({type:'saved'});

  return <button onClick={save}>{state.status}</button>;
}
`,
    [
      "  const [state,dispatch] = useReducer(reducer,{status:'Ready'});",
      "  const save = ()=>dispatch({type:'saved'});",
      "  return <button onClick={save}>{state.status}</button>;",
    ],
    `await click('button');assert.equal(host.textContent,'Saved');`,
  ),
];
