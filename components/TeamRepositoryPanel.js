"use client";
import {useEffect,useState} from 'react';
import {GitBranch,ExternalLink,ShieldCheck,Users} from 'lucide-react';
import {canonicalTeamRepository} from '@/lib/team-repository.js';
import fetch from '@/lib/college-fetch.js';
import GitHubConnect from './GitHubConnect';

export default function TeamRepositoryPanel({repository,team,members=[],staff=false,busy=false,run,compact=false}){
 const [editing,setEditing]=useState(!repository&&staff),[repoUrl,setRepoUrl]=useState(repository?.url||''),[version,setVersion]=useState(repository?.version||0),[reason,setReason]=useState(''),[notice,setNotice]=useState('');
 const [github,setGithub]=useState(null);
 const [linking,setLinking]=useState(false),[linkedVersion,setLinkedVersion]=useState(0);
 const linked=repository?.verified&&(repository.projectLinked || linkedVersion===repository.version);
 async function addToProject(){
  if(linking||linked||!repository?.verified)return;
  setLinking(true);setNotice('');
  try{
   const response=await fetch('/api/academy',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'USE_TEAM_REPOSITORY',teamId:team?.id||team?._id,version:repository.version})});
   const result=await response.json();if(!response.ok)throw Error(result.error||'Could not link the repository. Try again.');
   if(result.linked){setLinkedVersion(repository.version);setNotice('Repository added to your shared team project. Everyone on your team can use this URL.');}
  }catch(error){setNotice(error.message);}finally{setLinking(false);}
 }
 useEffect(()=>{if(!editing){setRepoUrl(repository?.url||'');setVersion(repository?.version||0);}},[repository?.version,editing]);
 let changed=false;try{changed=Boolean(repository&&canonicalTeamRepository(repoUrl)!==repository.url);}catch{}
 return <section className={`team-repository-panel${compact?' is-compact':''}`} aria-label="Team Git repository">
  <header><GitBranch size={20}/><div><h3>{team?.name||'Your team'} · Git repository</h3><p>{repository?'One shared repository · managed by CC/MC':'CC/MC setup needed · your code can still be saved'}</p></div><span className="team-repository-status"><ShieldCheck size={14}/>{repository?.verified?'Verified':repository?'Needs verification':'Not assigned'}</span></header>
  {repository&&<div className="team-repository-link"><a href={repository.url} target="_blank" rel="noopener noreferrer"><GitBranch size={15}/>{repository.url}<ExternalLink size={14}/></a>{staff&&<small>Managing Git account: {repository.ownerEmail}</small>}</div>}
  {!staff&&!repository&&<p role="status">Ask CC/MC to create and assign your team's repository. You do not need to create a personal repository. Submission opens once your team repository is assigned.</p>}
  {!staff&&repository&&<p>Use your own Git account and feature branch. Submit your own commit or pull-request link from this repository.</p>}
  {!staff&&repository&&!repository.verified&&<p role="status">Ask CC/MC to connect GitHub and verify this repository before selecting it. Your code and learning notes are safe.</p>}
  {!staff&&repository&&<div className="button-row"><button type="button" className="btn primary" disabled={busy||linking||linked||!repository.verified} onClick={addToProject}>{linked?'Team repository selected':linking?'Selecting…':'Select team repository'}</button></div>}
  {staff&&<GitHubConnect onConnection={setGithub}/>}
  {staff&&!editing&&<button type="button" className="lab-tool" disabled={busy} onClick={()=>{setRepoUrl(repository?.url||'');setVersion(repository?.version||0);setReason('');setNotice('');setEditing(true);}}>Manage repository assignment</button>}
  {staff&&editing&&<form onSubmit={async event=>{event.preventDefault();setNotice('');if(!github?.connected){setNotice('Connect GitHub before assigning.');return;}try{const response=await run({action:'SET_TEAM_REPOSITORY',version,repository:{url:repoUrl},...(changed?{reason}:{})});if(response?.assigned){setEditing(false);setNotice('Repository access and email verified. Assigned and sent to your team.');}}catch(error){setNotice(error.message);}}}>
   <p>Connect the college-managed GitHub account, then verify the team repository. Your verified GitHub email is used automatically.</p>
   <div className="team-repository-provider-links"><a href="https://github.com/new" target="_blank" rel="noopener noreferrer">Create on GitHub <ExternalLink size={13}/></a></div>
   <div className="team-repository-fields"><label>Team repository URL<input type="url" required maxLength={1000} value={repoUrl} onChange={e=>setRepoUrl(e.target.value)} placeholder="https://github.com/college/team-alumni-portal"/></label></div>
   <small>The connected account needs Admin or Maintain access. Players receive a notification only after verification succeeds.</small>
   {changed&&<label>Why replace this team's repository?<textarea required minLength={10} maxLength={1000} value={reason} onChange={e=>setReason(e.target.value)}/><small>Earlier submissions keep their original repository and contribution links.</small></label>}
   {version!==(repository?.version||0)&&<p role="alert">Another staff member changed this assignment. Cancel editing to load its latest version.</p>}
   <div className="button-row"><button type="submit" className="btn primary" disabled={busy||!github?.connected||version!==(repository?.version||0)}>{busy?'Verifying…':'Verify & assign'}</button>{repository&&<button className="btn" type="button" disabled={busy} onClick={()=>setEditing(false)}>Cancel editing</button>}</div>
  </form>}
  {staff&&<div className="team-repository-members"><Users size={16}/><p>Invite these teammates through the Git provider: <strong>{members.map(m=>m.name).join(', ')||'No active players yet'}</strong>. Each player uses their own Git account. Never share the managing account's password. Remove their Git access in the provider when they leave the team.</p></div>}
  {notice&&<p role="status">{notice}</p>}
 </section>;
}
