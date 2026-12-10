"use client";
import {useEffect,useState} from 'react';
import {GitBranch,ExternalLink,ShieldCheck,Users} from 'lucide-react';
import fetch from '@/lib/college-fetch.js';

export default function TeamRepositoryPanel({repository,team,members=[],staff=false,busy=false,run,compact=false}){
 const [editing,setEditing]=useState(!repository&&staff),[repoUrl,setRepoUrl]=useState(repository?.url||''),[version,setVersion]=useState(repository?.version||0),[notice,setNotice]=useState('');
 const [linking,setLinking]=useState(false),[linkedVersion,setLinkedVersion]=useState(0);
 const linked=Boolean(repository?.url)&&(repository.projectLinked || linkedVersion===repository.version);
 async function addToProject(){
  if(linking||linked||!repository?.url)return;
  setLinking(true);setNotice('');
  try{
   const response=await fetch('/api/academy',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'USE_TEAM_REPOSITORY',teamId:team?.id||team?._id,version:repository.version})});
   const result=await response.json();if(!response.ok)throw Error(result.error||'Could not link the repository. Try again.');
   if(result.linked){setLinkedVersion(repository.version);setNotice('Repository added to your shared team project. Everyone on your team can use this URL.');}
  }catch(error){setNotice(error.message);}finally{setLinking(false);}
 }
 useEffect(()=>{if(!editing){setRepoUrl(repository?.url||'');setVersion(repository?.version||0);}},[repository?.version,editing]);
 return <section className={`team-repository-panel${compact?' is-compact':''}`} aria-label="Team Git repository">
  <header><GitBranch size={20}/><div><h3>{team?.name||'Your team'} · Git repository</h3><p>{repository?'One shared repository · managed by CC/MC':'CC/MC setup needed · your code can still be saved'}</p></div><span className="team-repository-status"><ShieldCheck size={14}/>{repository?'Assigned':'Not assigned'}</span></header>
  {repository&&<div className="team-repository-link"><a href={repository.url} target="_blank" rel="noopener noreferrer"><GitBranch size={15}/>{repository.url}<ExternalLink size={14}/></a></div>}
  {!staff&&!repository&&<p role="status">Ask CC/MC to create and assign your team's repository. You do not need to create a personal repository. Submission opens once your team repository is assigned.</p>}
  {!staff&&repository&&<p>Use your own Git account and feature branch. Submit your own commit or pull-request link from this repository.</p>}
  {!staff&&repository&&<div className="button-row"><button type="button" className="btn primary" disabled={busy||linking||linked} onClick={addToProject}>{linked?'Team repository selected':linking?'Selecting…':'Select team repository'}</button></div>}
  {staff&&!editing&&<button type="button" className="lab-tool" disabled={busy} onClick={()=>{setRepoUrl(repository?.url||'');setVersion(repository?.version||0);setNotice('');setEditing(true);}}>Manage repository assignment</button>}
  {staff&&editing&&<form onSubmit={async event=>{event.preventDefault();setNotice('');try{const response=await run({action:'SET_TEAM_REPOSITORY',version,repository:{url:repoUrl}});if(response?.assigned){setEditing(false);setNotice('Repository assigned and sent to your team.');}}catch(error){setNotice(error.message);}}}>
   <p>Paste the team repository URL and click Assign repository.</p>
   <div className="team-repository-provider-links"><a href="https://github.com/new" target="_blank" rel="noopener noreferrer">Create on GitHub <ExternalLink size={13}/></a></div>
   <div className="team-repository-fields"><label>Team repository URL<input type="url" required maxLength={1000} value={repoUrl} onChange={e=>setRepoUrl(e.target.value)} placeholder="https://github.com/college/team-alumni-portal"/></label></div>
   <small>Use a GitHub, GitLab or Bitbucket repository URL. Players receive it in their notifications.</small>
   {version!==(repository?.version||0)&&<p role="alert">Another staff member changed this assignment. Cancel editing to load its latest version.</p>}
   <div className="button-row"><button type="submit" className="btn primary" disabled={busy||version!==(repository?.version||0)}>{busy?'Assigning…':'Assign repository'}</button>{repository&&<button className="btn" type="button" disabled={busy} onClick={()=>setEditing(false)}>Cancel editing</button>}</div>
  </form>}
  {staff&&<div className="team-repository-members"><Users size={16}/><p>Invite these teammates through the Git provider: <strong>{members.map(m=>m.name).join(', ')||'No active players yet'}</strong>. Each player uses their own Git account. Never share the managing account's password. Remove their Git access in the provider when they leave the team.</p></div>}
  {notice&&<p role="alert">{notice}</p>}
 </section>;
}
