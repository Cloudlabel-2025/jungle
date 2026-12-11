import {teamContributionUrl} from './team-repository.js';

export const buildHandInLimits={summary:{min:30,max:4000},tests:{min:20,max:8000}};
export function buildHandInChecks({summary='',tests='',contributionUrl='',deploymentUrl='',level,repository,codeChecks=[]}){
  const length=(value,limit)=>value.trim().length>=limit.min&&value.length<=limit.max;
  let gitMessage='Ask CC/MC to assign your team repository. Your code and notes are safe.';
  let git=false;
  if(repository?.url&&!contributionUrl.trim())gitMessage='Add your own commit or pull-request link. Use “First time? Show me how” below the link field for help.';
  else if(repository?.url)try{teamContributionUrl(contributionUrl,repository.url);git=true;}catch(error){gitMessage=error.message;}
  let deployment=true;try{const url=new URL(deploymentUrl);deployment=deploymentUrl.trim().length>=8&&deploymentUrl.length<=1000&&url.protocol==='https:'&&!url.username&&!url.password;}catch{deployment=false;}
  return [...codeChecks,
    {id:'learning',label:'What I learnt',passed:length(summary,buildHandInLimits.summary),message:'Explain what you changed and why in 30–4000 characters.'},
    {id:'tests',label:'What I tested',passed:length(tests,buildHandInLimits.tests),message:'Describe a test you ran and its result in 20–8000 characters.'},
    {id:'git',label:'My Git contribution',passed:git,message:gitMessage},
    ...(level>=9?[{id:'deployment',label:'Live application',passed:deployment,message:'Add your deployed application’s HTTPS URL.'}]:[])];
}
