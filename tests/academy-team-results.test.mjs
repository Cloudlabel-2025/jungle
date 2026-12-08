import test from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { academyLevelResult } from "../lib/academy-results.js";

const bundle = await build({
  entryPoints: ["components/AcademyTeamResults.js"],
  bundle: true,
  packages: "external",
  platform: "node",
  format: "cjs",
  write: false,
  alias: { "@": resolve(".") },
  loader: { ".js": "jsx" },
  jsx: "automatic",
});
const mod = { exports: {} };
new Function("require", "module", "exports", bundle.outputFiles[0].text)(
  createRequire(import.meta.url),
  mod,
  mod.exports,
);
const Results = mod.exports.default;
function fixture() {
  const members = ["Premothan", "Abinesh", "Surjith", "Stephen"].map(
    (name, i) => ({ _id: `p${i}`, name }),
  );
  const works = members.flatMap((p, i) =>
    Array.from({ length: i === 0 ? 7 : 6 }, (_, n) => ({
      _id: `${p._id}-${n}`,
      userId: p._id,
      level: 2,
      core: true,
      expectedCoreTasks: 25,
      state: "ACCEPTED",
      staffApprovalRequired: true,
      levelReview: { decision: "ACCEPT", stars: i === 0 ? 3 : 2 },
    })),
  );
  return { members, works, team: { name: "Wild crew 1" } };
}
const render = (data, override = {}) =>
  renderToStaticMarkup(
    React.createElement(Results, {
      data,
      userId: "p0",
      level: {
        number: 2,
        tasksPerTeam: 25,
        ...academyLevelResult(data.works, 2),
        ...override,
      },
    }),
  );
test("player results keep individual grades separate while 57 of 75 team points earn three team stars", () => {
  const data = fixture(),
    before = JSON.stringify(data),
    html = render(data);
  assert.match(html, /Look what you achieved together/);
  assert.match(html, /25\/25 team tasks completed/);
  assert.equal((html.match(/aria-label="2 of 3 stars"/g) || []).length, 4); // Three players plus the two-star band.
  assert.equal((html.match(/aria-label="3 of 3 stars"/g) || []).length, 3); // Player, team and three-star band.
  assert.equal((html.match(/overall stars/g) || []).length, 4);
  for (const p of data.members) assert.ok(html.includes(p.name));
  assert.match(html, /first completion/);
  assert.match(html, /57\/75 team points/);
  assert.match(html, /51–75 points/);
  assert.match(html, /is-you/);
  assert.doesNotMatch(html, /<dialog|<select|<details|type="checkbox"/);
  assert.equal(JSON.stringify(data), before);
});
test("unreviewed players and a pending team never appear to have earned zero or final team stars", () => {
  const data = fixture();
  data.works
    .filter((w) => w.userId === "p1")
    .forEach((w) => delete w.levelReview);
  data.works.find((w) => w.userId === "p2").state = "WORKING";
  const html = render(data);
  assert.match(html, /Not awarded yet/);
  assert.match(html, /Awaiting CC\/MC stars/);
  assert.match(html, /Adventure in progress/);
  assert.doesNotMatch(
    html,
    /0\/3 overall stars|Look what you achieved together/,
  );
  assert.doesNotMatch(html, /\d+\/75 team points|aria-current="true"/);
  assert.equal((html.match(/overall stars/g) || []).length, 2);
});
test("archived work and retries do not inflate completion counts or repeat a player's initial grade", () => {
  const data = fixture();
  data.works[data.works.length - 1].userId = "former";
  data.works.push(
    { ...data.works[0], _id: "retry", retryAttempt: 1, state: "WORKING" },
    { ...data.works[0], _id: "old", archivedAt: new Date() },
  );
  data.formerContributors = [
    { id: "former", name: "Shakil", level: 2, completed: 1 },
  ];
  const html = render(data);
  assert.match(html, /25\/25 team tasks completed/);
  assert.equal((html.match(/overall stars/g) || []).length, 4);
  assert.match(html, /Shakil/);
  assert.match(html, /retained for your team/);
  assert.equal((html.match(/crew-result-player /g) || []).length, 4);
});

test("Level 1 explains CHC's 57-point three-star result without changing personal grades or Shakil's retained credit",()=>{
  const data=fixture();
  data.works=data.members.flatMap((p,i)=>Array.from({length:6},(_,n)=>({_id:`l1-${p._id}-${n}`,userId:p._id,level:1,core:true,expectedCoreTasks:25,state:"ACCEPTED",staffApprovalRequired:true,levelReview:{decision:"ACCEPT",stars:i===0?3:2}})));
  data.works.push({_id:"retained",userId:"former",level:1,core:true,expectedCoreTasks:25,state:"ACCEPTED",review:{decision:"ACCEPT",stars:3}});
  data.formerContributors=[{id:"former",name:"Shakil",level:1,completed:1}];
  const level={number:1,tasksPerTeam:25,...academyLevelResult(data.works,1)};
  const html=renderToStaticMarkup(React.createElement(Results,{data,level,userId:"p0"}));
  assert.equal(level.stars,3);
  assert.match(html,/57\/75 team points/);
  assert.match(html,/How your stars were earned/);
  assert.match(html,/18 \+ 12 \+ 12 \+ 12 \+ 3/);
  assert.match(html,/57\/75 points → 3 team stars/);
  assert.match(html,/6 tasks × 3/);
  assert.match(html,/6 tasks × 2/);
  assert.match(html,/1 task × 3/);
  assert.match(html,/Retained completed contribution/);
  assert.match(html,/what you learnt/);
  assert.match(html,/Meets the essentials/);
  assert.match(html,/Thorough work and understanding/);
  assert.equal((html.match(/overall stars/g)||[]).length,4);
});
