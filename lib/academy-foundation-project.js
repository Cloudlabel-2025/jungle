// Server-only reference generation. Practice code executes only in the bounded
// WebAssembly runtime; project/fixture integrity is still checked as source data.
import { createHash } from "node:crypto";
import {
  canonicalFoundationSource,
  foundationTaskRequirements,
  foundationMismatch,
} from "./foundation-source-contract.js";
import {
  foundationRoleLabels,
  foundationRoleLabel,
} from "./academy-foundation.js";
import { taskGuidanceFor } from "./academy-task-guidance.js";
import { guidedStarterMode } from "./academy-foundation.js";
import { foundationInvestigation } from "./foundation-investigation.js";
import {
  checkFoundationBehavior,
  hasFoundationBehavior,
} from "./foundation-behavior.js";
import { learningCatalog } from "./academy-learning-catalog.js";
import { foundationRuntimeContract } from "./foundation-runtime-contract.js";
import {
  isIndividual,
  individualReference,
  individualFaults,
} from "./academy-individual-project.js";

const features = [
  ["supplies", "Camp supplies", "quantity"],
  ["rescue", "Rescue requests", "priority"],
  ["events", "Expedition events", "capacity"],
  ["bookings", "Equipment bookings", "duration"],
  ["research", "Research records", "samples"],
];
export function foundationReference(work) {
  if (isIndividual(work))
    return individualReference(
      work,
      foundationReference({
        ...work,
        assignmentVersion: undefined,
        slot: 0,
        level: 1,
        taskIndex: 0,
        missionRole: "FRONTEND",
        originalUserId: work.enrollmentId,
        seed: work.enrollmentId,
      }),
    );
  const hash = createHash("sha256")
    .update(
      `${work.originalUserId}:${work.seed}:${work.level}:${work.taskIndex}`,
    )
    .digest("hex");
  const [feature, title, metric] = features[work.slot % 5];
  const route = `${feature}-${hash.slice(0, 8)}`,
    max = 30 + parseInt(hash.slice(8, 10), 16),
    minimum = work.level === 2 ? 2 : 1,
    owner = `explorer-${hash.slice(10, 18)}`;
  const files = {
    "package.json": JSON.stringify(
      {
        name: route,
        private: true,
        type: "module",
        scripts: {
          test: "node --test test/*.test.js",
          start: "node server/index.js",
        },
        dependencies: {
          express: "5.1.0",
          mongoose: "8.24.1",
          bootstrap: "5.3.8",
        },
      },
      null,
      2,
    ),
    "README.md": `# ${title}\n\nInvestigation ${work.taskIndex + 1} / Level ${work.level}\n\nYour responsibility: ${foundationRoleLabels[work.missionRole]}\n\nThis is a private practice project. The seeded repository is disposable and contains fictional records.\nNo college database or credentials are available in this project.\n\nRun npm install, then npm test to exercise the Express API and schema locally.\nRun npm start for the practice application. MongoDB mode is optional and requires a disposable local database.\nNever enter production credentials.\n\nExpected behaviour:\n- Display ${title} in a responsive, labelled screen.\n- Create records with a trimmed title, ownerId and integer ${metric} between ${minimum} and ${max}.\n- Reject invalid records before storage.\n- List only records belonging to the supplied owner.\n- Updates by another owner return 404 and leave data intact.\n- Database mode requires an explicit mongodb:// or mongodb+srv:// URI and reports connection failures.\n\nInvestigate the source tree and tests. Missing statements have no placeholders.\n`,
    "public/index.html": `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${title}</title>
  <link rel="stylesheet" href="/bootstrap.css">
  <link rel="stylesheet" href="/styles.css">
</head>
<body>
  <main class="container py-4">
    <header class="mb-4">
      <p class="eyebrow">INTO THE WILD / ${route}</p>
      <h1>${title}</h1>
      <p>Keep your expedition organised. Every record belongs to its creator.</p>
    </header>
    <div class="row g-4">
      <section class="col-12 col-lg-5" aria-labelledby="create-title">
        <h2 id="create-title">Add a record</h2>
        <form id="record-form">
          <label class="form-label" for="record-title">Record title</label>
          <input class="form-control" id="record-title" name="title" required maxlength="80">
          <label class="form-label" for="record-value">${metric}</label>
          <input class="form-control" id="record-value" name="${metric}" type="number" min="${minimum}" max="${max}" required>
          <button class="btn btn-success mt-3" type="submit">Save record</button>
        </form>
        <output id="status" role="status" aria-live="polite">Ready to investigate</output>
      </section>
      <section class="col-12 col-lg-7" aria-labelledby="records-title">
        <h2 id="records-title">Your records</h2>
        <label class="form-label" for="filter">Filter by title</label>
        <input class="form-control" id="filter" type="search">
        <p id="empty">No records yet.</p>
        <ul id="records" class="list-group"></ul>
      </section>
    </div>
  </main>
  <script type="module" src="/app.js"></script>
  <script type="module" src="/app.js"></script>
</body>
</html>`,
    "public/styles.css": `:root { color-scheme: dark; }
* { box-sizing: border-box; }
body { margin: 0; background: #10271d; color: #dce7bc; font: 16px/1.6 system-ui; }
main { max-width: 1120px; margin: auto; }
.eyebrow { color: #b6d389; letter-spacing: .12em; font-size: .75rem; }
h1, h2 { color: #ead79b; line-height: 1.2; }
section { min-width: 0; }
form { display: grid; gap: .75rem; }
input, button { font: inherit; }
input { width: 100%; color: #e4ebd1; background: #0b1c14; border: 1px solid #6b8157; padding: .7rem; border-radius: .5rem; }
input:focus-visible, button:focus-visible { outline: 3px solid #bbdf83; outline-offset: 3px; }
button { padding: .7rem 1rem; cursor: pointer; }
button:disabled { opacity: .6; cursor: wait; }
output { display: block; min-height: 2rem; margin-top: 1rem; }
ul { padding: 0; list-style: none; }
li { border-bottom: 1px solid #486143; padding: .8rem; overflow-wrap: anywhere; }
.record-meta { color: #b9cca7; font-size: .85rem; }
@media (max-width: 600px) { main { padding: 1rem; } h1 { font-size: 1.7rem; } }
`,
    "public/app.js": `const endpoint = '/api/${route}';
const ownerId = '${owner}';
const form = document.querySelector('#record-form');
const status = document.querySelector('#status');
const list = document.querySelector('#records');
const filter = document.querySelector('#filter');
const empty = document.querySelector('#empty');
let records = [];
function render() {
  const query = filter.value.trim().toLowerCase();
  const visible = records.filter(record => record.title.toLowerCase().includes(query));
  list.replaceChildren();
  empty.hidden = visible.length > 0;
  for (const record of visible) {
    const item = document.createElement('li');
    const heading = document.createElement('strong');
    heading.textContent = record.title;
    const meta = document.createElement('p');
    meta.className = 'record-meta';
    meta.textContent = '${metric}: ' + record.${metric};
    item.append(heading, meta);
    list.append(item);
  }
}
async function load() {
  try {
    const response = await fetch(endpoint, { headers: { 'x-owner-id': ownerId } });
    if (!response.ok) throw new Error('Cannot load records');
    records = await response.json();
    render();
  } catch (error) { status.textContent = error.message; }
}
form.addEventListener('submit', async event => {
  event.preventDefault();
  if (!form.reportValidity()) return;
  const values = new FormData(form);
  const title = String(values.get('title')).trim();
  const value = Number(values.get('${metric}'));
  if (!title || !Number.isInteger(value) || value < ${minimum} || value > ${max}) {
    status.textContent = 'Enter a title and a valid ${metric}.';
    return;
  }
  const button = form.querySelector('button');
  button.disabled = true;
  try {
    const response = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-owner-id': ownerId }, body: JSON.stringify({ title, ${metric}: value }) });
    if (!response.ok) throw new Error('The record was not saved');
    form.reset();
    status.textContent = 'Record saved';
    await load();
  } catch (error) { status.textContent = error.message; }
  finally { button.disabled = false; }
});
filter.addEventListener('input', render);
load();`,
    "server/validation.js": `export function validateRecord(input) {
  const title = typeof input?.title === 'string' ? input.title.trim() : '';
  const amount = Number(input?.${metric});
  if (!title || title.length > 80) return { ok: false, error: 'A title of 1–80 characters is required' };
  if (!Number.isInteger(amount) || amount < ${minimum} || amount > ${max}) return { ok: false, error: 'Invalid ${metric}' };
  return { ok: true, value: { title, ${metric}: amount } };
}
`,
    "server/repository.js": `import { randomUUID } from 'node:crypto';
import { seedRecords } from '../data/records.js';
export function createRepository(initial = seedRecords) {
  const rows = structuredClone(initial);
  return {
    async list(ownerId) {
      return rows.filter(row => row.ownerId === ownerId).map(row => ({ ...row }));
    },
    async create(ownerId, values) {
      const record = { ...values, id: randomUUID(), ownerId };
      rows.push(record);
      return { ...record };
    },
    async update(ownerId, id, values) {
      const row = rows.find(item => item.id === id && item.ownerId === ownerId);
      if (!row) return null;
      Object.assign(row, values);
      return { ...row };
    }
  };
}
`,
    "server/model.js": `import mongoose from 'mongoose';
export const recordSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true, maxlength: 80 },
  ownerId: { type: String, required: true, index: true },
  ${metric}: { type: Number, required: true, min: ${minimum}, max: ${max}, validate: Number.isInteger }
}, { timestamps: true });
export const Record = mongoose.models['${route}'] || mongoose.model('${route}', recordSchema);
`,
    "server/database.js": `import mongoose from 'mongoose';
import { Record } from './model.js';
export async function connectDatabase(uri) {
  if (typeof uri !== 'string' || !/^mongodb(?:\\+srv)?:\\/\\//.test(uri)) throw new Error('An explicit disposable MongoDB URI is required');
  if (!new URL(uri).pathname.startsWith('/vow_practice_')) throw new Error('Use a dedicated vow_practice_ database');
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 3000 });
  return mongoose.connection;
}
export function mongoRepository() {
  return {
    list: ownerId => Record.find({ ownerId }).lean(),
    create: (ownerId, values) => Record.create({ ...values, ownerId }),
    update: (ownerId, id, values) => Record.findOneAndUpdate({ _id: id, ownerId }, { $set: values }, { new: true, runValidators: true }).lean()
  };
}
`,
    "server/app.js": `import express from 'express';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { validateRecord } from './validation.js';
export function createApp(repository) {
  const app = express();
  app.use(express.json({ limit: '16kb' }));
  app.get('/bootstrap.css', (_request, response) => response.sendFile(createRequire(import.meta.url).resolve('bootstrap/dist/css/bootstrap.min.css'), { dotfiles: 'allow' }));
  app.use(express.static(fileURLToPath(new URL('../public', import.meta.url))));
  app.use('/api', (request, response, next) => {
    const owner = request.get('x-owner-id');
    if (!owner || owner.length > 100) return response.status(401).json({ error: 'An owner identifier is required' });
    request.ownerId = owner;
    next();
  });
  app.get('/api/${route}', async (request, response, next) => {
    try { response.json(await repository.list(request.ownerId)); }
    catch (error) { next(error); }
  });
  app.post('/api/${route}', async (request, response, next) => {
    const checked = validateRecord(request.body);
    if (!checked.ok) return response.status(400).json({ error: checked.error });
    try {
      const record = await repository.create(request.ownerId, checked.value);
      response.status(201).json(record);
    } catch (error) { next(error); }
  });
  app.patch('/api/${route}/:id', async (request, response, next) => {
    const checked = validateRecord(request.body);
    if (!checked.ok) return response.status(400).json({ error: checked.error });
    try {
      const record = await repository.update(request.ownerId, request.params.id, checked.value);
      if (!record) return response.status(404).json({ error: 'Record not found' });
      response.json(record);
    } catch (error) { next(error); }
  });
  app.use((_error, _request, response, _next) => response.status(500).json({ error: 'Practice service unavailable' }));
  return app;
}
`,
    "server/index.js": `import { createApp } from './app.js';
import { createRepository } from './repository.js';
import { connectDatabase, mongoRepository } from './database.js';
const repository = process.env.PRACTICE_MONGO_URI
  ? (await connectDatabase(process.env.PRACTICE_MONGO_URI), mongoRepository())
  : createRepository();
createApp(repository).listen(3000, '0.0.0.0', () => console.log('Private practice server on port 3000; seeded memory mode unless explicitly configured'));
`,
    "data/records.js":
      "// Fictional boundary and integration fixtures; never production data.\nexport const seedRecords = " +
      JSON.stringify(
        Array.from({ length: work.level === 1 ? 55 : 85 }, (_, i) => ({
          id: `${hash.slice(0, 6)}-${i}`,
          title: `${title} sample ${i + 1}`,
          ownerId: i % 3 ? owner : `visitor-${i}`,
          [metric]: minimum + (i % (max - minimum + 1)),
          status: i % 2 ? "open" : "complete",
        })),
        null,
        2,
      ) +
      ";\n",
    "test/contracts.test.js": `import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createApp } from '../server/app.js';
import { createRepository } from '../server/repository.js';
import { validateRecord } from '../server/validation.js';
import { Record } from '../server/model.js';
import { connectDatabase } from '../server/database.js';
test('normal and boundary validation', () => {
  for (const value of [${minimum}, ${max}]) assert.equal(validateRecord({title:' Trail ',${metric}:value}).ok,true);
  for (const value of [${minimum - 1}, ${max + 1}, 1.5, 'invalid']) assert.equal(validateRecord({title:'Trail',${metric}:value}).ok,false);
  assert.equal(validateRecord({title:' ',${metric}:${minimum}}).ok,false);
});
test('schema rejects invalid records without a database connection', () => {
  assert.equal(new Record({title:'Valid',ownerId:'one',${metric}:${minimum}}).validateSync(), undefined);
  assert.ok(new Record({title:' ',${metric}:${max + 1}}).validateSync());
});
test('connection rejects missing configuration without touching any database', async () => {
  await assert.rejects(connectDatabase(''), /disposable MongoDB URI/);
});
test('Express API, persistence and ownership integration', async () => {
  const server = createApp(createRepository([])).listen(0,'127.0.0.1');
  await once(server,'listening');
  const origin = 'http://127.0.0.1:' + server.address().port;
  const headers = {'content-type':'application/json','x-owner-id':'one'};
  const call = (path, options={}) => fetch(origin + path,{...options,headers:{...headers,...options.headers}});
  try {
    for (const path of ['/', '/app.js', '/styles.css', '/bootstrap.css']) assert.equal((await call(path)).status,200,path);
    const missing = await call('/api/${route}',{headers:{'x-owner-id':''}});
    assert.equal(missing.status,401);
    const invalid = await call('/api/${route}',{method:'POST',body:JSON.stringify({title:' ',${metric}:${minimum}})});
    assert.equal(invalid.status,400);
    const created = await call('/api/${route}',{method:'POST',body:JSON.stringify({title:' Test ',${metric}:${minimum}})});
    assert.equal(created.status,201);
    const record = await created.json();
    assert.equal(record.title,'Test');
    const other = await call('/api/${route}',{headers:{'x-owner-id':'other'}});
    assert.equal((await other.json()).length,0);
    const forbidden = await call('/api/${route}/'+record.id,{method:'PATCH',headers:{'x-owner-id':'other'},body:JSON.stringify({title:'Changed',${metric}:${minimum}})});
    assert.equal(forbidden.status,404);
    const own = await call('/api/${route}');
    assert.equal((await own.json())[0].title,'Test');
  } finally { server.closeAllConnections(); await new Promise(resolve=>server.close(resolve)); }
});
`,
  };
  files["test/mongo.test.js"] = `import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import { connectDatabase, mongoRepository } from '../server/database.js';
import { Record } from '../server/model.js';
test('optional disposable MongoDB persistence and schema integration', {skip:!process.env.PRACTICE_MONGO_URI}, async () => {
  const ownerId = 'fixture-' + randomUUID();
  let record;
  try {
    await connectDatabase(process.env.PRACTICE_MONGO_URI);
    const repository = mongoRepository();
    record = await repository.create(ownerId, {title:' Practice record ',${metric}:${minimum}});
    assert.equal(record.title,'Practice record');
    assert.equal((await repository.list(ownerId)).length,1);
    assert.equal((await repository.list('other-' + ownerId)).length,0);
    assert.equal(await repository.update('other-' + ownerId,record._id,{title:'Forbidden',${metric}:${minimum}}),null);
    assert.equal((await repository.update(ownerId,record._id,{title:'Verified',${metric}:${max}})).title,'Verified');
    await assert.rejects(repository.create(ownerId,{title:'Invalid',${metric}:${max + 1}}));
  } finally {
    if(record) await Record.deleteOne({_id:record._id,ownerId});
    await mongoose.disconnect();
  }
});
`;
  files["test/browser.test.js"] = `import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
test('browser form, rendering, filtering and safe text integration', async () => {
  const handlers = {};
  const button = {disabled:false};
  const form = {addEventListener:(name,callback)=>handlers[name]=callback,reportValidity:()=>true,querySelector:()=>button,reset:()=>{}};
  const status = {textContent:''}, filter = {value:'',addEventListener:(name,callback)=>handlers['filter:'+name]=callback};
  const list = {items:[],replaceChildren(){this.items=[];},append(item){this.items.push(item);}};
  const empty = {hidden:false};
  const records = [{title:'Existing',${metric}:${minimum}}];
  const document = {
    querySelector:selector=>({'#record-form':form,'#status':status,'#records':list,'#filter':filter,'#empty':empty}[selector]),
    createElement:tag=>({tag,children:[],append(...children){this.children.push(...children);}})
  };
  let values = {title:' New record ',${metric}:'${minimum}'};
  const fetch = async (_url,options={}) => {
    if(options.method==='POST') records.push(JSON.parse(options.body));
    return {ok:true,json:async()=>structuredClone(records)};
  };
  const source = readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
  vm.runInNewContext(source,{document,fetch,FormData:class {get(key){return values[key];}},console},{timeout:1000,contextCodeGeneration:{strings:false,wasm:false}});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(list.items.length,1);
  assert.equal(list.items[0].children[0].textContent,'Existing');
  let prevented=false;
  await handlers.submit({preventDefault:()=>prevented=true});
  assert.equal(prevented,true);
  assert.equal(records[1].title,'New record');
  assert.equal(records[1].${metric},${minimum});
  assert.equal(button.disabled,false);
  filter.value='does not exist';handlers['filter:input']();
  assert.equal(list.items.length,0);assert.equal(empty.hidden,false);
  values={title:' ',${metric}:'${minimum}'};
  await handlers.submit({preventDefault(){}});
  assert.equal(records.length,2,'Invalid input cannot add a record');
  assert.ok(readFileSync(new URL('../public/index.html',import.meta.url),'utf8').includes('src="/app.js"'));
});
`;
  return { files, title, route, owner, metric, minimum, max };
}

function faults(work, reference) {
  if (isIndividual(work)) return individualFaults(work, reference);
  const eligible = {
    FRONTEND: {
      "public/index.html": [
        "<h1>",
        '<input class="form-control" id="record-title"',
        '<output id="status"',
      ],
      "public/styles.css": ["input {", "input:focus-visible"],
      "public/app.js": [
        "  event.preventDefault();",
        "  const title =",
        "  const value =",
        "    heading.textContent =",
      ],
    },
    BACKEND: {
      "server/app.js": [
        "  app.use(express.json",
        "    request.ownerId =",
        "    if (!checked.ok)",
        "      response.status(201)",
        "      if (!record)",
      ],
      "server/validation.js": [
        "  const title =",
        "  const amount =",
        "  return { ok: true",
      ],
    },
    DATABASE: {
      "server/model.js": ["  title:", "  ownerId:", `  ${reference.metric}:`],
      "server/database.js": [
        "  await mongoose.connect",
        "    list:",
        "    update:",
      ],
      "server/repository.js": [
        "      return rows.filter",
        "      rows.push(record);",
        "      if (!row)",
      ],
    },
  }[work.missionRole];
  const candidates = [];
  for (const [path, prefixes] of Object.entries(eligible))
    reference.files[path].split("\n").forEach((line, index) => {
      if (prefixes.some((prefix) => line.includes(prefix)))
        candidates.push({ path, index });
    });
  const digest = createHash("sha256").update(work.seed).digest();
  const selected = [];
  for (
    let step = 0;
    step < candidates.length && selected.length < (work.level === 1 ? 2 : 3);
    step++
  ) {
    const item = candidates[(digest[0] + step * 7) % candidates.length];
    if (
      !selected.some(
        (row) =>
          row.path === item.path && Math.abs(row.index - item.index) <= 1,
      )
    )
      selected.push(item);
  }
  // Walk any remaining candidates if the permutation shared a divisor.
  for (const item of candidates)
    if (
      selected.length < (work.level === 1 ? 2 : 3) &&
      !selected.some(
        (row) =>
          row.path === item.path && Math.abs(row.index - item.index) <= 1,
      )
    )
      selected.push(item);
  return selected;
}
export function foundationFiles(work) {
  if (work.projectFiles) return work.projectFiles;
  const reference = foundationReference(work),
    missing = faults(work, reference);
  return Object.fromEntries(
    Object.entries(reference.files).map(([path, source]) => {
      let damaged = source
        .split("\n")
        .filter(
          (_, index) =>
            !missing.some((row) => row.path === path && row.index === index),
        )
        .join("\n");
      if (
        work.starterMode === guidedStarterMode &&
        path === reference.task?.file
      )
        damaged = damaged.replace(/\n[ \t]*\n(?:[ \t]*\n)+/g, "\n\n");
      return [path, damaged];
    }),
  );
}
export function validateFoundationFiles(files, work) {
  const expected = Object.keys(foundationReference(work).files);
  if (
    !files ||
    typeof files !== "object" ||
    Array.isArray(files) ||
    Object.keys(files).length !== expected.length ||
    Object.entries(files).some(
      ([path, source]) =>
        !expected.includes(path) ||
        typeof source !== "string" ||
        source.includes("\0") ||
        source.length > 80000,
    ) ||
    Object.values(files).reduce((sum, s) => sum + s.length, 0) > 180000
  )
    throw Error(
      "Keep the supplied project files; use at most 180,000 characters without unsafe paths.",
    );
  return files;
}
export function checkFoundation(work, files) {
  validateFoundationFiles(files, work);
  const reference = foundationReference(work);
  const groups = {
    "Frontend structure & accessible controls": ["public/index.html"],
    "Responsive layout & keyboard focus": ["public/styles.css"],
    "Browser events, validation & rendering": ["public/app.js"],
    "Express API & server validation": [
      "server/app.js",
      "server/validation.js",
      "server/index.js",
    ],
    "Schema, connection & owner-scoped persistence": [
      "server/model.js",
      "server/database.js",
      "server/repository.js",
    ],
    "Practice fixtures & test integrity": [
      "package.json",
      "data/records.js",
      "test/contracts.test.js",
    ],
  };
  groups["Practice fixtures & test integrity"].push("test/mongo.test.js");
  groups["Practice fixtures & test integrity"].push("test/browser.test.js");
  if (reference.task) {
    groups[reference.task.title] = [reference.task.file];
    const covered = new Set(Object.values(groups).flat());
    groups["Shared project regression contracts"] = Object.keys(
      reference.files,
    ).filter((path) => !covered.has(path));
  }
  const checks = Object.entries(groups).map(([label, paths]) => {
    const errors = paths.flatMap((path) => {
      try {
        if (files[path] === reference.files[path]) return [];
        const behaviorTask =
          reference.task?.source &&
          learningCatalog.find(
            (task) => task.level === work.level && task.file === path,
          );
        if (hasFoundationBehavior(behaviorTask)) {
          // Parse first so syntax errors remain attached to the correct file.
          canonicalFoundationSource(path, files[path], reference.task);
          let behaviorErrors;
          try {
            behaviorErrors = checkFoundationBehavior(behaviorTask, files[path]);
          } catch {
            behaviorErrors = [
              {
                field: "Checker availability",
                found:
                  "The practice checker could not finish this check. This is not a code syntax failure.",
                expected:
                  "Keep your saved code and try Check solution again shortly.",
              },
            ];
          }
          return behaviorErrors.slice(0, 3).map((error) => ({
            file: path,
            field: error.field,
            message: error.expected,
            behavior: true,
            details: {
              found: error.found,
              expected: error.expected,
              why: "The assigned behaviour is tested with fictional inputs or component interactions in an isolated, bounded practice runtime. HTML and CSS use semantic structure checks.",
              fix: error.fix || "Review this behaviour in the named file, then run Check solution again. Different correct implementations are accepted.",
            },
          }));
        }
        if (
          canonicalFoundationSource(path, files[path], reference.task) ===
          canonicalFoundationSource(path, reference.files[path], reference.task)
        )
          return [];
        return [
          {
            file: path,
            field: label,
            diagnosis: foundationMismatch(reference.task, path, files[path]),
            message:
              "This file does not yet meet the task's application contract.",
          },
        ];
      } catch (error) {
        return [
          {
            file: path,
            field: "File syntax",
            message: `Invalid source: ${error.message.split("\n")[0].replace(/^unknown: /, "")}`,
          },
        ];
      }
    });
    return { label, passed: errors.length === 0, errors };
  });
  const taskGuide = taskGuidanceFor({
    assignmentVersion: work.assignmentVersion,
    level: work.level,
    assignmentId: reference.task?.id,
  });
  const requirements =
    foundationInvestigation(reference.task, taskGuide, reference.files)
      ?.requirements || foundationTaskRequirements(reference.task, taskGuide);
  const guidance = [
    "Check the required heading, labelled controls, input attributes, live status and application script. Multiline markup, attribute order and self-closing inputs are accepted.",
    "Check the supplied responsive rules and visible keyboard focus styles.",
    "Trace form events, input validation, safe text rendering and request data.",
    "Check the JSON middleware, owner checks, validation and response status handling.",
    "Check schema constraints, connection configuration and owner-scoped reads and updates.",
    "Keep the supplied package configuration, fictional fixtures and test contracts intact.",
    taskGuide ? taskGuide.requirements.join(" ") : reference.task?.goal,
    "Keep unrelated modules and test fixtures intact; repair your own assigned behaviour.",
  ];
  checks.forEach((check, index) => {
    if (!check.passed) {
      check.message = guidance[index];
      check.errors = check.errors.map((error) => ({
        ...error,
        field: error.diagnosis?.field || error.field,
        message:
          error.field === "File syntax" ? error.message : guidance[index],
        details: {
          found:
            error.field === "File syntax"
              ? error.message
              : error.diagnosis?.found,
          expected:
            taskGuide && error.file === reference.task?.file
              ? requirements.join(" ")
              : check.label,
          why: "This is a bounded source-contract check, not a test of the running output. Passing a visible example alone does not verify edge cases, input immutability or the shared project's integrity.",
          fix:
            error.field === "File syntax"
              ? error.message
              : error.diagnosis?.fix || guidance[index],
        },
        ...(error.behavior
          ? {
              field: error.field,
              message: error.message,
              details: error.details,
            }
          : {}),
      }));
    }
  });
  return {
    passed: checks.every((c) => c.passed),
    verification: reference.task?.source
      ? "BEHAVIOR_AND_INTEGRITY"
      : "SOURCE_CONTRACT",
    checks,
    method: reference.task?.source
      ? "Task behaviour uses fictional fixtures in a bounded WebAssembly sandbox, controlled Express/React adapters and semantic HTML/CSS checks. Supplied tests and unrelated project files retain integrity checks. No access to college data, network or real filesystem."
      : "Bounded structural checks; run the isolated Node tests to observe API behaviour. No learner code runs in the Node application runtime.",
  };
}
export function publicFoundation(work, position = {}) {
  const reference = foundationReference(work);
  const taskGuide = taskGuidanceFor({
    assignmentVersion: work.assignmentVersion,
    level: work.level,
    assignmentId: reference.task?.id,
  });
  const investigation = foundationInvestigation(
    reference.task,
    taskGuide,
    reference.files,
  );
  return {
    mode: "FULL_STACK_INVESTIGATION",
    runtimeContract: foundationRuntimeContract(reference, work.level),
    title: `${reference.task?.title || reference.title} · Task ${position.taskNumber ?? work.taskIndex + 1}`,
    goal:
      (taskGuide ? taskGuide.requirements.join(" ") : reference.task?.goal) ||
      `Investigate and restore ${reference.route}. ${work.level === 1 ? "Two separated statements are absent." : "Three separated statements are absent."} Their locations are not marked.`,
    roleLabel: foundationRoleLabel(work),
    ...(investigation ? { investigation } : {}),
    ...(taskGuide
      ? {
          guidance: {
            ...taskGuide,
            file: reference.task.file,
            title: reference.task.title,
            assignmentId: reference.task.id,
          },
        }
      : {}),
    // File-level clues only: never publish missing positions or reference source.
    affectedFiles: [
      ...new Set(faults(work, reference).map((item) => item.path)),
    ],
    output: reference.task
      ? {
          title: reference.task.title,
          kind: reference.task.kind || 'value',
          referenceId: reference.task.id,
          input:
            taskGuide && reference.task.request
              ? {
                  ...reference.task.request,
                  path: `/api/mission/${reference.task.id}${reference.task.request.path}`,
                }
              : reference.task.args[0],
          expected:
            taskGuide && reference.task.expected === reference.task.goal
              ? taskGuide.requirements
              : reference.task.expected,
          ...(taskGuide && reference.task.request
            ? { status: reference.task.status }
            : {}),
        }
      : {
          title: reference.title,
          route: `/api/${reference.route}`,
          metric: reference.metric,
          minimum: reference.minimum,
          maximum: reference.max,
        },
    requirements: reference.task
      ? investigation?.requirements ||
        foundationTaskRequirements(reference.task, taskGuide)
      : [
          `Titles must be trimmed, non-empty and at most 80 characters.`,
          `${reference.metric} must be an integer from ${reference.minimum} to ${reference.max}.`,
          `Create and list records at /api/${reference.route}; owner-isolated updates must return 404 for another owner.`,
          `Keep Bootstrap layout, labels, live status, safe text rendering and focus indicators working.`,
          `Use an explicit disposable URI for optional MongoDB mode; default practice tests use memory storage and real Mongoose schema validation.`,
        ],
    files: foundationFiles(work),
    ...(reference.task
      ? {
          starterFiles: foundationFiles({ ...work, projectFiles: undefined }),
          assignmentId: reference.task.id,
        }
      : {}),
  };
}
