import test from "node:test";
import assert from "node:assert/strict";
import {
  academyWorkHref,
  requestedAcademyWork,
  projectTaskPosition,
} from "../lib/academy-workspace.js";
test("smaller teams number multiple project features personally and keep retry attempts separate", () => {
  const first = {_id:"notes",enrollmentId:"crew",userId:"me",level:3,slot:1};
  const second = {...first,_id:"events",slot:4};
  const rows = [second,{...first,_id:"someone-else",userId:"other"},first];
  assert.deepEqual(projectTaskPosition(first,rows),{taskNumber:1,taskCount:2});
  assert.deepEqual(projectTaskPosition(second,rows),{taskNumber:2,taskCount:2});
  const retry={...second,_id:"retry",retryAttempt:1};
  assert.deepEqual(projectTaskPosition(retry,[...rows,retry]),{taskNumber:1,taskCount:1});
});
import { build } from "esbuild";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createRequire } from "node:module";
import { resolve } from "node:path";

async function load() {
  const out = await build({
    entryPoints: ["components/AcademyObjectivesHub.js"],
    bundle: true,
    packages: "external",
    platform: "node",
    format: "cjs",
    write: false,
    alias: { "@": resolve(".") },
    loader: { ".js": "jsx" },
    jsx: "automatic",
  });
  const mod = { exports: {} },
    require = createRequire(import.meta.url);
  new Function("require", "module", "exports", out.outputFiles[0].text)(
    require,
    mod,
    mod.exports,
  );
  return mod.exports.default;
}

test("six completed personal tasks show one overall two-star grade and keep a former teammate's work out of the list",async()=>{
  const Hub=await load();
  const members=Array.from({length:4},(_,i)=>({_id:`p${i}`,name:`Player ${i}`}));
  const works=members.flatMap(p=>Array.from({length:6},(_,i)=>({
    _id:`${p._id}-${i}`,userId:p._id,level:1,taskNumber:i+1,state:"ACCEPTED",
    feature:`Personal feature ${i+1}`,staffApprovalRequired:true,levelReview:{decision:"ACCEPT",stars:2},
  })));
  works.push({_id:"former",userId:"departed",level:1,taskNumber:1,state:"ACCEPTED",canWork:true,feature:"FORMER_TASK_MUST_NOT_APPEAR",stars:3});
  const level={number:1,tasksPerTeam:25,name:"Camp",skills:"Full stack",criteria:[],complete:true,unlocked:true,stars:3,starPoints:51,maxStarPoints:75};
  const html=renderToStaticMarkup(React.createElement(Hub,{data:{members,works,levels:[level]},user:{_id:"p0"},level,selected:1,run(){}}));
  assert.match(html,/2\/3 overall stars across all 6 tasks/);
  assert.match(html,/3\/3 team stars · 51\/75 points/);
  assert.match(html,/Your Level 1/);
  assert.equal((html.match(/aria-label="2 of 3 stars"/g)||[]).length,1);
  assert.doesNotMatch(html,/earned stars|FORMER_TASK_MUST_NOT_APPEAR|three players receive/);
  assert.match(html,/Assigned split: 6, 6, 6, 6/);
  assert.match(html,/1 completed task is retained/);
  assert.equal((html.match(/workId=p0-/g)||[]).length,1);
});

test("unassigned alumni module previews render safely and do not offer an unreleased play action", async()=>{
  const Hub=await load();
  const level={number:4,name:"Profiles and directory",mission:"Extend the portal",skills:"Full stack",criteria:["Planned module: requirements coming next"],released:false,unlocked:false};
  const html=renderToStaticMarkup(React.createElement(Hub,{data:{levels:[level],works:[],members:[],enrolled:true},user:{_id:"me"},level,selected:4,onHistory(){},run(){}}));
  assert.match(html,/Planned module/);
  assert.doesNotMatch(html,/Open Code Lab|workId=|Saved history/);
});

test("returned submissions show the correction reason instead of looking like never-submitted work",async()=>{
 const Hub=await load();
 const level={number:1,name:"Camp",skills:"HTML",criteria:[],unlocked:true};
 const work={_id:"returned",userId:"me",level:1,taskNumber:1,state:"WORKING",feature:"Camp screen",review:{decision:"RETURN",reason:"Please review the accessible labels."},evidence:{explanation:"I learnt how to build and validate an accessible form."}};
 const html=renderToStaticMarkup(React.createElement(Hub,{data:{levels:[level],works:[work],members:[]},user:{_id:"me"},level,selected:1,run(){}}));
 assert.match(html,/Returned for corrections/);
 assert.match(html,/CC\/MC returned this task/);
 assert.match(html,/Please review the accessible labels/);
 assert.match(html,/previous submission is saved/);
});
test("workspace links identify the exact transferred task and retry, and reject another owner, level or archived work", () => {
  const work = {
    _id: "saved:transferred:retry:2",
    level: 2,
    userId: "me",
    retryAttempt: 2,
  };
  const url = new URL(academyWorkHref(work), "http://local");
  assert.equal(url.searchParams.get("workId"), work._id);
  assert.equal(url.searchParams.get("level"), "2");
  assert.equal(requestedAcademyWork([work], work._id, 2, "me"), work);
  assert.equal(requestedAcademyWork([work], work._id, 1, "me"), null);
  assert.equal(requestedAcademyWork([work], work._id, 2, "other"), null);
  assert.equal(
    requestedAcademyWork(
      [{ ...work, archivedAt: new Date() }],
      work._id,
      2,
      "me",
    ),
    null,
  );
});
test("all ten levels present mission requirements in Objectives and open only the chosen saved work", async () => {
  const Hub = await load();
  for (let selected = 1; selected <= 10; selected++) {
    const work = {
      _id: `work-${selected}`,
      level: selected,
      userId: "me",
      taskNumber: 6,
      kind: selected <= 2 ? "FOUNDATION" : "BUILD",
      state: "WORKING",
      canWork: true,
      feature: "Notes",
      featureGoal: "Build owner-scoped notes",
      puzzle:
        selected <= 2
          ? {
              title: "Arrival button · Task 6",
              goal: "Wire the arrival button",
              requirements: ["Call preventDefault before updating the message"],
              output: { input: { name: "Maya" }, expected: "Welcome Maya" },
              files: { "private.js": "DO_NOT_RENDER_SOURCE" },
            }
          : undefined,
    };
    const levels = Array.from({ length: 10 }, (_, i) => ({
      number: i + 1,
      name: `Mission ${i + 1}`,
      mission: "Investigate and build",
      skills: "Full stack",
      unlocked: true,
      criteria: ["Verify the saved code and test evidence"],
    }));
    const html = renderToStaticMarkup(
      React.createElement(Hub, {
        data: { levels, works: [work], members: [], enrolled: true },
        user: { _id: "me" },
        level: levels[selected - 1],
        selected,
        onLevel() {},
        run() {},
      }),
    );
    assert.match(html, /My tasks/);
    assert.match(html, /Task 6/);
    assert.ok(html.includes(`workId=work-${selected}`));
    assert.match(html, /<h4>[^<]+<\/h4><ul><li>/, "mission requirements remain a labelled list regardless of heading copy");
    assert.doesNotMatch(
      html,
      /DO_NOT_RENDER_SOURCE|automatic.*3 stars|all five crew|<details|<select/,
    );
    if (selected <= 2) assert.match(html, /preventDefault/);
    else assert.match(html, /test evidence/);
  }
});
test("a locked task exposes its brief without opening Code Lab", async () => {
  const Hub = await load(),
    level = {
      number: 1,
      name: "Camp",
      mission: "Repair",
      skills: "HTML",
      unlocked: true,
      criteria: [],
    };
  const html = renderToStaticMarkup(
    React.createElement(Hub, {
      data: {
        levels: [level],
        works: [
          {
            _id: "locked",
            level: 1,
            userId: "me",
            locked: true,
            taskNumber: 2,
            state: "WORKING",
            brief: {
              title: "Next task",
              requirements: ["Keep the form accessible"],
            },
          },
        ],
      },
      user: { _id: "me" },
      level,
      selected: 1,
    }),
  );
  assert.match(html, /Keep the form accessible/);
  assert.doesNotMatch(html, /href=.*workId=locked/);
});
