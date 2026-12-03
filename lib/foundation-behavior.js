// Server-only behavioural grading for the authored Phase 2 learning catalog.
import { isDeepStrictEqual } from "node:util";
import { createHash } from "node:crypto";
import { htmlChecks, cssChecks } from "./foundation-markup-checks.js";

import { runFoundationSandbox } from "./foundation-behavior-sandbox.js";
import {
  foundationBehaviorCases,
  expressBehaviorCases,
} from "./foundation-behavior-cases.js";

const cache = new Map();
const reactIds = new Set([
  "react-props",
  "react-state",
  "react-form",
  "react-list",
  "react-conditional",
  "react-effect",
  "react-api",
  "react-recovery",
  "react-context",
  "react-reducer",
]);
export function hasFoundationBehavior(task) {
  return (
    !!task &&
    (Object.hasOwn(foundationBehaviorCases, task.id) ||
      Object.hasOwn(expressBehaviorCases, task.id) ||
      reactIds.has(task.id) ||
      [
        "semantic-camp",
        "bootstrap-cards",
        "camp-layout",
        "browser-events",
      ].includes(task.id))
  );
}
function functionHarness(task) {
  if (task.id === "browser-events")
    return `const report=[];for(const name of ['  Crew  ','',' Water ']){let listener,stopped=false;const input={value:name},output={};const returned=solve({form:{addEventListener(type,fn){if(type==='submit')listener=fn;}},input,output});if(!listener)throw Error('Register the form submit event');await listener({preventDefault(){stopped=true;}});report.push({text:output.textContent,stopped});}`;
  if (task.kind === "express")
    return `const report=[];for(const request of ${JSON.stringify(expressBehaviorCases[task.id])}){const router=solve();if(!router||typeof router.__request!=='function')throw Error('Return an Express router');report.push(await router.__request(request));}`;
  if (task.kind === "react") return reactHarness(task.id);
  const cases = foundationBehaviorCases[task.id];
  return `const report=[];for(const input of ${JSON.stringify(cases)}){const before=JSON.stringify(input);const output=await solve(input);let value=JSON.parse(JSON.stringify(output===undefined?null:output));${task.id === "request-encoding" ? `if(value&&typeof value.body==='string'){try{value.body=JSON.parse(value.body);}catch{throw Error('Request body must be valid JSON');}}` : ""}
  const same=output===input;let independent=true;
  ${task.id === "schema-defaults" ? `independent=!same;` : ""}
  ${task.id === "owner-filter" ? `independent=Array.isArray(output)&&output.every(row=>!input.rows.includes(row));` : ""}
  ${task.id === "insert-snapshot" ? `if(Array.isArray(output)&&output.length){const added=output[output.length-1];independent=output!==input.rows&&added!==input.record;if(added&&added.tags)added.tags.push('probe');if(added&&added.details)added.details.ready='probe';}` : ""}
  ${task.id === "owner-propagation" ? `independent=output!==input.headers;` : ""}
  ${task.id === "storage-update" ? `independent=output&&output.rows!==input.rows&&Array.isArray(output.rows)&&output.rows.every(row=>!input.rows.includes(row));` : ""}
  report.push({value,unchanged:JSON.stringify(input)===before,independent});}`;
}
function reactHarness(id) {
  const start = `const ui=await import('engine');const report=[];`;
  const formSnapshot = `({value:ui.find('input')?.props.value,output:ui.text(ui.find('output')),label:ui.nodes().some(n=>n.type==='label'&&ui.text(n).includes('Crew'))})`;
  const mount = `ui.mount(solve);`;
  if (id === "react-props")
    return (
      start +
      `for(const props of [{},{title:'Water',quantity:0},{title:'Rope',quantity:7}]){ui.mount(solve,props);report.push({heading:ui.text(ui.find('h2')),detail:ui.text(ui.find('p'))});}`
    );
  if (id === "react-state")
    return (
      start +
      mount +
      `report.push(ui.text());for(let n=0;n<3;n++){await ui.find('button').props.onClick();await ui.flush();report.push(ui.text());}`
    );
  if (id === "react-form")
    return (
      start +
      mount +
      `report.push(${formSnapshot});for(const value of ['Rescue','','Crew two']){const field=ui.find('input');if(!field)throw Error('Render a controlled name input');await field.props.onChange({target:{value}});await ui.flush();report.push(${formSnapshot});}`
    );
  if (id === "react-list")
    return (
      start +
      mount +
      `const items=ui.nodes().filter(n=>n.type==='li');report.push({names:items.map(n=>ui.text(n)),keys:items.every(n=>n.props.key!=null)&&new Set(items.map(n=>n.props.key)).size===items.length});`
    );
  if (id === "react-conditional")
    return (
      start +
      mount +
      `report.push({status:ui.nodes().filter(n=>n.props.role==='status').map(n=>ui.text(n))});`
    );
  if (id === "react-context")
    return start + mount + `report.push(ui.text(ui.find('output')));`;
  if (id === "react-effect")
    return (
      start +
      mount +
      `report.push(ui.text());await ui.flush();report.push(ui.text());ui.unmount();ui.mount(solve);ui.unmount();await ui.flush();report.push({late:ui.late()});`
    );
  if (id === "react-api")
    return (
      start +
      mount +
      `report.push(ui.text());await ui.flush();report.push(ui.text());ui.unmount();ui.mount(solve);ui.unmount();await ui.flush();report.push({late:ui.late()});`
    );
  if (id === "react-recovery" || id === "react-reducer")
    return (
      start +
      mount +
      `report.push({text:ui.text(),disabled:!!ui.find('button').props.disabled});await ui.find('button').props.onClick();await ui.flush();report.push({text:ui.text(),disabled:!!ui.find('button').props.disabled});`
    );
  throw Error("Unknown React task");
}
function label(task, index) {
  if (task.kind === "express")
    return `HTTP response: ${expressBehaviorCases[task.id][index].method} ${expressBehaviorCases[task.id][index].path}`;
  if (task.kind === "react") return `Component interaction ${index + 1}`;
  return `Task behaviour · case ${index + 1}`;
}
const brief = (value) => JSON.stringify(value)?.slice(0, 900) || "No result";
function normalized(row, task) {
  if (!row?.value || typeof row.value !== "object") return row;
  const headers = row.value.headers;
  const lower = (object) =>
    Object.fromEntries(
      Object.entries(object).map(([key, value]) => [key.toLowerCase(), value]),
    );
  if (headers) row.value.headers = lower(headers);
  if (["cache-control", "owner-propagation"].includes(task.id))
    row.value = lower(row.value);
  return row;
}
// Public executable cases and expected observations, never reference solutions.
// Both the official grader and private runtime evaluate this same contract.
export function foundationBehaviorContract(task) {
  const descriptor = { id: task.id, kind: task.kind, file: task.file, title: task.title };
  if (task.kind === "html" || task.kind === "css") return { task: descriptor };
  const harness = functionHarness(task);
  const scenarios = task.id === "node-file"
    ? [{ fixtureLimit: 25 }, { fixtureLimit: 0 }, { fixtureLimit: 57 }]
    : task.id === "node-environment" ? [{}, { practicePort: "4455" }, { practicePort: "invalid" }]
    : task.id === "react-api" ? [{}, { fetchOk: false }, { fetchMessage: "Water connected" }]
    : [{}];
  const key = createHash("sha256").update(task.source + harness + JSON.stringify(scenarios)).digest("hex");
  let expected = cache.get(key);
  if (!expected) {
    // Trusted catalog code builds expected observations. Give this setup more
    // scheduling headroom on busy CI hosts; learner evaluation retains 150ms.
    expected = scenarios.flatMap(options => runFoundationSandbox(task.source, harness, options, 1000));
    if (cache.size >= 64) cache.clear();
    cache.set(key, expected);
  }
  return { task: descriptor, harness, scenarios, expected };
}

export function checkFoundationBehavior(task, source) {
  return checkFoundationBehaviorContract(foundationBehaviorContract(task), source);
}

export function checkFoundationBehaviorContract(contract, source) {
  const { task, harness, scenarios, expected } = contract;
  if (task.kind === "html" || task.kind === "css") {
    const checks =
      task.kind === "html" ? htmlChecks(task, source) : cssChecks(source);
    return checks
      .filter((c) => !c.ok)
      .map((c) => ({
        field: c.field,
        found: c.found || "This screen requirement is not satisfied.",
        expected: c.expected,
      }));
  }
  let actual;
  try {
    actual = scenarios.flatMap((options) =>
      runFoundationSandbox(source, harness, options),
    );
  } catch (error) {
    return [
      {
        field: "Task execution",
        found: String(error.message).slice(0, 600),
        expected:
          "Finish the task checks within the bounded practice runtime; only supplied practice modules are available.",
      },
    ];
  }
  return expected.flatMap((row, index) => {
    const got = normalized(actual?.[index], task);
    if (isDeepStrictEqual(normalized(row, task), got)) return [];
    const mutated = got?.unchanged === false;
    const noResponse = task.kind === "express" && got?.sent === false;
    return [
      {
        field: mutated ? "Input document immutability" : label(task, index),
        found: mutated
          ? "The function changed its original input."
          : noResponse
            ? "The middleware exited without sending a response or calling next(). A return on its own line exits before the response expression. Observed: " + brief(got)
            : brief(got),
        expected: mutated
          ? "Return the repaired result without changing the original input."
          : brief(row),
        ...(noResponse ? { fix: "Keep return and the response expression together, or use return (...). Check that every middleware branch sends a response or calls next()." }
          : task.id === "express-middleware" ? { fix: "Read the x-owner-id header. Reject a missing owner and call next() when an owner is supplied." } : {}),
      },
    ];
  });
}
