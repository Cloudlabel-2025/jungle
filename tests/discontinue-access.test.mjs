import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {pathToFileURL} from "node:url";
import {resolve} from "node:path";
import mongoose from "mongoose";
import {models,connect} from "../lib/db.js";
import {pilotFixture} from "./academy-fixture.mjs";
import {teamMembershipChange} from "../lib/team-membership.js";
import {signToken} from "../lib/session-token.js";

// Exercise the actual session validator with only Next's request-cookie adapter
// replaced. Database access, signed tokens and account-version checks are real.
async function sessionValidator() {
  let source=await readFile("lib/auth.js","utf8");
  source=source.replace('import { cookies } from "next/headers";',
    'const cookies=async()=>({get:()=>({value:globalThis.__discontinueAccessCookie}),set:(_name,value)=>{globalThis.__discontinueAccessCookie=value;}});');
  source=source.replace(/from "(\.\/[^\"]+)"/g,(_match,path)=>`from ${JSON.stringify(pathToFileURL(resolve("lib",path)).href)}`);
  return import("data:text/javascript;base64,"+Buffer.from(source).toString("base64"));
}

test("Discontinue rejects existing sessions, preserves progress, and never revives old cookies after reactivation",{skip:!process.env.TEST_MONGODB_URI,timeout:120000},async()=>{
  const uri=new URL(process.env.TEST_MONGODB_URI);uri.pathname=`/discontinue_access_${Date.now()}`;process.env.MONGODB_URI=uri.toString();await connect();
  try {
    const {gamers,cc,teams}=await pilotFixture(1);const player=gamers[0];
    await models.User.updateOne({_id:player._id},{$set:{rewardVersion:2,xp:321,trophies:17}});
    const {currentUser,setSession}=await sessionValidator();
    const oldCookie=signToken(player._id,null,1);globalThis.__discontinueAccessCookie=oldCookie;
    assert.equal((await currentUser())._id,player._id);
    const request={teamId:teams[0].id,userId:player._id,action:"DISCONTINUE",reason:"Account access and team handoff test",preview:true};
    const preview=await teamMembershipChange(cc,request);
    assert.equal((await currentUser())._id,player._id,"Preview has no account side effects");
    await teamMembershipChange(cc,{...request,preview:false,token:preview.token});
    const disabled=await models.User.findById(player._id).lean();
    assert.equal(disabled.active,false);assert.equal(disabled.authVersion,2);
    assert.equal(disabled.xp,321);assert.equal(disabled.trophies,17);assert.equal(disabled.teamId,undefined);
    assert.equal(await currentUser(),null,"A previously authenticated account is denied immediately");
    await assert.rejects(setSession(player._id,1),error=>error.status===401,"An in-flight sign-in must not issue a cookie for a discontinued account");
    assert.equal(globalThis.__discontinueAccessCookie,oldCookie);
    const restore={...request,action:"RESTORE"};
    await assert.rejects(teamMembershipChange(cc,restore),/Activate this college account/);
    await models.User.updateOne({_id:player._id},{$set:{active:true}});
    assert.equal(await currentUser(),null,"Reactivation must not revive an older cookie");
    await assert.rejects(setSession(player._id,1),error=>error.status===401,"A stale login request cannot use a newer account version after reactivation");
    const restoration=await teamMembershipChange(cc,restore);
    await teamMembershipChange(cc,{...restore,preview:false,token:restoration.token});
    assert.equal(await currentUser(),null,"Restoring membership must not revive an older cookie");
    await setSession(player._id,disabled.authVersion);
    assert.equal((await currentUser())._id,player._id,"A fresh sign-in can work after explicit reactivation");

    const legacy=gamers[1];await models.User.updateOne({_id:legacy._id},{$unset:{authVersion:1},$set:{rewardVersion:2}});
    globalThis.__discontinueAccessCookie=signToken(legacy._id);
    assert.equal((await currentUser())._id,legacy._id);
    const legacyRequest={...request,userId:legacy._id};const legacyPreview=await teamMembershipChange(cc,legacyRequest);
    await teamMembershipChange(cc,{...legacyRequest,preview:false,token:legacyPreview.token});
    assert.equal((await models.User.findById(legacy._id)).authVersion,2,"Legacy versionless cookies are invalidated too");
    await models.User.updateOne({_id:legacy._id},{$set:{active:true}});
    assert.equal(await currentUser(),null);
  } finally {
    delete globalThis.__discontinueAccessCookie;
    await mongoose.connection.dropDatabase();await mongoose.disconnect();globalThis.__codewildMongo=null;
  }
});
