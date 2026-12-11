// Local rehearsal guard only. It is never imported by the application build.
import net from 'node:net';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
const allowed=new Set(['127.0.0.1','localhost','::1','0:0:0:0:0:0:0:1']);
let blocked=0;
function reject(){blocked++;throw Object.assign(Error('External transport is blocked during Phase 20 local rehearsal.'),{code:'PHASE20_EXTERNAL_BLOCKED'});}
const fetch=globalThis.fetch;
globalThis.fetch=function(input,...args){
 const url=new URL(typeof input==='string'||input instanceof URL?input:input.url);
 if(!allowed.has(url.hostname.replace(/^\[|\]$/g,''))){blocked++;return Promise.reject(Object.assign(Error('External fetch is blocked during Phase 20 local rehearsal.'),{code:'PHASE20_EXTERNAL_BLOCKED'}));}
 return fetch.call(this,input,...args);
};
const connect=net.Socket.prototype.connect;
net.Socket.prototype.connect=function(...args){
 const values=Array.isArray(args[0])?args[0]:args,first=values[0];
 const options=first&&typeof first==='object'?first:null;
 if(options?.path){if(!String(options.path).startsWith('\\\\.\\pipe\\')&&!String(options.path).startsWith('/'))reject();}
 else if(typeof first==='string'&&!/^\d+$/.test(first)){if(!first.startsWith('\\\\.\\pipe\\')&&!first.startsWith('/'))reject();}
 else {const host=options?.host||options?.hostname||(typeof values[1]==='string'?values[1]:'localhost');if(!allowed.has(String(host).replace(/^\[|\]$/g,'')))reject();}
 return connect.apply(this,args);
};
process.on('exit',()=>{if(process.env.P20_GUARD_DIRECTORY)writeFileSync(join(process.env.P20_GUARD_DIRECTORY,`process-${process.pid}.json`),JSON.stringify({localTransportGuard:true,blockedExternalAttempts:blocked}));});
