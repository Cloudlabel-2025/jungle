import test from "node:test";
import assert from "node:assert/strict";
import {publicFoundation,foundationReference,foundationFiles} from "../lib/academy-foundation-project.js";
import {foundationFileGroup,foundationHintFiles,foundationWalkthrough} from "../lib/foundation-guide.js";
import {cleanRuntimeLog,runtimeTestSummary} from "../lib/foundation-runtime-status.js";

test("file hints identify the originally broken files without exposing missing lines or solved source",()=>{
  for(const missionRole of ["FRONTEND","BACKEND","DATABASE"]){
    const work={originalUserId:"fictional",seed:"guide",level:1,slot:0,taskIndex:0,missionRole};
    const publicTask=publicFoundation(work),reference=foundationReference(work),initial=foundationFiles(work);
    const changed=Object.keys(initial).filter(path=>initial[path]!==reference.files[path]);
    assert.deepEqual([...publicTask.affectedFiles].sort(),changed.sort());
    assert.equal(publicTask.output.route,`/api/${reference.route}`);
    assert.equal(publicTask.gaps,undefined);assert.equal(publicTask.expected,undefined);
    const repaired=publicFoundation({...work,projectFiles:reference.files});
    assert.deepEqual(repaired.affectedFiles,publicTask.affectedFiles,"Original clues stay stable after editing");
    assert.deepEqual(foundationHintFiles({puzzle:publicTask},{checks:[{passed:false,errors:[{file:"../../bad"},{file:"server/index.js"}]}]}),[...new Set([...publicTask.affectedFiles,"server/index.js"])]);
  }
  assert.equal(foundationFileGroup("public/app.js"),"Frontend");
  assert.equal(foundationWalkthrough.length,5);
});

test("runtime summary uses real test totals and removes terminal formatting",()=>{
  const log=cleanRuntimeLog("\u001b[32m# tests 6\u001b[0m\r\n# pass 5\n# fail 1\n");
  assert.ok(!log.includes("\u001b"));
  assert.deepEqual(runtimeTestSummary(log),{total:6,passed:5,failed:1});
  assert.deepEqual(runtimeTestSummary("Starting app…"),{total:0,passed:0,failed:0});
});
