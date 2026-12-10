import {randomBytes} from 'node:crypto';
import {readGithubState} from '@/lib/github-crypto.js';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export function GET(request){
 const headers={'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'};
 try{
  const query=new URL(request.url).searchParams,state=query.get('state'),payload=readGithubState(state),nonce=randomBytes(16).toString('base64');
  const message=JSON.stringify({type:'vow-github-complete',state,code:query.get('code'),error:query.has('error')?'GitHub connection was cancelled.':null}).replaceAll('<','\\u003c');
  const origin=JSON.stringify(payload.origin).replaceAll('<','\\u003c');
  return new Response(`<!doctype html><html><head><meta charset="utf-8"><title>GitHub connection</title></head><body><p>Finishing GitHub connection. You can return to your college portal.</p><script nonce="${nonce}">history.replaceState(null,'','/api/github/callback');if(window.opener){window.opener.postMessage(${message},${origin});}</script></body></html>`,{headers:{...headers,'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':`default-src 'none'; script-src 'nonce-${nonce}'; base-uri 'none'; frame-ancestors 'none'`}});
 }catch{return new Response('This GitHub connection attempt is invalid or expired. Return to your portal and connect again.',{status:400,headers});}
}
