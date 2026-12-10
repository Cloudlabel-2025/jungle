import {models} from '../lib/db.js';
import {githubConnectionId} from '../lib/github-store.js';
import {sealGithub} from '../lib/github-crypto.js';
export async function githubFixture(t,users){
 const previous=process.env.SESSION_SECRET,originalFetch=globalThis.fetch;
 process.env.SESSION_SECRET=previous?.length>=32?previous:'github-test-secret-with-at-least-32-characters';
 const accounts=new Map();
 for(const [i,user]of users.entries()){
  const token=`github-test-token-${user._id}`,identity={id:1000+i,login:`college-staff-${i}`};accounts.set(token,identity);
  await models.GitHubConnection.create({_id:githubConnectionId(user),actorId:user._id,cohortId:user.cohortId||'alpha',githubId:String(identity.id),login:identity.login,email:'college-git@example.edu',encryptedToken:sealGithub(token),version:1,connectedAt:new Date()});
 }
 const control={failure:0,verified:true,admin:true};
 globalThis.fetch=async(input,init={})=>{
  const url=new URL(input);if(url.hostname!=='api.github.com')return originalFetch(input,init);
  const identity=accounts.get(new Headers(init.headers).get('authorization')?.replace('Bearer ',''));
  if(control.failure||!identity)return {ok:false,status:control.failure||401,json:async()=>({})};
  if(url.pathname==='/user')return {ok:true,json:async()=>identity};
  if(url.pathname==='/user/emails')return {ok:true,json:async()=>[{email:'college-git@example.edu',verified:control.verified,primary:true}]};
  if(url.pathname.startsWith('/repos/'))return {ok:true,json:async()=>({id:42,html_url:'https://github.com/'+url.pathname.slice(7),full_name:url.pathname.slice(7),permissions:{admin:control.admin,pull:true}})};
  throw Error('Unexpected GitHub fixture request');
 };
 t.after(()=>{globalThis.fetch=originalFetch;if(previous===undefined)delete process.env.SESSION_SECRET;else process.env.SESSION_SECRET=previous;});return control;
}
