// Called only by the isolated rehearsal after real MC review and CC issuance.
// The preceding assessment inputs are explicitly synthetic checkpoints.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import mongoose from 'mongoose';
import { models } from '../lib/db.js';
import { hashPassword } from '../lib/password.js';
import { qaChrome } from '../scripts/qa-chrome.mjs';
const pause = ms => new Promise(done => setTimeout(done, ms));
export async function finalDocumentJourney({ owner, peer, mc, cc, unassigned, passportId, certificateId }) {
 assert.equal(process.env.P20_LOCAL_ONLY, 'true');
 const uri = new URL(process.env.MONGODB_URI), owned = new URL(process.env.TEST_MONGODB_URI);
 assert.equal(uri.hostname, '127.0.0.1'); assert.equal(uri.host, owned.host);
 assert.equal(mongoose.connection.host, '127.0.0.1');
 const directory = resolve(process.env.P20_EVIDENCE_DIRECTORY, 'final-document-route');
 await mkdir(directory, { recursive: true });
 const base = 'http://127.0.0.1:3194', password = 'Disposable-document-route-2026!';
 const rows = [], before = await models.PilotEvidence.find({ _id: { $in: [passportId, certificateId] } }).sort({ _id: 1 }).lean();
 let server, chrome, page, log = '';
 async function check(label, response, status) {
  assert.equal(response.status, status, label);
  assert.ok(response.headers.get('cache-control')?.includes('no-store'), `${label}: private response must not be cached`);
  rows.push({ label, status }); return response;
 }
 try {
  const passwordHash = await hashPassword(password);
  for (const user of [owner, peer, mc, cc, unassigned]) await models.Credential.updateOne({ _id:user._id },{$set:{passwordHash,mustChangePassword:false}},{upsert:true});
  server = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '--hostname', '127.0.0.1', '-p', '3194'],
   { windowsHide:true, env:{ ...process.env, APP_ORIGIN:base }, stdio:['ignore','pipe','pipe'] });
  server.stdout.on('data', bytes => log += bytes); server.stderr.on('data', bytes => log += bytes);
  let ready = false;
  for (let i=0;i<150;i++) { assert.equal(server.exitCode,null); try { if ((await fetch(`${base}/api/health`)).ok) { ready=true;break; } } catch {} await pause(100); }
  assert.ok(ready);
  const cookies = new Map();
  for (const user of [owner,peer,mc,cc,unassigned]) {
   const response = await fetch(`${base}/api/auth/login`, { method:'POST', headers:{'Content-Type':'application/json',Origin:base}, body:JSON.stringify({email:user.email,password}) });
   assert.equal(response.status,200,await response.clone().text());
   cookies.set(user._id,response.headers.getSetCookie().map(value=>value.split(';')[0]).join('; '));
  }
  const file = (id,user) => fetch(`${base}/api/pilot/files/${id}`,{headers:user?{Cookie:cookies.get(user._id)}:{}});
  await check('anonymous passport denied',await file(passportId),401);
  for (const id of [passportId,certificateId]) {
   for (const user of [owner,mc,cc]) {
    const response = await check(`${user.role} authorized ${id===passportId?'passport':'certificate'}`,await file(id,user),200);
    assert.equal(response.headers.get('content-type'),'application/pdf');
    assert.match(response.headers.get('content-disposition'),/^attachment; filename=/);
    assert.equal(Buffer.from(await response.arrayBuffer()).subarray(0,5).toString(),'%PDF-');
   }
   await check('peer private document denied',await file(id,peer),403);
   await check('unassigned MC denied',await file(id,unassigned),403);
  }
  chrome = await qaChrome({executable:'C:/Program Files/Google/Chrome/Application/chrome.exe',profile:resolve(directory,'chrome-profile')});
  // Respect the existing landscape requirement rather than clicking through
  // the portrait orientation overlay.
  page = await chrome.page({width:844,height:390});
  await page.command('Network.setCookie',{name:'codewild_session',value:cookies.get(owner._id).match(/codewild_session=([^;]+)/)[1],url:base,httpOnly:true,sameSite:'Lax'});
  // Use the current account's real final-report links rendered by the UI.
  await page.navigate(`${base}/gamer/rewards?programme=rewards`);
  let links=[];
  for(let i=0;i<150;i++) { links=await page.evaluate("[...document.querySelectorAll('a[href]')].map(a=>({href:a.getAttribute('href'),text:a.textContent})).filter(a=>a.href.includes('/api/pilot/files/'))"); if(links.some(link=>link.href.includes(passportId))&&links.some(link=>link.href.includes(certificateId)))break;await pause(200); }
  assert.ok(links.some(link=>link.href.includes(passportId)), 'issued passport link visible to owner');
  assert.ok(links.some(link=>link.href.includes(certificateId)), 'issued certificate link visible to owner');
  async function click(selector,text=null) {
   const position=await page.evaluate(`(()=>{const element=${text?`[...document.querySelectorAll(${JSON.stringify(selector)})].find(node=>node.textContent.trim()===${JSON.stringify(text)})`:`document.querySelector(${JSON.stringify(selector)})`};if(!element)return null;element.scrollIntoView({block:'center'});const rect=element.getBoundingClientRect(),x=rect.x+rect.width/2,y=rect.y+rect.height/2;return {x,y,unobstructed:element.contains(document.elementFromPoint(x,y))};})()`);
   assert.ok(position?.unobstructed,`click target is visible and unobstructed: ${selector}`);
   await page.command('Input.dispatchMouseEvent',{type:'mousePressed',x:position.x,y:position.y,button:'left',clickCount:1});
   await page.command('Input.dispatchMouseEvent',{type:'mouseReleased',x:position.x,y:position.y,button:'left',clickCount:1});await pause(150);
  }
  if(await page.evaluate("Boolean(document.querySelector('[aria-label=\"Close dialog\"]'))"))await click('[aria-label="Close dialog"]');
  if(await page.evaluate("[...document.querySelectorAll('button')].some(button=>button.textContent.trim()==='Not now')"))await click('button','Not now');
  await page.evaluate(`document.querySelector('a[href="/api/pilot/files/${passportId}"]').scrollIntoView({block:'center'})`);
  await page.screenshot(resolve(directory,'owner-issued-documents.png'));
  const downloads=resolve(directory,'downloads');await mkdir(downloads,{recursive:true});
  await page.command('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:downloads,browserContextId:page.context});
  for (const id of [passportId,certificateId]) {
   const observed = await page.evaluate(`(async()=>{const response=await fetch(${JSON.stringify(`/api/pilot/files/${id}`)});const bytes=new Uint8Array(await response.arrayBuffer());return {status:response.status,cache:response.headers.get('cache-control'),signature:new TextDecoder().decode(bytes.slice(0,5))};})()`);
   assert.equal(observed.status,200);assert.equal(observed.signature,'%PDF-');assert.ok(observed.cache.includes('no-store'));
   rows.push({label:'browser authenticated PDF bytes',status:observed.status});
   await click(`a[href="/api/pilot/files/${id}"]`);
   const record=before.find(row=>row._id===id),filename=record.data.filename.replace(/[^a-zA-Z0-9._-]/g,'_');let downloaded;
   for(let i=0;i<100;i++){try{downloaded=await readFile(resolve(downloads,filename));if(createHash('sha256').update(downloaded).digest('hex')===record.data.sha256)break;}catch{}await pause(100);}
   assert.ok(downloaded,'native browser download completed');assert.equal(createHash('sha256').update(downloaded).digest('hex'),record.data.sha256);
   rows.push({label:'native browser download matches issued PDF digest',status:200});
  }
  assert.equal(page.errors.length,0);
  await models.User.updateOne({_id:owner._id},{$inc:{authVersion:1}});
  await check('revoked owner session denied',await file(passportId,owner),401);
  const browserDenied = await page.evaluate(`(async()=>{const r=await fetch(${JSON.stringify(`/api/pilot/files/${passportId}`)});return {status:r.status,body:await r.json()};})()`);
  assert.equal(browserDenied.status,401);assert.equal(browserDenied.body.bytes,undefined);rows.push({label:'browser revoked session denied',status:401});
  assert.deepEqual(await models.PilotEvidence.find({_id:{$in:[passportId,certificateId]}}).sort({_id:1}).lean(),before);
  // The original test performs the actual reopen immediately after this hook.
  await writeFile(resolve(directory,'result.json'),JSON.stringify({passed:true,syntheticOnly:true,checks:rows,externalChecks:'BLOCKED',physicalDeviceSignoff:false,continuousSixWeekAcceptance:false,issuedEvidenceUnchanged:true},null,2));
 } catch(error) {
  const browserState=page?await page.evaluate("({url:location.href,text:document.body.innerText.slice(0,7000)})").catch(()=>null):null;
  if(page)await page.screenshot(resolve(directory,'failure.png')).catch(()=>{});
  await writeFile(resolve(directory,'result.json'),JSON.stringify({passed:false,syntheticOnly:true,checks:rows,failure:{message:error.message},browserState,browserErrors:page?.errors,externalChecks:'BLOCKED'},null,2));throw error;
 } finally {
  await chrome?.close();
  if(server&&server.exitCode===null){server.kill();await new Promise(done=>server.once('exit',done));}
  await writeFile(resolve(directory,'server.log'),log);
 }
}
