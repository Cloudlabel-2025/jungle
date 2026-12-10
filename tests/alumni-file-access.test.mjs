import test from "node:test";
import assert from "node:assert/strict";
import { alumniAssignments, alumniBrief } from "../lib/alumni-curriculum.js";
import { alumniStarter } from "../lib/alumni-starter.js";
import { alumniProjectFileAccess, assertAlumniProjectSave } from "../lib/alumni-file-access.js";
import { canEditProjectFile, projectFileGrant, projectFilePresentation, blockedProjectPaths, permittedProjectDraft } from "../lib/alumni-file-rules.js";

function fixture(size = 5) {
  const members = Array.from({ length: size }, (_, i) => ({ _id: `p${i}`, name: `Player ${i}` }));
  const works = alumniAssignments("team", members.map(m => m._id)).map(work => ({ ...work, state: "WORKING" }));
  const actor = { ...members[0], role: "GAMER" };
  return { members, works, actor, files: alumniStarter() };
}

test("all roster sizes have one owner per contribution and shared entry file, with private supporting locations", () => {
  for (const size of [1, 2, 3, 4, 5]) {
    const { members, works, files } = fixture(size);
    const accesses = members.map(m => alumniProjectFileAccess(works, members, { ...m, role: "GAMER" }, [3]));
    for (const work of works) {
      const brief = alumniBrief(work);
      assert.ok(brief.fileAccess.files.includes(brief.artifacts[0]));
      assert.match(brief.requirements.at(-1), /read-only/);
    }
    for (const path of Object.keys(files)) {
      const allowed = accesses.filter(access => canEditProjectFile(access, path));
      const assigned=accesses.some(access=>projectFileGrant(access,path));
      assert.equal(allowed.length, assigned ? 1 : 0, path);
    }
    const task = works[0];
    const own = accesses[0];
    for (const path of [`src/support/${task.assignmentId}/styles.css`, `server/support/${task.assignmentId}/validation.js`, `tests/${task.assignmentId}.edge.test.js`]) {
      assert.equal(canEditProjectFile(own, path), true, path);
      for (const access of accesses.slice(1)) assert.equal(canEditProjectFile(access, path), false);
    }
    for (const path of ["src/support/onboarding-1/../onboarding-6/x.js", "/src/App.jsx", "src/support/onboarding-1-other/x.js", "tests/onboarding-1.not-a-test.js"]) {
      assert.equal(canEditProjectFile(own, path), false, path);
    }
  }
});

test("server rejects mixed saves, teammate modifications, deletion, rename and unassigned files atomically", () => {
  const { members, works, actor, files } = fixture();
  const access = alumniProjectFileAccess(works, members, actor, [3]);
  const own = alumniBrief(works[0]).artifacts[0];
  const other = alumniBrief(works[5]).artifacts[0];
  const valid = { ...files, [own]: "my new implementation" };
  assert.doesNotThrow(() => assertAlumniProjectSave(access, files, valid));
  const deleted = { ...valid }; delete deleted[other];
  for (const changed of [
    { ...valid, [other]: "forged teammate source" }, deleted,
    { ...deleted, "src/support/onboarding-1/stolen.js": files[other] },
    { ...valid, "src/unassigned.js": "not assigned" },
    { ...valid, "course-tests/onboarding.test.js": "bypassed" },
  ]) {
    assert.throws(() => assertAlumniProjectSave(access, files, changed), e => e.status === 403 && /No changes were saved/.test(e.message));
    assert.deepEqual(files, alumniStarter(), "the validation never mutates saved source");
  }
  const merged = permittedProjectDraft(access, files, { ...valid, [other]: "old unauthorized draft" });
  assert.equal(merged[own], valid[own]); assert.equal(merged[other], files[other]);
  assert.deepEqual(blockedProjectPaths(access, files, merged), []);
});

test("review and acceptance lock files, returns reopen them, and handoffs revoke the original owner's access", () => {
  const { members, works, actor } = fixture();
  const work = works[0], path = alumniBrief(work).artifacts[0];
  const allowed = who => canEditProjectFile(alumniProjectFileAccess(works, members, who, [3]), path);
  for (const state of ["REVIEW", "ACCEPTED"]) { work.state = state; assert.equal(allowed(actor), false); }
  work.state = "WORKING"; assert.equal(allowed(actor), true);
  work.membershipPaused = true; assert.equal(allowed(actor), false);
  delete work.membershipPaused;
  work.userId = members[1]._id;
  assert.equal(allowed(actor), false);
  assert.equal(allowed({ ...members[1], role: "GAMER" }), true);
  assert.equal(projectFileGrant(alumniProjectFileAccess(works, members, actor, [3]), path).ownerName, members[1].name);
  assert.equal(canEditProjectFile(alumniProjectFileAccess(works, members, { ...members[1], role: "CENTRE_COMMAND" }, [3]), path), false);
  assert.equal(canEditProjectFile(alumniProjectFileAccess(works, members, { ...members[1], role: "GAMER" }, []), path), false);
});

test("archived work cannot grant access and only the latest retry may own a checkpoint", () => {
  const { members, works, actor } = fixture();
  const work = works[0], path = alumniBrief(work).artifacts[0];
  works.push({ ...work, _id: "retry", retryAttempt: 1, state: "REVIEW" });
  assert.equal(canEditProjectFile(alumniProjectFileAccess(works, members, actor, [3]), path), false);
  works.at(-1).archivedAt = new Date();
  assert.equal(canEditProjectFile(alumniProjectFileAccess(works, members, actor, [3]), path), true);
  work.archivedAt = new Date();
  assert.equal(canEditProjectFile(alumniProjectFileAccess(works, members, actor, [3]), path), false);
});

test("current-level ownership takes precedence over shared paths in another level", () => {
  const {members,works,actor}=fixture();
  works.push(...alumniAssignments('team',members.map(m=>m._id),4).map(w=>({...w,state:'WORKING'})));
  const owner=members.find(m=>m._id===works.find(w=>w.assignmentId==='onboarding-5').userId);
  const access=alumniProjectFileAccess(works,members,{...owner,role:'GAMER'},[3,4],3);
  assert.equal(projectFileGrant(access,'src/App.jsx').level,3);
  assert.equal(canEditProjectFile(access,'src/App.jsx'),true);
  assert.equal(projectFilePresentation(access,'src/App.jsx',3,owner._id).outside,false);
  assert.equal(projectFilePresentation(access,'course/level.json',3,actor._id).outside,true);
  const current=projectFileGrant(access,'src/pages/Register.jsx');
  assert.equal(current.taskNumber,1);
  assert.equal(projectFilePresentation(access,'src/pages/Register.jsx',3,actor._id).taskNumber,1);
});
