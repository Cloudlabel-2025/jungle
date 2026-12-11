import test from "node:test";
import assert from "node:assert/strict";
import {flightLevelTimer,FLIGHT_TIMER_POLICY,FLIGHT_LEVEL_MINUTES} from "../lib/flight-timing.js";
import {projectRecord,defaultSetup} from "../lib/day-one-rules.js";
import {publicActivity} from "../lib/week-one-program-rules.js";
const now=new Date("2026-11-02T09:00:00Z"),later=n=>new Date(+now+n*60000);
test("new levels get one 30-minute budget shared by either order of missions",()=>{
 const first=flightLevelTimer(now);assert.equal(FLIGHT_LEVEL_MINUTES,30);assert.equal(first.deadline,later(30).toISOString());
 const second=flightLevelTimer(later(12),[{data:first}]);assert.equal(second.deadline,first.deadline);assert.equal(second.levelStartedAt,first.levelStartedAt);
 assert.throws(()=>flightLevelTimer(later(30),[{data:first}]),/Retry Level/);
 const retried=flightLevelTimer(later(32),[]);assert.equal(retried.deadline,later(62).toISOString());assert.equal(retried.timerPolicy,FLIGHT_TIMER_POLICY);
});
test("legacy deadlines and authorised extensions are retained without retroactively shortening an attempt",()=>{
 const old={data:{startedAt:now.toISOString(),deadline:later(90).toISOString(),activity:{durationMinutes:90}}},before=structuredClone(old);
 const continuing=flightLevelTimer(later(20),[old]);assert.equal(continuing.deadline,later(50).toISOString());assert.equal(continuing.timerPolicy,"legacy-level-continuation");assert.deepEqual(old,before);
 const shared=flightLevelTimer(now);const extended=flightLevelTimer(later(20),[{data:{...shared,deadline:later(45).toISOString()}}]);assert.equal(extended.deadline,later(45).toISOString());
});
test("pinned Day 1 record configurations retain their original limit before and after Start",()=>{
 const config={...defaultSetup(),durationMinutes:90};const base={_id:"p",data:{config,submissions:[],ledger:[]}};
 assert.equal(projectRecord(base,"GAMER").config.durationMinutes,90);
 assert.equal(projectRecord(base,"GAMER",undefined,undefined,{completion:true}).config.durationMinutes,30);
 const active={...base,data:{...base.data,startedAt:now.toISOString(),deadline:later(90).toISOString()}};
 assert.equal(projectRecord(active,"GAMER").config.durationMinutes,90);assert.equal(projectRecord(active,"GAMER").deadline,later(90).toISOString());
 const a={id:"D5-F01",day:5,durationMinutes:90};assert.equal(publicActivity(a).durationMinutes,90);assert.equal(publicActivity(a,true).durationMinutes,30);
});
