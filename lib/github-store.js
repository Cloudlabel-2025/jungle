import {randomBytes,createHash} from 'node:crypto';
import {models,connect} from './db.js';
import {scope,cohortOf,permitted,demand} from './access-scope.js';
import {githubHash,sealGithub,openGithub,githubState,readGithubState} from './github-crypto.js';
import {githubIdentity,githubRepository,githubError} from './github-api.js';
export const githubConnectionId=user=>githubHash(`${cohortOf(user)}:${user._id}`);
async function staff(actor){await connect();const {user}=await scope(actor);demand(['CENTRE_COMMAND','MISSION_COMMANDER'].includes(user.role)&&(permitted(user,'game:write')||permitted(user,'sprint:write')),'Only CC/MC can connect a managing GitHub account.',403);return user;}
export function githubConfiguration(){
 const {GITHUB_CLIENT_ID:clientId,GITHUB_CLIENT_SECRET:clientSecret}=process.env;
 let callback;try{callback=new URL(process.env.GITHUB_CALLBACK_URL||'/api/github/callback',process.env.APP_ORIGIN);if(callback.username||callback.password||callback.search||callback.hash||callback.pathname!=='/api/github/callback'||(callback.protocol!=='https:'&&!(process.env.NODE_ENV!=='production'&&['localhost','127.0.0.1'].includes(callback.hostname))))throw Error();}catch{throw githubError('Configure a valid GITHUB_CALLBACK_URL ending in /api/github/callback.',503);}
 if(!clientId||!clientSecret)throw githubError('GitHub needs one-time setup: configure GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET.',503);
 return {clientId,clientSecret,callback:callback.href};
}
export async function githubStatus(actor){const user=await staff(actor);let setupError='';try{githubConfiguration();}catch(e){setupError=e.message;}const row=await models.GitHubConnection.findById(githubConnectionId(user)).select('githubId login email connectedAt version').lean();return {configured:!setupError,setupError,...(row?{connected:true,login:row.login,email:row.email,connectedAt:row.connectedAt}:{connected:false})};}
export async function startGithub(actor,{origin,binding}){
 const user=await staff(actor),config=githubConfiguration();demand(binding,'Sign in again before connecting GitHub.',401);
 const state=githubState(origin),payload=readGithubState(state),verifier=randomBytes(32).toString('base64url');
 await models.GitHubOAuthAttempt.create({_id:githubHash(payload.nonce),actorId:user._id,cohortId:cohortOf(user),binding:githubHash(binding),verifier:sealGithub(verifier),expiresAt:new Date(payload.exp)});
 const url=new URL('https://github.com/login/oauth/authorize');for(const [k,v]of Object.entries({client_id:config.clientId,redirect_uri:config.callback,scope:'repo user:email read:user',state,code_challenge:createHash('sha256').update(verifier).digest('base64url'),code_challenge_method:'S256',allow_signup:'false'}))url.searchParams.set(k,v);
 return {authorizationUrl:url.href,callbackOrigin:new URL(config.callback).origin,state};
}
export async function finishGithub(actor,{code,state,binding},{fetch=globalThis.fetch}={}){
 const user=await staff(actor),config=githubConfiguration(),payload=readGithubState(state);
 demand(typeof code==='string'&&code.length>0&&code.length<1000&&binding,'GitHub sign-in was not completed. Connect again.',400);
 const attempt=await models.GitHubOAuthAttempt.findOneAndUpdate({_id:githubHash(payload.nonce),actorId:user._id,cohortId:cohortOf(user),binding:githubHash(binding),usedAt:{$exists:false},expiresAt:{$gt:new Date()}},{$set:{usedAt:new Date()}},{returnDocument:'after'}).select('+verifier').lean();
 demand(attempt,'This GitHub connection attempt expired or was already used. Connect again.',400);
 let response;try{response=await fetch('https://github.com/login/oauth/access_token',{method:'POST',redirect:'error',signal:AbortSignal.timeout(10000),headers:{accept:'application/json','content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({client_id:config.clientId,client_secret:config.clientSecret,redirect_uri:config.callback,code,code_verifier:openGithub(attempt.verifier)})});}catch{throw githubError('GitHub sign-in timed out. Connect again.',503);}
 let token;try{token=await response.json();}catch{throw githubError('GitHub sign-in did not return a valid response.',503);}
 demand(response.ok&&typeof token.access_token==='string'&&!token.error,'GitHub sign-in was rejected. Connect again.',400);
 const identity=await githubIdentity(token.access_token,{fetch});
 await models.GitHubConnection.updateOne({_id:githubConnectionId(user)},{$set:{actorId:user._id,cohortId:cohortOf(user),githubId:identity.githubId,login:identity.login,email:identity.email,encryptedToken:sealGithub(token.access_token),connectedAt:new Date()},$inc:{version:1}},{upsert:true});
 return {connected:true,configured:true,login:identity.login,email:identity.email};
}
export async function verifyGithubAssignment(actor,input,{fetch=globalThis.fetch}={}){
 const user=await staff(actor);demand(input&&typeof input==='object'&&!Array.isArray(input)&&Object.keys(input).every(k=>['url','ownerEmail'].includes(k)),'Provide the team GitHub repository URL only.',400);
 const connection=await models.GitHubConnection.findById(githubConnectionId(user)).select('+encryptedToken').lean();
 demand(connection,'Connect GitHub before assigning a team repository.',409);
 const token=openGithub(connection.encryptedToken),identity=await githubIdentity(token,{fetch});
 demand(identity.githubId===connection.githubId,'The connected GitHub identity changed. Connect again.',409);
 demand(!input.ownerEmail||identity.verifiedEmails.includes(input.ownerEmail.trim().toLowerCase()),'The managing email is not verified on the connected GitHub account.',400);
 const repository=await githubRepository(token,input.url,{fetch});
 return {url:repository.url,ownerEmail:identity.email,connectionId:connection._id,connectionVersion:connection.version,verification:{provider:'github',repositoryId:repository.repositoryId,fullName:repository.fullName,githubId:identity.githubId,login:identity.login,permission:repository.permission,verifiedAt:new Date(),verifiedBy:user._id}};
}
