import test from "node:test";
import assert from "node:assert/strict";
import { learningCatalog } from "../lib/academy-learning-catalog.js";
import {
  checkFoundationBehavior,
  hasFoundationBehavior,
} from "../lib/foundation-behavior.js";
import {
  foundationReference,
  foundationFiles,
  checkFoundation,
} from "../lib/academy-foundation-project.js";
import {
  teamFoundationVersion,
  assignmentRole,
} from "../lib/academy-foundation.js";

const task = (id) => learningCatalog.find((t) => t.id === id);
const check = (id, source) => checkFoundationBehavior(task(id), source);
const alternatives = {
  "schema-defaults": `export default x=>{let result=Object.assign({},x);if(result.archived==null)result.archived=false;if(result.status==null)result.status='open';return result;}`,
  "safe-text": `export default value=>String(value).split('&').join('&amp;').split('<').join('&lt;').split('>').join('&gt;').split('"').join('&quot;').split("'").join('&#39;');`,
  "owner-filter": `export default ({rows,ownerId})=>{let result=[];for(const row of rows)if(row.ownerId===ownerId)result.push(Object.assign({},row));return result;}`,
  "insert-snapshot": `export default x=>x.rows.concat(JSON.parse(JSON.stringify(x.record)));`,
  projection: `export default x=>({status:x.status,title:x.title,id:x.id});`,
  "media-type": `export default input=>{if(String(input||'').split(';').shift().trim().toLowerCase()==='application/json')return {status:200,ok:true};return {status:415,ok:false};}`,
  "owner-header": `export default v=>{let owner=typeof v==='string'?v.trim():'';if(!owner||owner.length>80||owner.includes(','))return {status:401,owner:null,ok:false};return {status:200,owner,ok:true};}`,
  "method-contract": `export default v=>v==='GET'||v==='POST'?{headers:{},status:200}:{headers:{Allow:'GET, POST'},status:405};`,
  "created-response": `export default ({id})=>({body:{id},headers:{Location:'/records/'+encodeURIComponent(id)},status:201});`,
  "error-envelope": `export default x=>({error:{fields:x.fields||{},message:x.message,code:x.code},ok:false});`,
  "request-encoding": `export default x=>({body:JSON.stringify({quantity:+x.quantity,title:x.title}),headers:{'Content-Type':'application/json'}});`,
  "response-contract": `export default x=>{if(!x.ok||!Array.isArray(x.body?.records))return {records:[],ok:false};return {records:x.body.records,ok:true};}`,
  "retry-policy": `export default x=>{if(x.method!=='GET'||x.attempt>=2)return false;return x.status>=500||x.status===429;}`,
  "search-order": `export default x=>x.latestId===x.responseId?{rows:x.incoming,applied:true}:{rows:x.existing,applied:false};`,
  "owner-propagation": `export default x=>Object.assign({},x.headers,{'x-owner-id':x.ownerId});`,
  "node-environment": `export default input=>{let p=+(input||process.env.VOW_PRACTICE_PORT||3000);if(p<1024||p>65535||!Number.isInteger(p))return 3000;return p;}`,
  "node-async": `export default async numbers=>{let values=[];for(const number of numbers)values.push(await Promise.resolve(number*2));return values;}`,
  "compound-unique": `export default x=>JSON.stringify([String(x.ownerId),String(x.title).trim().toLowerCase()]);`,
  "timestamp-history": `export default x=>Object.assign({},x.record,{updatedAt:x.now,createdAt:x.record.createdAt==null?x.now:x.record.createdAt});`,
  "aggregate-stock": `export default x=>{let count=0,total=0;for(const row of x.rows){if(row.ownerId!==x.ownerId||row.archived)continue;count++;total+=row.quantity;}return {total,count};}`,
  "react-props": `import React from 'react';export default ({title='Tent',quantity=2})=><section><article><h2>{title}</h2><p>{quantity} available</p></article></section>;`,
  "react-state": `import React from 'react';export default function Counter(){const [n,setN]=React.useState(0);return <button onClick={()=>setN(previous=>1+previous)}>Supplies: {n}</button>;}`,
  "express-params": `import express from 'express';export default ()=>{let routes=express.Router();routes.get('/case/:name',(request,response)=>response.status(200).json({welcome:request.params.name.trim()}));return routes;}`,
  "express-json": `import {Router} from 'express';export default ()=>{const r=Router();r.post('/case',(q,s)=>s.status(201).json({title:String(q.body.title||'').trim()}));return r;}`,
};

test("all 50 authored tasks pass behaviour checks and every unsolved starter remains blocked", () => {
  const seen = new Set();
  for (const level of [1, 2])
    for (let slot = 0; slot < 5; slot++)
      for (let taskIndex = 0; taskIndex < 5; taskIndex++) {
        const work = {
          assignmentVersion: teamFoundationVersion,
          enrollmentId: "behavior-tests",
          level,
          slot,
          taskIndex,
          seed: `${level}-${slot}-${taskIndex}`,
        };
        work.missionRole = assignmentRole(work);
        const reference = foundationReference(work);
        seen.add(reference.task.id);
        assert.equal(
          hasFoundationBehavior(reference.task),
          true,
          reference.task.id,
        );
        assert.deepEqual(
          checkFoundationBehavior(reference.task, reference.task.source),
          [],
          reference.task.id,
        );
        assert.equal(
          checkFoundation(work, foundationFiles(work)).passed,
          false,
          reference.task.id,
        );
      }
  assert.equal(seen.size, 50);
});
test("different implementations and control flow pass without reference-source equality", () => {
  for (const [id, source] of Object.entries(alternatives))
    assert.deepEqual(check(id, source), [], id);
});
test("semantic HTML accepts wrappers and CSS accepts split rules and reordered declarations", () => {
  assert.deepEqual(
    check(
      "semantic-camp",
      task("semantic-camp")
        .source.replace("<h1>", "<section><h1>")
        .replace("</h1>", "</h1></section>"),
    ),
    [],
  );
  assert.deepEqual(
    check(
      "bootstrap-cards",
      task("bootstrap-cards").source.replaceAll(
        "col-12 col-md-6",
        "col-md-6 col-12",
      ),
    ),
    [],
  );
  assert.deepEqual(
    check(
      "camp-layout",
      `.camp{grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:16px}.camp{display:grid}button:focus-visible{outline:3px solid #b4d989}`,
    ),
    [],
  );
  assert.ok(
    check(
      "semantic-camp",
      task("semantic-camp").source.replace(" required", " disabled"),
    ).length,
  );
  assert.ok(
    check("camp-layout", task("camp-layout").source + `\n.camp{gap:0}`).length,
  );
});
test("boundary checks reject hardcoded examples, mutation, shallow snapshots and missing async cleanup", () => {
  for (const [id, source] of [
    ["node-file", "export default async ()=>({limit:25});"],
    [
      "react-api",
      task("react-api").source.replace("body.message", "'Express connected'"),
    ],
    [
      "schema-defaults",
      `export default x=>({...x,archived:x.archived||false,status:x.status||'open'});`,
    ],
    [
      "safe-text",
      `export default ()=> '&lt;crew &amp; &quot;friends&quot;&gt;';`,
    ],
    ["insert-snapshot", `export default x=>[...x.rows,{...x.record}];`],
    [
      "owner-filter",
      `export default x=>x.rows.filter(row=>row.ownerId===x.ownerId);`,
    ],
    [
      "react-effect",
      task("react-effect").source.replace(
        "if(live)setText(value)",
        "setText(value)",
      ),
    ],
    [
      "express-middleware",
      task("express-middleware").source.replace("if(!owner)", "if(false)"),
    ],
  ])
    assert.ok(check(id, source).length, id);
});
test("Express runtime errors are reported instead of being hidden as an empty response", () => {
  const original=task('express-params').source;
  const errors=check('express-params',original.replace('res.json(body)', 'res.Json(body)'));
  assert.equal(errors.length,1);
  assert.equal(errors[0].field,'Task execution');
  assert.match(errors[0].found,/not a function/i);
  assert.match(errors[0].found,/res\.Json.*case-sensitive.*res\.json/s);
  assert.deepEqual(check('express-params', original),[]);
  assert.deepEqual(check('express-errors', task('express-errors').source),[], 'handled route errors still reach the supplied error middleware');
});

test('middleware feedback distinguishes a detached return and the wrong owner header', () => {
  const original = task('express-middleware').source;
  const detached = original.replace('const owner = req.get(\'x-owner-id\');', 'const owner = req.get(\'owner\');').replace('return res.status', 'return\n    res.status');
  const errors = check('express-middleware', detached);
  assert.equal(errors.length, 2);
  assert.ok(errors.every(error => /without sending a response/.test(error.found)));
  assert.ok(errors.every(error => /return/.test(error.fix)));
  const headerOnly = check('express-middleware', detached.replace('return\n    res.status', 'return res.status'));
  assert.equal(headerOnly.length, 1);
  assert.match(headerOnly[0].fix, /x-owner-id/);
  assert.deepEqual(check('express-middleware', original), []);
});

test('camp input naming feedback distinguishes its identifier from its submitted field name',()=>{
  const source=task('semantic-camp').source.replace('name="crewName"','name="crew-name"');
  const errors=check('semantic-camp',source);
  assert.equal(errors.length,1);
  assert.equal(errors[0].field,'Crew name field');
  assert.match(errors[0].found,/crew-name.*crewName/);
  assert.deepEqual(check('semantic-camp',source.replace('name="crew-name"','name="crewName"')),[]);
});

test("runtime rejects host access, global side effects, infinite loops and unfinished promises; next check remains usable", () => {
  const before = globalThis.__badPractice;
  for (const source of [
    `import fs from 'node:fs';export default x=>x;`,
    `export default x=>{globalThis.__badPractice=1;return {...x,archived:x.archived??false,status:x.status??'open'};};`,
    `export default x=>{while(true){};};`,
    `export default x=>new Promise(()=>{});`,
    `import {find} from 'engine';export default x=>x;`,
    `export default x=>process.env.DATABASE_URL;`,
  ])
    assert.ok(check("schema-defaults", source).length);
  assert.equal(globalThis.__badPractice, before);
  assert.deepEqual(
    check("schema-defaults", alternatives["schema-defaults"]),
    [],
  );
});
test("a published equivalent module does not fail another task; fixtures still cannot be weakened", () => {
  let found;
  for (let slot = 0; slot < 5 && !found; slot++)
    for (let taskIndex = 0; taskIndex < 5; taskIndex++) {
      const work = {
        assignmentVersion: teamFoundationVersion,
        enrollmentId: "shared-behavior",
        level: 1,
        slot,
        taskIndex,
        seed: "safe",
      };
      work.missionRole = assignmentRole(work);
      const reference = foundationReference(work);
      if (reference.task.id === "express-params") found = { work, reference };
    }
  const { work, reference } = found;
  const files = {
    ...reference.files,
    [reference.task.file]: alternatives["express-params"],
    [task("owner-filter").file]: alternatives["owner-filter"],
  };
  assert.equal(checkFoundation(work, files).passed, true);
  assert.equal(
    checkFoundation(work, {
      ...files,
      "test/contracts.test.js": "// removed checks",
    }).passed,
    false,
  );
});
