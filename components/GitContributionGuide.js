"use client";
import {useState} from 'react';
import {BookOpen,ExternalLink} from 'lucide-react';
import {canonicalTeamRepository} from '@/lib/team-repository.js';

export default function GitContributionGuide({repository,work,player}){
 const [open,setOpen]=useState(false);
 let root;try{root=canonicalTeamRepository(repository?.url);}catch{}
 const github=root&&new URL(root).hostname==='github.com';
 const host=root?new URL(root).hostname:'';
 const requestPath=host==='gitlab.com'?'/-/merge_requests/':host==='bitbucket.org'?'/pull-requests/':'/pull/';
 const commitPath=host==='gitlab.com'?'/-/commit/':host==='bitbucket.org'?'/commits/':'/commit/';
 const name=String(player?.username||player?.name||'player').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')||'player';
 const branch=`${name}/level-${work.level}-task-${work.taskNumber??(work.taskIndex??0)+1}`;
 return <section className="git-first-time" aria-label="Git contribution help">
  <p>A <strong>pull request (PR)</strong> is a page showing the code changes you want your team to review. Saving in Code Lab does not upload your code to GitHub.</p>
  {root&&<p className="git-link-example">Your PR link will look like <code>{root}{requestPath}&lt;your-PR-number&gt;</code>. Copy your own link after creating the PR.</p>}
  <button type="button" className="lab-tool" aria-expanded={open} aria-controls={`git-guide-${work._id}`} onClick={()=>setOpen(!open)}><BookOpen size={16}/>{open?'Hide first-time guide':'First time? Show me how'}</button>
  {open&&<div id={`git-guide-${work._id}`} className="git-first-time-body">
   <h4>From your saved code to a review link</h4>
   {!root?<p>Ask CC/MC to assign your team repository first. Your saved code and learning notes stay available.</p>:<>
    <ol>
     <li><strong>Get access.</strong> Sign in to {github?'GitHub':'the Git provider'} using your own account and accept CC/MC’s invitation to this team repository. If it says “Not found” or you cannot edit, ask CC/MC to invite you. If the repository is empty, ask CC/MC to add the initial project or README first.</li>
     <li><strong>Save and download.</strong> Click <strong>Save code</strong> in Code Lab, then <strong>Download project</strong> and unzip it. Locate the files assigned to your task. You will copy only your changes from these files.</li>
     <li><strong>Create your branch.</strong> Open the team repository. Use its branch selector above the file list to create a branch from the team’s default branch. Example branch name: <code>{branch}</code>.</li>
     <li><strong>Add your code and commit.</strong> On your branch, open the same file path, click Edit, paste your saved code and commit the changes with a short message. Repeat for your assigned files. Keep the same folder paths and leave teammates’ files unchanged.</li>
     <li><strong>Create the pull request.</strong> Open {host==='gitlab.com'?'Merge requests':'Pull requests'} → New {host==='gitlab.com'?'merge request':'pull request'}. Choose the team’s default branch as the destination and your branch as the source. Add a title and a short description of your changes and tests, then create it. You can submit the link before it is merged.</li>
     <li><strong>Copy the PR page address.</strong> Copy the address of the newly created PR page, paste it into <strong>Your commit or pull-request link</strong> above, then click <strong>Submit task</strong>. Use your PR number, not the example placeholder.</li>
    </ol>
    {(work.brief?.fileAccess?.files||work.brief?.artifacts)?.length>0&&<p><strong>Your files for this task:</strong> <code>{(work.brief.fileAccess?.files||work.brief.artifacts).join(', ')}</code>.</p>}
    <div className="button-row"><a className="lab-tool" href={root} target="_blank" rel="noopener noreferrer">Open team repository <ExternalLink size={14}/></a>{github&&<a className="lab-tool" href={`${root}/compare`} target="_blank" rel="noopener noreferrer">Start a pull request <ExternalLink size={14}/></a>}</div>
    <p><strong>Already made a commit?</strong> You can use its link instead: open the commit in your repository’s history and copy the address. Its format is <code>{root}{commitPath}&lt;your-commit-hash&gt;</code>.</p>
    <p className="git-first-time-note">The repository homepage, branch page and comparison page are not contribution links. Only submit a link to your own work. Downloading or selecting the repository does not create a commit or a PR.</p>
    {github&&<a href="https://docs.github.com/en/pull-requests/how-tos/create-pull-requests/creating-a-pull-request" target="_blank" rel="noopener noreferrer">GitHub’s illustrated pull-request guide <ExternalLink size={13}/></a>}
   </>}
  </div>}
 </section>;
}
