import {cookies} from 'next/headers';
import {collegeRoute} from '@/lib/college-request.js';
import {collegeContext} from '@/lib/college-context.js';
import {currentUser} from '@/lib/auth.js';
import {allowedWriteOrigin} from '@/lib/request-origin.js';
import {boundedJson} from '@/lib/request-body.js';
import {githubStatus,startGithub,finishGithub} from '@/lib/github-store.js';
export const runtime='nodejs';
export const dynamic='force-dynamic';
async function handle(request){
 const headers={'Cache-Control':'private, no-store'};
 try{
  const actor=await currentUser();if(!actor||actor.mustChangePassword)throw Object.assign(Error('Sign in with your permanent CC/MC password.'),{status:401});
  if(request.method==='GET')return Response.json(await githubStatus(actor),{headers});
  if(!allowedWriteOrigin(request,null))throw Object.assign(Error('Cross-origin writes are not allowed.'),{status:403});
  const body=await boundedJson(request,6000),jar=await cookies();
  const binding=jar.get(collegeContext()?.globalCC?'jungle_platform_session':'codewild_session')?.value;
  if(body.action==='connect'){
   const origin=request.headers.get('origin')||new URL(request.url).origin;
   return Response.json(await startGithub(actor,{origin,binding}),{headers});
  }
  if(body.action==='complete')return Response.json(await finishGithub(actor,{code:body.code,state:body.state,binding}),{headers});
  throw Object.assign(Error('Choose Connect GitHub.'),{status:400});
 }catch(error){return Response.json({error:error.status?error.message:'GitHub connection is temporarily unavailable.'},{status:error.status||503,headers});}
}
export const GET=collegeRoute(handle);
export const POST=collegeRoute(handle);
