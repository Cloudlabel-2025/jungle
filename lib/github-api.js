import {canonicalTeamRepository} from './team-repository.js';
export const githubError=(message,status=409)=>Object.assign(Error(message),{status});
export async function githubJson(path,token,{fetch=globalThis.fetch}={}){
 if(!path.startsWith('/')||path.startsWith('//'))throw githubError('Invalid GitHub API path.',400);
 let response;try{response=await fetch('https://api.github.com'+path,{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(10000),headers:{accept:'application/vnd.github+json',authorization:`Bearer ${token}`,'X-GitHub-Api-Version':'2022-11-28','User-Agent':'VOW-team-repositories'}});}catch{throw githubError('GitHub could not respond. Nothing was assigned; please try again.',503);}
 if(!response.ok){if(response.status===401)throw githubError('GitHub access expired. Connect GitHub again.',401);if(response.status===404)throw githubError('Repository not found or this GitHub account cannot access it. Check the URL and repository access.');if(response.status===403||response.status===429)throw githubError('GitHub access is restricted or rate limited. Check organization approval and try again.');throw githubError('GitHub verification failed. Nothing was assigned.',503);}
 try{return await response.json();}catch{throw githubError('GitHub returned an unreadable response. Nothing was assigned.',503);}
}
export async function githubIdentity(token,options){
 const [user,emails]=await Promise.all([githubJson('/user',token,options),githubJson('/user/emails?per_page=100',token,options)]);
 const verified=Array.isArray(emails)?emails.filter(e=>e.verified===true&&typeof e.email==='string'&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.email)):[];
 const email=verified.find(e=>e.primary)||verified[0];
 if(!user?.id||!user?.login||!email)throw githubError('Verify an email in your GitHub account settings, then connect again.');
 return {githubId:String(user.id),login:user.login,email:email.email.toLowerCase(),verifiedEmails:verified.map(e=>e.email.toLowerCase())};
}
export async function githubRepository(token,url,options){
 const canonical=canonicalTeamRepository(url),parsed=new URL(canonical);
 if(parsed.hostname!=='github.com')throw githubError('Verified assignments currently require a GitHub repository.',400);
 const repository=await githubJson('/repos'+parsed.pathname,token,options);
 if(repository.archived||repository.disabled)throw githubError('This repository is archived or disabled. Choose an active repository.');
 if(!repository.permissions?.admin&&!repository.permissions?.maintain)throw githubError('This GitHub account needs Admin or Maintain access to manage the team repository.');
 if(!repository.id||!repository.html_url||canonicalTeamRepository(repository.html_url)!==canonical)throw githubError('The repository URL changed. Use its current GitHub URL and verify again.');
 return {url:canonical,repositoryId:String(repository.id),fullName:repository.full_name,permission:repository.permissions.admin?'admin':'maintain'};
}
