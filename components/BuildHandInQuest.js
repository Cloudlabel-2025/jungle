"use client";
import {useEffect,useState} from 'react';
import {Save,ArrowRight,Send,GitBranch,MessageCircle} from 'lucide-react';
import AvatarPortrait from './AvatarPortrait';
import {avatarFor} from '@/lib/avatar.js';
import {academyApi} from '@/lib/academy-client.js';
import {collegeStorageKey} from '@/lib/college-fetch.js';
import {buildHandInChecks,buildHandInLimits} from '@/lib/build-hand-in.js';
import Link from './WorkspaceLink';
import useRetryDiscard from './useRetryDiscard';
import TeamRepositoryPanel from './TeamRepositoryPanel';
import GitContributionGuide from './GitContributionGuide';

export default function BuildHandInQuest({work,level,run,busy,teamId,player,teamRepository,onBeforeSubmit,retryBlocked=false}){
 const discarded=useRetryDiscard(work._id);
 const [notesOpen,setNotesOpen]=useState(false),[gitOpen,setGitOpen]=useState(false),[summary,setSummary]=useState(work.evidence?.summary||''),[tests,setTests]=useState(work.evidence?.testEvidence||''),[git,setGit]=useState(work.evidence?.contributionUrl||''),[deployment,setDeployment]=useState(work.evidence?.deploymentUrl||'');
 const [status,setStatus]=useState(null),[loading,setLoading]=useState(false),[error,setError]=useState(''),[sent,setSent]=useState(false),[draftReady,setDraftReady]=useState(false);
 const key=collegeStorageKey(`academy-proof:${work._id}`),repository=status?.teamRepository||teamRepository;
 const closed=sent||work.state!=='WORKING',blocked=busy||loading||retryBlocked||discarded||!work.canWork;
 useEffect(()=>{
  try{const draft=JSON.parse(sessionStorage.getItem(key)||'null');if(draft&&draft.version===work.version){setSummary(draft.summary||'');setTests(draft.tests||'');setGit(draft.contributionUrl||'');setDeployment(draft.deployment||'');}}catch{}
  setDraftReady(true);
 },[key]);
 useEffect(()=>{if(!draftReady||closed||retryBlocked||discarded)return;try{sessionStorage.setItem(key,JSON.stringify({version:work.version,summary,tests,contributionUrl:git,deployment}));}catch{}},[draftReady,summary,tests,git,deployment,key,closed,retryBlocked,discarded,work.version]);
 const checks=buildHandInChecks({summary,tests,contributionUrl:git,deploymentUrl:deployment,level:work.level,repository});
 async function checkSaved(){
  setLoading(true);setError('');
  try{
   await onBeforeSubmit?.();
   const result=await academyApi(`?view=build-readiness&teamId=${encodeURIComponent(teamId)}&workId=${encodeURIComponent(work._id)}`);
   setStatus(result);const issue=result.checks.find(check=>!check.passed);
   if(issue){setError(issue.message);return false;}
   return result;
  }catch(error){setError(error.message);return false;}finally{setLoading(false);}
 }
 async function handIn(){
  if(blocked||closed)return;
  const issue=checks.find(c=>!c.passed);
  if(issue){if(['learning','tests'].includes(issue.id))setNotesOpen(true);if(['git','deployment'].includes(issue.id))setGitOpen(true);setError(issue.message);return;}
  const current=await checkSaved();if(!current)return;
  const latest=buildHandInChecks({summary,tests,contributionUrl:git,deploymentUrl:deployment,level:work.level,repository:current.teamRepository,codeChecks:current.checks}).find(c=>!c.passed);
  if(latest){setError(latest.message);return;}
  setLoading(true);
  try{
   const result=await run({action:'SUBMIT',workId:work._id,version:work.version,evidence:{summary,testEvidence:tests,contributionUrl:git,deploymentUrl:deployment}});
   if(result?.work?.state==='REVIEW'||result?.work?.state==='ACCEPTED'){setSent(true);try{sessionStorage.removeItem(key);}catch{}}
   else setError('Your task has not been sent yet. Check your clock-in status and try again. Your notes are saved.');
  }catch(error){setError(error.message);}finally{setLoading(false);}
 }
 const messages=closed?{title:work.state==='ACCEPTED'?'Task approved!':'Task submitted!',text:work.state==='ACCEPTED'?'Your work is approved. View your next task in Objectives.':'Your work is with CC/MC. Continue your other tasks while they review.'}:{title:'Ready to submit?',text:'Add your learning notes and Git link, then submit. I’ll save your code before sending it.'};
 return <section className={`build-hand-in is-compact${closed?' is-delivered':''}`} aria-label="Task submission">
  <div className="build-hand-in-guide"><AvatarPortrait avatar={avatarFor(player||{})} mood={closed?'celebrate':error?'thinking':'ready'} animated alive alt="Your expedition avatar"/><div><strong>{messages.title}</strong><p>{messages.text}</p></div></div>
  {!closed&&<>
   {(retryBlocked||discarded||!work.canWork)&&<p role="status" className="callout">This task is not open for submission. Choose your current task in Objectives.</p>}
   <div className="build-hand-in-actions" aria-label="Task actions">
    <button type="button" className="lab-tool" disabled={blocked} aria-expanded={notesOpen} onClick={()=>setNotesOpen(!notesOpen)}><MessageCircle size={16}/> What I learnt</button>
    <button type="button" className="lab-tool" disabled={blocked} aria-expanded={gitOpen} onClick={()=>setGitOpen(!gitOpen)}><GitBranch size={16}/> Git link</button>
    <button type="button" className="lab-tool" disabled={blocked} onClick={()=>checkSaved()}><Save size={16}/> Save code</button>
    <button type="button" className="btn primary" disabled={blocked} onClick={handIn}>{loading?'Please wait…':'Submit task'} <Send size={16}/></button>
   </div>
   {notesOpen&&<div className="build-hand-in-stage"><label htmlFor={`learnt-${work._id}`}>What did you learn?</label><textarea id={`learnt-${work._id}`} value={summary} maxLength={buildHandInLimits.summary.max} rows={2} placeholder="I changed… It works because… I learnt…" onChange={e=>setSummary(e.target.value)}/><small>{summary.trim().length} characters · 30–4000 needed</small><label htmlFor={`tested-${work._id}`}>What did you test?</label><textarea id={`tested-${work._id}`} value={tests} maxLength={buildHandInLimits.tests.max} rows={2} placeholder="I tried… The result was…" onChange={e=>setTests(e.target.value)}/><small>{tests.trim().length} characters · 20–8000 needed</small></div>}
   {gitOpen&&<div className="build-hand-in-stage"><TeamRepositoryPanel repository={repository} team={{id:teamId}} compact/><label htmlFor={`git-${work._id}`}>Your commit or pull-request link</label><input id={`git-${work._id}`} type="url" value={git} maxLength={1000} placeholder="Paste the link to your commit or pull request" onChange={e=>setGit(e.target.value)}/><GitContributionGuide repository={repository} work={work} player={player}/>{work.level>=9&&<><label htmlFor={`live-${work._id}`}>Live application URL</label><input id={`live-${work._id}`} type="url" value={deployment} maxLength={1000} placeholder="https://your-alumni-portal.example" onChange={e=>setDeployment(e.target.value)}/></>}</div>}
   {error?<p className="build-hand-in-error" role="alert">{error} Your code and notes are retained.</p>:status&&<p className="build-hand-in-save-status" role="status">Code saved. Add your notes and Git link, then submit when ready.</p>}
  </>}
  {closed&&<Link className="lab-tool" href={`/gamer/objectives?level=${work.level}`}>View my tasks <ArrowRight size={16}/></Link>}
 </section>;
}
