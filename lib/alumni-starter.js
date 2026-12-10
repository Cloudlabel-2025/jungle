import { alumniCheckpoints, alumniVersion } from "./alumni-curriculum.js";
import { alumniFileRules } from "./alumni-file-rules.js";
import { alumniModuleFiles, alumniRequirements } from "./alumni-module-starter.js";

// Identical files are presented to learners and sealed into submission evidence.
export function alumniTestFiles() {
  return {
    "course-tests/onboarding.test.js": `import test from 'node:test';
import assert from 'node:assert/strict';
import {createApp} from '../server/app.js';
import {createMemoryRepository} from '../server/repository/memory.js';
import {hashPassword} from '../server/services/session.js';
test('published membership contract: real HTTP, approval, recovery and revocation', {timeout:20000}, async t => {
  let clock = Date.now(); const inbox = [], repository = createMemoryRepository();
  const app = await createApp({repository, now:()=>clock, deliver:async message=>inbox.push(message)});
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve=>server.once('listening',resolve));
  t.after(()=>{server.closeAllConnections?.();server.close();});
  const base='http://127.0.0.1:'+server.address().port;
  async function request(path, method='GET', body, token) {
    const res=await fetch(base+path,{method,signal:AbortSignal.timeout(3000),headers:{'content-type':'application/json',...(token?{authorization:'Bearer '+token}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});
    const text=await res.text(); return {status:res.status,body:text?JSON.parse(text):null};
  }
  const email='learner@example.test', password='Learning123!safe';
  const register=await request('/api/auth/register','POST',{name:'Learner',email:' LEARNER@example.test ',password,role:'alumni'});
  assert.equal(register.status,201,'Registration must return 201');
  const id=register.body.account.id;
  assert.ok(id); assert.equal(register.body.account.email,email);
  assert.equal(JSON.stringify(register.body).includes('passwordHash'),false);
  assert.equal((await request('/api/auth/register','POST',{name:'Duplicate',email,password,role:'student'})).status,409);
  for (const bad of [{role:'admin'},{password:'short'},{name:'x'.repeat(81)}]) assert.equal((await request('/api/auth/register','POST',{name:'Valid',email:'bad@example.test',password,role:'student',...bad})).status,400);
  assert.equal((await request('/api/auth/register','POST',{name:'x'.repeat(80),email:'boundary@example.test',password:'x'.repeat(128),role:'student'})).status,201,'Accept the published name/password upper boundaries');
  assert.equal((await request('/api/auth/login','POST',{email,password})).status,401,'Pending accounts cannot sign in');
  const verification=inbox.find(m=>m.kind==='verify'&&m.email===email); assert.ok(verification?.token,'Deliver verification privately');
  assert.equal(JSON.stringify(register.body).includes(verification.token),false,'Verification tokens stay out of API responses');
  assert.equal((await request('/api/auth/verify','POST',{token:verification.token})).status,204);
  assert.equal((await request('/api/auth/verify','POST',{token:verification.token})).status,400,'Verification is single use');
  await repository.saveAccount({id:'0123456789abcdef01234567',name:'Reviewer',email:'staff@example.test',passwordHash:await hashPassword(password),role:'staff',verified:true,approval:'approved',active:true});
  const staff=await request('/api/auth/login','POST',{email:'staff@example.test',password}); assert.equal(staff.status,200);
  assert.equal((await request('/api/admin/pending')).status,401);
  assert.equal((await request('/api/admin/accounts/'+id+'/approval','PATCH',{decision:'approve'},staff.body.token)).status,200);
  const login=await request('/api/auth/login','POST',{email,password}); assert.equal(login.status,200); const token=login.body.token;
  assert.equal((await request('/api/auth/me','GET',undefined,token)).body.account.id,id);
  assert.equal((await request('/api/admin/pending','GET',undefined,token)).status,403);
  const known=await request('/api/auth/forgot','POST',{email}), unknown=await request('/api/auth/forgot','POST',{email:'unknown@example.test'});
  assert.deepEqual(known,unknown,'Forgot-password responses must not disclose membership');
  assert.deepEqual(known,{status:202,body:{message:'If eligible, reset instructions have been sent.'}});
  const reset=inbox.findLast(m=>m.kind==='reset'&&m.email===email); assert.ok(reset?.token);
  const replacement='Replacement123!safe';
  assert.equal((await request('/api/auth/reset','POST',{token:reset.token,password:replacement})).status,204);
  assert.equal((await request('/api/auth/reset','POST',{token:reset.token,password:replacement})).status,400);
  assert.equal((await request('/api/auth/me','GET',undefined,token)).status,401,'Reset revokes old sessions');
  const fresh=await request('/api/auth/login','POST',{email,password:replacement}); assert.equal(fresh.status,200);
  assert.equal((await request('/api/auth/logout','POST',{},fresh.body.token)).status,204);
  assert.equal((await request('/api/auth/me','GET',undefined,fresh.body.token)).status,401);
  await request('/api/auth/forgot','POST',{email}); const expired=inbox.findLast(m=>m.kind==='reset'); clock+=15*60*1000+1;
  assert.equal((await request('/api/auth/reset','POST',{token:expired.token,password})).status,400);
  const active=await request('/api/auth/login','POST',{email,password:replacement}); assert.equal(active.status,200);
  assert.equal((await request('/api/admin/accounts/'+id+'/deactivate','PATCH',{},staff.body.token)).status,200);
  assert.equal((await request('/api/auth/me','GET',undefined,active.body.token)).status,401);
  const missing=await request('/api/not-a-route'); assert.equal(missing.status,404); assert.ok(missing.body.error.code); assert.ok(missing.body.error.message);
  clock+=24*60*60*1000+1;
  assert.equal((await request('/api/admin/pending','GET',undefined,staff.body.token)).status,401,'Sessions expire after 24 hours');
  const oldVerification=inbox.find(m=>m.kind==='verify'&&m.email==='boundary@example.test');
  assert.equal((await request('/api/auth/verify','POST',{token:oldVerification.token})).status,400,'Verification expires after 24 hours');
});
`,
    "course-tests/persistence.test.js": `import test from 'node:test';
import assert from 'node:assert/strict';
import {MongoMemoryServer} from 'mongodb-memory-server';
import {createRepository} from '../server/repository/accounts.js';
test('disposable MongoDB: indexes, validation and reconnect', {timeout:120000}, async()=>{
  const mongo=await MongoMemoryServer.create(); let repo;
  try {
    const uri=mongo.getUri('alumni_course_test'); repo=await createRepository(uri);
    await repo.accounts.init();
    const account={name:'Learner',email:'learner@example.test',passwordHash:'test-only-salted-hash',role:'alumni',verified:false,approval:'pending',active:true};
    await repo.accounts.create(account);
    await assert.rejects(repo.accounts.create({...account,name:'Duplicate'}),e=>e.code===11000);
    await assert.rejects(repo.accounts.create({...account,email:'other@example.test',role:'owner'}));
    await repo.close(); repo=await createRepository(uri);
    assert.equal(await repo.accounts.countDocuments({email:account.email}),1);
  } finally {await repo?.close();await mongo.stop();}
});
`,
  };
}

export function alumniStarter() {
  const files = {
    "package.json": JSON.stringify(
      {
        name: "college-alumni-portal",
        private: true,
        type: "module",
        version: "1.0.0",
        scripts: {
          dev: "vite --host 0.0.0.0",
          api: "node server/index.js",
          build: "vite build",
          test: "node course/run-tests.js",
          "test:mongo":
            "node course/run-tests.js --mongo",
          "test:all": "npm test && npm run test:mongo && npm run build",
        },
        dependencies: {
          react: "19.2.0",
          "react-dom": "19.2.0",
          vite: "6.4.6",
          express: "5.1.0",
          mongoose: "8.24.10",
        },
        devDependencies: { "mongodb-memory-server": "10.2.0" },
      },
      null,
      2,
    ),
    "index.html":
      '<!doctype html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>College alumni portal</title></head><body><div id="root"></div><script type="module" src="/src/main.jsx"></script></body></html>',
    "src/main.jsx":
      "import React from 'react';\nimport {createRoot} from 'react-dom/client';\nimport App from './App.jsx';\ncreateRoot(document.getElementById('root')).render(<App/>);\n",
    "src/App.jsx":
      "import React from 'react';\nexport default function App(){return <main><h1>Our college alumni portal</h1><p>Build your membership module here. Read your checkpoint in Objectives.</p></main>;}\n",
    "vite.config.js":
      "import {defineConfig} from 'vite';\nexport default defineConfig({server:{proxy:{'/api':'http://127.0.0.1:3001'}}});\n",
    "server/app.js":
      "import express from 'express';\nexport async function createApp({repository,now=Date.now,deliver}) {\n const app=express(); app.use(express.json());\n // Connect your services, routes and access middleware here.\n app.use('/api', (req,res)=>res.status(404).json({error:{code:'NOT_FOUND',message:'Route not implemented'}}));\n return app;\n}\n",
    "server/index.js":
      "import {createApp} from './app.js';\nimport {createMemoryRepository} from './repository/memory.js';\nconst app=await createApp({repository:createMemoryRepository(),deliver:async ({kind,email})=>console.log(kind+' message queued for '+email)});\napp.listen(3001,'0.0.0.0',()=>console.log('Development API on 3001; memory data resets on restart. Use a private test inbox for tokens.'));\n",
    "server/repository/memory.js": `// Development/test adapter only. Implement Mongo equivalents in accounts.js.
export function createMemoryRepository(){
 const accounts=new Map(),tokens=new Map();
 return {
  async getAccount(id){return structuredClone(accounts.get(id)||null);},
  async findByEmail(email){return structuredClone([...accounts.values()].find(a=>a.email===email)||null);},
  async listPending(){return structuredClone([...accounts.values()].filter(a=>a.approval==='pending'));},
  async saveAccount(account){const duplicate=[...accounts.values()].find(a=>a.email===account.email&&a.id!==account.id);if(duplicate)throw Object.assign(Error('Email exists'),{status:409});accounts.set(account.id,structuredClone(account));return structuredClone(account);},
  async putToken(record){tokens.set(record.tokenHash,structuredClone(record));},
  async getToken(hash){return structuredClone(tokens.get(hash)||null);},
  async consumeToken(hash,now){const row=tokens.get(hash);if(!row||row.usedAt||row.revokedAt||row.expiresAt<=now)return null;row.usedAt=now;return structuredClone(row);},
  async revokeSessions(accountId,now){for(const row of tokens.values())if(row.accountId===accountId&&row.kind==='session')row.revokedAt=now;},
  async close(){}
 };
}
`,
    "README.md": `# College alumni portal · ${alumniVersion}
Build one college's portal as a team. Styling and animation are your choice.
Read COURSE_REQUIREMENTS.md and each assigned Objective before coding.

## Run and assess
Use Node 22+. npm install --ignore-scripts; npm run api; npm run dev (separate terminals).
npm test runs published HTTP contracts with a private memory adapter plus your tests.
The initial scaffold intentionally fails: implement the missing functionality.
Add tests under tests/. Do not edit course-tests/: submission seals their exact version.
Keep native MongoDB tests in mongo-tests/ so browser npm test does not attempt to
start a native database. npm run test:mongo runs both published and team MongoDB tests.
Keep package.json scripts test, test:mongo and test:all intact; they run these
published tests and your tests together. Extend coverage by adding tests/ files.
npm run test:mongo provisions a disposable MongoDB binary on a local/CI machine.
Browser runtimes cannot run that native database. If unavailable, report unverified infrastructure;
do not claim a database pass. npm run test:all also builds the frontend.
Never put college credentials, real personal data or production database URIs in this tree.
Source limits: up to 640 files, 50,000 characters per file, 2,000,000 total path/source
characters and 120 characters per path. Use relative paths with letters, digits,
underscore, hyphen, dot or slash; no traversal, private .env files or node_modules.
Keep the entry files, README, COURSE_REQUIREMENTS and published course-tests present.

## Integration contract
Export async createApp({repository,now,deliver}) from server/app.js, returning an Express app without listening.
now() returns milliseconds; deliver({kind:'verify'|'reset',email,token}) delivers only to a private inbox.
Export async hashPassword(password) from server/services/session.js (salted scrypt or equivalent).
Responses with an account use {account:{id,name,email,role,verified,approval,active}}; login adds token.
Token request bodies use {token}; reset uses {token,password}; errors use {error:{code,message}}.
Use crypto random opaque tokens; store only hashes. No response may expose these secrets.
Use server/repository/memory.js as the portable repository interface. accounts.js implements
the same operations using MongoDB and additionally returns {connection,accounts,close}, where
accounts is the Mongoose Account model. Ensure consumeToken is atomic. Seed privileged users
only through a private development/administration tool, never public registration.
Frontend path conventions are listed per checkpoint; components may be composed freely.

## File ownership
Open Objectives for your assigned checkpoints. Only the current owner may save
their working task's files; teammates can read them. Submitted/accepted task files
are locked until returned for correction. Pending-task handoffs transfer access.
Each checkpoint also owns src/support/onboarding-N/ and server/support/onboarding-N/;
extra tests use tests/onboarding-N.NAME.test.js or mongo-tests/onboarding-N.NAME.test.js.
The portal-shell owner (onboarding-5) integrates index.html, src/main.jsx and src/App.jsx.
The Mongo repository owner (onboarding-20) maintains server/repository/memory.js.
The onboarding integration owner (onboarding-22) wires server/app.js and server/index.js.
The release owner (onboarding-25) maintains package.json, vite.config.js and README.md.
Keep published assessment scripts intact. COURSE_REQUIREMENTS.md and course-tests/
are read-only. Ask the assigned owner to change a shared file; do not copy or
rename a teammate's file to bypass ownership. Private terminal edits are not
shared until imported and saved through the same ownership checks.

## Review
Automated HTTP tests cover shared contract behaviour; they do not prove every UI or security requirement.
Add boundary, security, concurrent-use and persistence tests described in Objectives.
CC/MC verifies each checkpoint's requirements, immutable source and test evidence, then each
player's overall stars/learning notes. All 25 accepted checkpoints and all player approvals
are required to clear Level 3. No stars/XP are granted merely for running tests.
`,
    "COURSE_REQUIREMENTS.md": alumniCheckpoints
      .map(
        (t) =>
          `## ${t.id} · ${t.role} · ${t.title}\nFile: ${t.artifacts.join(", ")}\nAssigned files: ${alumniFileRules(t).files.join(", ")}\nSupporting folders: ${alumniFileRules(t).prefixes.join(", ")}\nExtra tests: ${alumniFileRules(t).testPrefixes.map(prefix => `${prefix}NAME.test.js`).join(", ")}\n${t.requirements.join("\n")}\n`,
      )
      .join("\n"),
    ...alumniTestFiles(),
  };
  for (const task of alumniCheckpoints) {
    const path = task.artifacts[0];
    if (files[path]) continue;
    if (path.endsWith(".jsx"))
      files[path] =
        `import React from 'react';\n// ${task.id}: ${task.requirements[0]}\nexport default function ${path.split("/").at(-1).split(".")[0]}(){return <section><p>${task.title}: ready to build</p></section>;}\n`;
    else if (path.startsWith("tests/") || path.startsWith("mongo-tests/"))
      files[path] =
        `import test from 'node:test';\nimport assert from 'node:assert/strict';\ntest('${task.title}: implement the published scenarios',()=>{assert.fail('Write and run your ${task.id} tests before submission');});\n`;
    else files[path] = `// ${task.id}: ${task.requirements[0]}\n`;
  }
  files["server/services/session.js"] +=
    "export async function hashPassword(password){throw new Error('Implement salted password hashing for onboarding-7');}\n";
  files["server/repository/accounts.js"] +=
    "export async function createRepository(uri){throw new Error('Implement the disposable MongoDB repository for onboarding-20');}\n";
  Object.assign(files,alumniModuleFiles(3));
  files["COURSE_REQUIREMENTS.md"]=alumniRequirements();
  files["README.md"] += '\n## Levels 4–10 and Git\nAll module files are visible from Level 3, but future files are read-only and their tests do not run until that level opens. Each level adds to this same portal; preserve completed modules and data. Read course/requirements/ for all 200 checkpoints and Git exercises. Saving in Code Lab shares source; it does not create a Git commit. Export/clone the repository, commit only your assigned files, and supply Git proof in test evidence. CC/MC verifies it before level approval. npm test and npm run test:mongo use the server-managed course/level.json to select the same published assessment contracts.\n';
  return files;
}
