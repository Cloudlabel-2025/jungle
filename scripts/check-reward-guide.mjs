import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir, writeFile, readFile, readdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import mongoose from 'mongoose';
import { models } from '../lib/db.js';
import { snapshot } from '../lib/snapshot.js';
import { disposableReplica, fixtureEnvironment, questFixture, pause } from './phase-nineteen-fixtures.mjs';
import { protectedHistory } from './realistic-local-fixtures.mjs';
import { qaChrome } from './qa-chrome.mjs';
import { localBuildIdentity } from './local-build-identity.mjs';
const root=resolve(process.argv.find(value=>value.startsWith('--evidence='))?.slice(11)||'artifacts/reward-penalty-guide/browser'),guard=resolve(root,'guard'),base='http://127.0.0.1:3193';
await mkdir(guard,{recursive:true});
const replica=await disposableReplica();let server,browser,page,log='';
const result={passed:false,checks:[],externalChecks:'BLOCKED',syntheticOnly:true,build:await localBuildIdentity()};
const check=(label,ok)=>{assert.ok(ok,label);result.checks.push(label);};
const guideText=()=>page.evaluate("document.querySelector('[aria-label=\"Programme rewards and penalties\"]')?.innerText||''");
async function until(work,label){for(let i=0;i<150;i++){if(await work())return;await pause(150);}throw Error(label);}
async function click(text){
 const position=await page.evaluate(`(()=>{const node=[...document.querySelectorAll('button')].find(node=>node.textContent.trim()===${JSON.stringify(text)});if(!node)return null;node.scrollIntoView({block:'center'});const r=node.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;return {x,y,visible:node.contains(document.elementFromPoint(x,y))};})()`);
 assert.ok(position?.visible,`visible button: ${text}`);
 for(const type of ['mousePressed','mouseReleased'])await page.command('Input.dispatchMouseEvent',{type,x:position.x,y:position.y,button:'left',clickCount:1});await pause(150);
}
async function dismiss(){
 await pause(250);
 if(await page.evaluate("Boolean(document.querySelector('[aria-label=\"Close dialog\"]'))")){
  const p=await page.evaluate("(()=>{const r=document.querySelector('[aria-label=\"Close dialog\"]').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()");
  for(const type of ['mousePressed','mouseReleased'])await page.command('Input.dispatchMouseEvent',{type,...p,button:'left',clickCount:1});await pause(150);
 }
 if(await page.evaluate("[...document.querySelectorAll('button')].some(node=>node.textContent.trim()==='Not now')"))await click('Not now');
}
try{
 const env=fixtureEnvironment(replica,'p19_reward_guide');Object.assign(process.env,env);
 const f=await questFixture(1,{credentials:true});
 for(const actor of [f.gamers[0],f.cc,f.mc])await snapshot(actor);
 const before=JSON.stringify(await protectedHistory());
 server=spawn(process.execPath,['node_modules/next/dist/bin/next','start','--hostname','127.0.0.1','-p','3193'],{windowsHide:true,env:{...env,APP_ORIGIN:base,NODE_OPTIONS:`--import=${pathToFileURL(resolve('scripts/phase-twenty-offline.mjs')).href}`,P20_GUARD_DIRECTORY:guard},stdio:['ignore','pipe','pipe']});
 server.stdout.on('data',bytes=>log+=bytes);server.stderr.on('data',bytes=>log+=bytes);
 await until(async()=>{assert.equal(server.exitCode,null);try{return(await fetch(base+'/api/health')).ok;}catch{return false;}},'owned server ready');
 browser=await qaChrome({executable:'C:/Program Files/Google/Chrome/Application/chrome.exe',profile:resolve(root,'chrome-profile')});
 for(const [actor,path] of [[f.gamers[0],'/gamer/week-one-game-rules'],[f.mc,'/commander/week-one-behaviour'],[f.cc,'/centre-command/week-one-rules-approvals']]){
  const response=await fetch(base+'/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json',Origin:base},body:JSON.stringify({email:actor.email,password:f.password})});assert.equal(response.status,200);
  const cookie=response.headers.getSetCookie().find(value=>value.startsWith('codewild_session=')).split(';')[0].slice('codewild_session='.length);
  page=await browser.page({width:1100,height:800,mobile:false});await page.command('Network.setCookie',{name:'codewild_session',value:cookie,url:base,httpOnly:true,sameSite:'Lax'});
  await page.navigate(base+path);await until(async()=>(await guideText()).includes('Saved reward policy'),'guide renders');await dismiss();
  check(`${actor.role}: current Day 1 version`,(await guideText()).includes('day1-v1.2'));
  check(`${actor.role}: SOD without extra bonus`,(await guideText()).includes('No separate trophy bonus'));
  check(`${actor.role}: public explanation hides private instructions`,!(await guideText()).includes('PRIVATE_PRIZE'));
  check(`${actor.role}: explicit controls without disclosures`,await page.evaluate("!document.querySelector('[aria-label=\"Programme rewards and penalties\"] details, [aria-label=\"Programme rewards and penalties\"] select')"));
  if(actor.role==='GAMER')await page.screenshot(resolve(root,'player-day1-guide.png'));
  await click('Days 2–5');check(`${actor.role}: Week 1 total`,(await guideText()).includes('140 programme trophies'));
  if(actor.role==='GAMER')await page.screenshot(resolve(root,'player-week1-guide.png'));
  await click('Weeks 2–6');check(`${actor.role}: sprint consequences distinguished`,(await guideText()).includes('No automatic trophy or XP'));
  await click('Question Quest');check(`${actor.role}: Week 6 Quest maximum`,(await guideText()).includes('maximum 200 points'));
  await click('Attendance and penalties');check(`${actor.role}: no universal late charge`,(await guideText()).includes('Do not assume a universal'));
  await click('Final awards');check(`${actor.role}: separate optional bonus`,(await guideText()).includes('0–5 separate bonus'));
  await page.screenshot(resolve(root,`${actor.role}-guide.png`));check(`${actor.role}: no browser exceptions`,page.errors.length===0);
 }
 check('guide reads preserve assignments, marks, progress, deadlines and history',JSON.stringify(await protectedHistory())===before);
 result.passed=true;
}catch(error){result.failure={message:error.message};if(page){result.page=await page.evaluate('({url:location.href,text:document.body.innerText.slice(0,5000)})').catch(()=>null);await page.screenshot(resolve(root,'failure.png')).catch(()=>{});}process.exitCode=1;}
finally{
 await browser?.close();if(server&&server.exitCode===null){server.kill();await new Promise(done=>server.once('exit',done));}
 await mongoose.disconnect();await replica.stop();
 const reports=await Promise.all((await readdir(guard)).map(async file=>JSON.parse(await readFile(resolve(guard,file),'utf8'))));
 result.blockedExternalAttempts=reports.reduce((sum,row)=>sum+row.blockedExternalAttempts,0);
 if(result.blockedExternalAttempts){result.passed=false;process.exitCode=1;}
 await writeFile(resolve(root,'result.json'),JSON.stringify(result,null,2));await writeFile(resolve(root,'server.log'),log);
}
console.log(JSON.stringify({passed:result.passed,checks:result.checks.length,failure:result.failure,externalChecks:result.externalChecks}));
