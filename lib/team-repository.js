export const teamRepositoryPolicy='url-only-team-repository-v3';
export function repositoryConflictMessage(assignment,visibleTeams=[]){
 const team=visibleTeams.find(team=>team._id===(assignment?.teamId||assignment?._id));
 return team?`This repository is already assigned to “${team.name}”. Use a separate repository for this team.`:'This repository is already assigned to a team outside your current management scope. Ask CC to check the assignment.';
}
const fail=message=>{throw Object.assign(Error(message),{status:400});};
function cleanUrl(value,label){
 if(typeof value!=='string'||value.length>1000)fail(`${label}: enter a clean HTTPS URL.`);
 let parsed;try{parsed=new URL(value.trim());}catch{fail(`${label}: enter a clean HTTPS URL.`);}
 if(parsed.protocol!=='https:'||parsed.username||parsed.password||parsed.search||parsed.hash||parsed.port||/%|\\/.test(parsed.pathname))fail(`${label}: use HTTPS without credentials, query parameters or fragments.`);
 if(!['github.com','gitlab.com','bitbucket.org'].includes(parsed.hostname))fail(`${label}: use a GitHub, GitLab or Bitbucket repository.`);
 return parsed;
}
export function canonicalTeamRepository(value){
 const parsed=cleanUrl(value,'Team repository');
 let path=parsed.pathname.replace(/\/+$/,'').replace(/\.git$/,'');
 const parts=path.split('/').filter(Boolean);
 if(parts.length<2||parts.length>8||(parsed.hostname!=='gitlab.com'&&parts.length!==2)||parts.some(p=>!/^[-\w.]+$/.test(p)||['.','..','-'].includes(p)))fail('Enter the repository root URL, not a branch, commit, settings or pull-request page.');
 if(parsed.hostname==='github.com')path=path.toLowerCase();
 return parsed.origin+path;
}
export function validateRepositoryAssignment(input){
 if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(k=>!['url','ownerEmail'].includes(k)))fail('Provide only the team repository URL and managing Git account email.');
 const url=canonicalTeamRepository(input.url),ownerEmail=typeof input.ownerEmail==='string'?input.ownerEmail.trim().toLowerCase():'';
 if(ownerEmail&&(ownerEmail.length>254||! /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ownerEmail)))fail('Enter a valid contact email or leave it blank.');
 return {url,...(ownerEmail?{ownerEmail}:{})};
}
export function teamContributionUrl(value,repositoryUrl){
 const repository=canonicalTeamRepository(repositoryUrl),parsed=cleanUrl(value,'Your contribution link'),base=new URL(repository);
 const path=parsed.hostname==='github.com'?parsed.pathname.toLowerCase():parsed.pathname;
 if(parsed.origin===base.origin&&path.replace(/\/+$/,'')===base.pathname)fail('Use a specific commit or pull-request link, not a repository or branch URL.');
 if(parsed.origin!==base.origin||!path.startsWith(base.pathname+'/'))fail('Your commit or pull request must belong to the assigned team repository.');
 const suffix=path.slice(base.pathname.length),hash='[a-fA-F0-9]{7,64}',id='[1-9][0-9]*';
 const pattern=parsed.hostname==='github.com'?`^/(?:commit/${hash}|pull/${id})/?$`:parsed.hostname==='gitlab.com'?`^/-/(?:commit/${hash}|merge_requests/${id})/?$`:`^/(?:commits/${hash}|pull-requests/${id})/?$`;
 if(!new RegExp(pattern).test(suffix))fail('Use a specific commit or pull-request link, not a repository or branch URL.');
 return parsed.href;
}
export function repositorySubmission(repository,proof){
 if(!repository?.url)throw Object.assign(Error('Your team repository has not been assigned. Ask CC/MC to set it up before submitting. Your code and learning notes can still be saved.'),{status:409});
 if(proof.repositoryUrl&&canonicalTeamRepository(proof.repositoryUrl)!==repository.url)fail('This repository differs from the one assigned by CC/MC. Refresh your team repository before submitting.');
 return {repositoryUrl:repository.url,repositoryVersion:repository.version,repositoryPolicy:teamRepositoryPolicy,contributionUrl:teamContributionUrl(proof.contributionUrl,repository.url)};
}
export function publicTeamRepository(row,staff=false){
 if(!row)return null;
 return {url:row.url,version:row.version,assignedBy:row.updatedBy,assignedAt:row.updatedAt,verified:row.verification?.provider==='github',verifiedAt:row.verification?.verifiedAt,projectLinked:row.projectLinkedVersion===row.version,...(staff?{ownerEmail:row.ownerEmail,githubLogin:row.verification?.login}:{} )};
}
