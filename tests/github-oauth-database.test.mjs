import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import {connect,models} from '../lib/db.js';
import {pilotFixture} from './academy-fixture.mjs';
import {githubFixture} from './github-fixture.mjs';
import {startGithub,finishGithub,githubStatus,githubConnectionId} from '../lib/github-store.js';
import {openGithub} from '../lib/github-crypto.js';
test('GitHub OAuth uses session-bound single-use state and PKCE, stores encrypted credentials and excludes players',{skip:!process.env.TEST_MONGODB_URI,timeout:120000},async t=>{
 const uri=new URL(process.env.TEST_MONGODB_URI);uri.pathname=`github_oauth_${Date.now()}`;process.env.MONGODB_URI=uri.toString();await connect();
 const previous=Object.fromEntries(['GITHUB_CLIENT_ID','GITHUB_CLIENT_SECRET','GITHUB_CALLBACK_URL'].map(k=>[k,process.env[k]]));Object.assign(process.env,{GITHUB_CLIENT_ID:'test-client',GITHUB_CLIENT_SECRET:'test-client-secret',GITHUB_CALLBACK_URL:'https://app.example/api/github/callback'});
 t.after(()=>{for(const[k,v]of Object.entries(previous))if(v===undefined)delete process.env[k];else process.env[k]=v;});
 try{
  const {cc,mc,gamers}=await pilotFixture(1);await githubFixture(t,[cc]);
  await assert.rejects(startGithub(gamers[0],{origin:'https://app.example',binding:'player-session'}),e=>e.status===403);
  const start=await startGithub(cc,{origin:'https://college.example',binding:'cc-session'}),authorize=new URL(start.authorizationUrl);
  assert.equal(authorize.searchParams.get('code_challenge_method'),'S256');assert.equal(authorize.searchParams.get('redirect_uri'),'https://app.example/api/github/callback');
  let exchanged=0;const fetch=async(url,init)=>{if(url==='https://github.com/login/oauth/access_token'){exchanged++;assert.ok(init.body.get('code_verifier'));assert.equal(init.body.get('client_secret'),'test-client-secret');return{ok:true,json:async()=>({access_token:`github-test-token-${cc._id}`})};}return globalThis.fetch(url,init);};
  await assert.rejects(finishGithub(cc,{code:'code',state:start.state,binding:'wrong-session'},{fetch}),e=>e.status===400);
  await assert.rejects(finishGithub(mc,{code:'code',state:start.state,binding:'cc-session'},{fetch}),e=>e.status===400);
  const completed=await finishGithub(cc,{code:'code',state:start.state,binding:'cc-session'},{fetch});assert.equal(completed.connected,true);assert.equal(completed.email,'college-git@example.edu');assert.equal(exchanged,1);
  await assert.rejects(finishGithub(cc,{code:'code',state:start.state,binding:'cc-session'},{fetch}),e=>e.status===400);assert.equal(exchanged,1);
  const publicRow=await models.GitHubConnection.findById(githubConnectionId(cc)).lean();assert.equal(publicRow.encryptedToken,undefined);
  const privateRow=await models.GitHubConnection.findById(githubConnectionId(cc)).select('+encryptedToken').lean();assert.equal(openGithub(privateRow.encryptedToken),`github-test-token-${cc._id}`);
  const status=await githubStatus(cc);assert.equal(status.email,'college-git@example.edu');assert.equal(status.encryptedToken,undefined);
 }finally{await mongoose.connection.dropDatabase();await mongoose.disconnect();}
});
