// Runtime-only harness repairs. Never persist these copies as assessed files.
const markupCases = {
  "semantic-camp": "public/missions/frontend/semantic-camp.html",
  "bootstrap-cards": "public/missions/frontend/bootstrap-cards.html",
  "camp-layout": "public/missions/frontend/camp-layout.css",
};
export function needsRuntimeMarkup(files) {
  const source = files["test/learning.test.js"] || "";
  return Object.keys(markupCases).some(id => source.includes(`test("${id}:`));
}
const httpHelper = `
async function runtimeFetch(url, options={}) {
  try { return await fetch(url, {...options, signal:AbortSignal.timeout(4000)}); }
  catch(error) {
    if(error.name==='TimeoutError'||error.name==='AbortError')
      throw Error('No HTTP response within 4 seconds for '+url+'. Check that every route sends a response or calls next(). A return on its own line exits before res.status(...).json(...).');
    throw error;
  }
}
`;
const testHelper = `
const test=(name,options,fn)=>typeof options==='function'
  ? runtimeTest(name,{timeout:8000},options)
  : runtimeTest(name,{timeout:8000,...options},fn);
`;
export function foundationRuntimeFiles(files, { markupSource, contract, checkerSource } = {}) {
  if (contract) {
    if (!checkerSource) throw Error("Runtime check tools could not load. Refresh Code Lab and try again.");
    const pkg = JSON.parse(files["package.json"]);
    // Runtime-only tools and fixtures never enter the assessed project snapshot.
    pkg.dependencies = { ...pkg.dependencies, "quickjs-emscripten": "0.32.0" };
    pkg.scripts = { ...pkg.scripts, test: "node --test .vow-runtime/check.test.mjs" };
    return {
      ...files,
      "package.json": JSON.stringify(pkg, null, 2),
      ".vow-runtime/checker.mjs": checkerSource,
      ".vow-runtime/snapshot.json": JSON.stringify({ contract, files }),
      ".vow-runtime/check.test.mjs": `import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
let checkRuntimeContract;
try { ({checkRuntimeContract}=await import('./checker.mjs')); }
catch(error) { console.error('VOW_RUNTIME_UNAVAILABLE: '+error.message); throw error; }
const {contract,files}=JSON.parse(await readFile(new URL('./snapshot.json',import.meta.url),'utf8'));
const errors=checkRuntimeContract(contract,files);
for(const [file,rule] of Object.entries(contract.files)) {
  test((rule.behavior?.task.title||'Shared project integrity')+' · '+file,()=>{
    const failures=errors.filter(error=>error.file===file||error.file==='Project files');
    assert.equal(failures.length,0,failures.map(error=>error.file+' — '+error.field+'\\nFound: '+(error.found||'Contract mismatch')+'\\nExpected: '+error.expected+(error.fix?'\\nFix: '+error.fix:'')).join('\\n\\n')+(failures.length&&rule.requirements?'\\nRequirements: '+rule.requirements.join(' '):''));
  });
}
`,
    };
  }
  const output = { ...files };
  for (const path of Object.keys(files).filter(path => /^test\/.*\.test\.js$/.test(path))) {
    let source = files[path];
    if (!/^import test(?=,|\s+from)/m.test(source)) continue;
    source = source.replace(/^import test(?=,|\s+from)/m, "import runtimeTest");
    source = testHelper + source;
    if (["test/contracts.test.js", "test/learning.test.js"].includes(path)) {
      source = httpHelper + source.replace(/\bfetch\(/g, "runtimeFetch(");
      source = source.replace(
        "after(async()=>{if(server)await new Promise(done=>server.close(done));});",
        "after(async()=>{if(server){server.closeAllConnections?.();await new Promise(done=>server.close(done));}});",
      );
    }
    if (path === "test/learning.test.js") {
      for (const [id, file] of Object.entries(markupCases)) {
        const pattern = new RegExp(`test\\(("${id}:[^\\n]*?"),async\\(\\)=>\\{[^\\n]*\\}\\);`);
        source = source.replace(pattern, (_match, name) =>
          `test(${name},async()=>{const source=await readFile(${JSON.stringify(file)},'utf8');const {htmlChecks,cssChecks}=await import('../.vow-runtime/markup.mjs');const checks=${id === "camp-layout" ? "cssChecks(source)" : `htmlChecks({id:${JSON.stringify(id)}},source)`};for(const check of checks)assert.ok(check.ok,check.expected);});`,
        );
      }
      // A form handler need not return its listener; the DOM invokes the
      // registered callback. Match the official behaviour rather than spelling.
      source = source.replace("const form={addEventListener(){}},input={value:'  Crew  '},output={};let stopped=false;solve({form,input,output})({preventDefault(){stopped=true;}});",
        "let listener;const form={addEventListener(name,fn){if(name==='submit')listener=fn;}},input={value:'  Crew  '},output={};let stopped=false;solve({form,input,output});assert.equal(typeof listener,'function','Register a submit listener');await listener({preventDefault(){stopped=true;}});");
      if (source.includes("express-middleware:"))
        source += `\ntest('express-middleware: owner header reaches the protected route',async()=>{const response=await runtimeFetch(root+'/api/mission/express-middleware/case',{headers:{'x-owner-id':'crew-a'}});assert.equal(response.status,200,'A supplied x-owner-id must pass the middleware');assert.deepEqual(await response.json(),{ok:true});});\n`;
    }
    output[path] = source;
  }
  if (needsRuntimeMarkup(files)) {
    if (!markupSource) throw Error("Runtime check tools could not load. Refresh Code Lab and try again; Check solution remains available.");
    output[".vow-runtime/markup.mjs"] = markupSource;
  }
  return output;
}

export function runtimeSourceWarnings(files) {
  return Object.entries(files).flatMap(([path, source]) => {
    if (!/\.[cm]?jsx?$/.test(path) || !/\breturn[ \t]*(?:\/\/[^\n]*)?\r?\n[ \t]*(?:res|response)\s*\.\s*(?:status|json|send|end)\s*\(/.test(source)) return [];
    return [`${path}: return is on a separate line from the response. JavaScript exits at that return; keep the response expression on the same line or inside return (...).`];
  });
}
