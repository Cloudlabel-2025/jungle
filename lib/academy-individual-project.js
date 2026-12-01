import { createHash } from "node:crypto";
import { individualCatalog } from "./academy-individual-catalog.js";
import {
  individualRole,
  individualVersion,
  learningVersion,
  isLearningFoundation,
  isPrivateFoundation,
} from "./academy-foundation.js";
import {
  learningTask,
  learningReference,
  learningFaults,
} from "./academy-learning-project.js";

export function individualTask(work) {
  if (
    ![1, 2].includes(work.level) ||
    !Number.isInteger(work.slot) ||
    work.slot < 0 ||
    work.slot > 4 ||
    !Number.isInteger(work.taskIndex) ||
    work.taskIndex < 0 ||
    work.taskIndex > 4
  )
    throw Error("Invalid individual assignment position.");
  if (isLearningFoundation(work.assignmentVersion)) return learningTask(work);
  const role = individualRole(work.level, work.taskIndex, work.slot);
  const ordinal = work.slot * 2 + (((work.level - 1) * 5 + work.taskIndex) % 2);
  return individualCatalog.filter((task) => task.role === role)[ordinal];
}

export function individualReference(work, base) {
  if (isLearningFoundation(work.assignmentVersion))
    return learningReference(work, base);
  const task = individualTask(work),
    files = { ...base.files };
  const path = (entry) =>
    `${entry.role === "FRONTEND" ? "public" : "server"}/${entry.file}`;
  for (const entry of individualCatalog)
    files[path(entry)] =
      `// ${entry.title}\n// ${entry.goal}\nexport default function solve(input) {\n${entry.body
        .split("\n")
        .map((line) => "  " + line)
        .join("\n\n")}\n}\n`;
  const manifest = individualCatalog.map((entry) => ({
    id: entry.id,
    title: entry.title,
    role: entry.role,
    file: path(entry),
    args: entry.args,
    expected: entry.expected,
  }));
  files["public/assignment.json"] = JSON.stringify(
    {
      id: task.id,
      title: task.title,
      goal: task.goal,
      role: task.role,
      file: path(task),
      args: task.args,
      expected: task.expected,
    },
    null,
    2,
  );
  files["test/individual.test.js"] =
    `import test from 'node:test';\nimport assert from 'node:assert/strict';\nconst cases=${JSON.stringify(manifest)};\nfor(const entry of cases)test(entry.id+': '+entry.title,async()=>{\n  const {default:solve}=await import('../'+entry.file);\n  assert.deepEqual(solve(structuredClone(entry.args[0])),entry.expected);\n});\n`;
  files["server/mission-router.js"] =
    `import express from 'express';\nconst cases=${JSON.stringify(manifest)};\nexport const missions=express.Router();\nmissions.post('/run',async(request,response)=>{\n  const entry=cases.find(row=>row.id===request.body?.id);\n  if(!entry)return response.status(404).json({error:'Unknown practice mission'});\n  try {\n    const {default:solve}=await import('../'+entry.file);\n    const output=solve(structuredClone(request.body.input));\n    response.json({output});\n  } catch(error) {response.status(422).json({error:error.message});}\n});\n`;
  files["server/app.js"] =
    "import {missions} from './mission-router.js';\n" + files["server/app.js"];
  // The private runner exposes a fixed catalogue, never an arbitrary module path.
  files["server/app.js"] = files["server/app.js"].replace(
    /(app\.use\(express\.json[^\n]*\n)/,
    "$1  app.use('/api/mission', missions);\n",
  );
  files["public/index.html"] = files["public/index.html"].replace(
    "</body>",
    `<section class="container py-4" aria-label="Individual investigation"><h2 id="mission-title">Your investigation</h2><p id="mission-goal"></p><pre id="mission-input"></pre><button type="button" id="mission-run">Try the scenario</button><output id="mission-output" aria-live="polite"></output></section><script type="module" src="/mission-client.js"></script></body>`,
  );
  files["public/mission-client.js"] =
    `const mission=await fetch('/assignment.json').then(r=>r.json());\ndocument.querySelector('#mission-title').textContent=mission.title;\ndocument.querySelector('#mission-goal').textContent=mission.goal;\ndocument.querySelector('#mission-input').textContent='Try: '+JSON.stringify(mission.args[0],null,2);\nconst button=document.querySelector('#mission-run'),output=document.querySelector('#mission-output');\nbutton.addEventListener('click',async()=>{\n  button.disabled=true;\n  try {\n    let value;\n    if(mission.role==='FRONTEND'){const {default:solve}=await import('/'+mission.file.replace(/^public\\//,''));value=solve(structuredClone(mission.args[0]));}\n    else {const response=await fetch('/api/mission/run',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:mission.id,input:mission.args[0]})});const body=await response.json();if(!response.ok)throw Error(body.error);value=body.output;}\n    output.textContent=JSON.stringify(value,null,2);\n  } catch(error){output.textContent=error.message;}\n  finally{button.disabled=false;}\n});\n`;
  files["README.md"] +=
    `\n## Individual investigations\nAll crew members share this codebase. Each private copy has a different assigned objective.\nRun npm test for the full regression suite. Use Try the scenario to observe the assigned behaviour.\nEvery member completes five objectives per level, rotating responsibility after each pair across both levels.\n`;
  return { ...base, files, task: { ...task, file: path(task) } };
}

export function individualFaults(work, reference) {
  if (isLearningFoundation(work.assignmentVersion))
    return learningFaults(work, reference);
  const lines = reference.files[reference.task.file].split("\n");
  const candidates = lines.flatMap((line, index) =>
    line.startsWith("  ") && line.trim() ? [index] : [],
  );
  // Stable shuffle, not a positional marker. Adjacent statements have blank lines.
  const digest = createHash("sha256")
    .update(`${work.seed}:${reference.task.id}`)
    .digest();
  const selected = [...candidates]
    .sort(
      (a, b) => digest[a % digest.length] - digest[b % digest.length] || a - b,
    )
    .slice(0, work.level === 1 ? 2 : 3);
  if (selected.length !== (work.level === 1 ? 2 : 3))
    throw Error("Assignment needs more executable statements.");
  return selected.map((index) => ({ path: reference.task.file, index }));
}
export const isIndividual = (work) =>
  isPrivateFoundation(work.assignmentVersion);
