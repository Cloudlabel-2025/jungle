import { researchThread } from "./research-thread.js";

const marker="[Research investigation v1]\n";
const text=(v,max=2000)=>{if(typeof v!=="string"||v.length>max)throw Error("Invalid investigation text.");return v;};
const list=(v,max)=>{if(!Array.isArray(v)||v.length>max)throw Error("Invalid investigation cards.");return v;};
const id=v=>{if(typeof v!=="string"||!/^c[0-9]{1,8}$/.test(v))throw Error("Invalid claim card.");return v;};
const https=value=>{const raw=text(value);let u;try{u=new URL(raw);}catch{throw Error("Add the complete HTTPS source URL.");}if(u.protocol!=="https:"||u.username||u.password)throw Error("Use an HTTPS source URL.");return u.href;};

export function investigationState(raw) {
  if(!raw||typeof raw!=="object"||Array.isArray(raw)||raw.version!==1)throw Error("Invalid research investigation.");
  if(JSON.stringify(raw).length>7000)throw Error("Your case board is full. Shorten the excerpts while keeping the source links.");
  const claims=list(raw.claims||[],6).map(c=>({id:id(c.id),text:text(c.text,1000),verdict:["supported","challenged","unresolved"].includes(c.verdict)?c.verdict:"unresolved"}));
  if(new Set(claims.map(c=>c.id)).size!==claims.length)throw Error("Claim cards must be unique.");
  const evidence=list(raw.evidence||[],12).map(e=>{
    if(typeof e.id!=="string"||!/^e[0-9]{1,8}$/.test(e.id))throw Error("Invalid source card.");
    if(e.claimId&&!claims.some(c=>c.id===e.claimId))throw Error("Connect evidence to a claim on this board.");
    if(!["supports","challenges","unclear"].includes(e.relation))throw Error("Choose the relationship to the claim.");
    return {id:e.id,url:e.url?https(e.url):"",quote:text(e.quote,2000),claimId:e.claimId||"",relation:e.relation};
  });
  if(new Set(evidence.map(e=>e.id)).size!==evidence.length)throw Error("Source cards must be unique.");
  const tests=list(raw.tests||[],6).map(t=>{
    if(!claims.some(c=>c.id===t.claimId)||!evidence.some(e=>e.id===t.evidenceId&&e.claimId===t.claimId))throw Error("A test must use evidence connected to its claim.");
    return {claimId:t.claimId,evidenceId:t.evidenceId,prediction:text(t.prediction,1000),observed:text(t.observed,2000)};
  });
  const station=["hunt","test","resolve"].includes(raw.station)?raw.station:"hunt";
  let activeTest=null;
  if(raw.activeTest) {
    const t=raw.activeTest;
    if(!claims.some(c=>c.id===t.claimId)||!evidence.some(e=>e.id===t.evidenceId&&e.claimId===t.claimId))throw Error("Choose a connected claim and source for this check.");
    activeTest={claimId:t.claimId,evidenceId:t.evidenceId,prediction:text(t.prediction,1000)};
  }
  const capture={};
  for(const key of ["claim","source","quote","prediction","observed"])capture[key]=text(raw.capture?.[key]||"",2000);
  return {version:1,station,url:text(raw.url||""),claims,evidence,tests,activeTest,finding:text(raw.finding||"",3000),reflection:text(raw.reflection||"",3000),capture,focusClaim:claims.some(c=>c.id===raw.focusClaim)?raw.focusClaim:"",focusEvidence:evidence.some(e=>e.id===raw.focusEvidence)?raw.focusEvidence:""};
}
export function investigationChecks(raw,originals=[]) {
  const s=investigationState(raw);let link=false;
  try{researchThread(s.url,originals);link=true;}catch{}
  const claims=s.claims.length>=2&&s.claims.every(c=>c.text.trim().length>=12);
  const evidence=s.evidence.length>=2&&s.evidence.every(e=>e.url&&e.quote.trim().length>=12&&e.claimId);
  const connected=s.claims.every(c=>s.evidence.some(e=>e.claimId===c.id));
  const tested=s.tests.length>0&&s.tests.every(t=>t.prediction.trim().length>=12&&t.observed.trim().length>=12);
  const finding=Boolean(s.finding.trim()&&s.reflection.trim());
  const uniqueClaims=new Set(s.claims.map(c=>c.text.trim().toLowerCase())).size===s.claims.length;
  const uniqueEvidence=new Set(s.evidence.map(e=>`${e.url}\n${e.quote.toLowerCase()}`)).size===s.evidence.length;
  const independent=s.evidence.every(e=>{try{return new URL(e.url).hostname!==new URL(s.url).hostname;}catch{return false;}});
  const detailed=[s.finding,s.reflection].every(v=>(v.match(/[\p{L}\p{N}]+/gu)||[]).length>=12);
  const complete=Boolean(link&&claims&&evidence&&connected&&tested&&finding);
  return {link,claims,evidence,connected,tested,finding,complete,effort:complete&&uniqueClaims&&uniqueEvidence&&independent&&detailed};
}
export function requireInvestigation(raw,originals=[]) {
  const s=investigationState(raw),checks=investigationChecks(s,originals);
  const missing=Object.entries({link:"a fresh AI conversation link",claims:"two actual claim cards",evidence:"two source excerpts connected to claims",connected:"evidence for each claim",tested:"a recorded prediction and observation",finding:"your finding and what changed"}).filter(([key])=>!checks[key]).map(([,label])=>label);
  if(missing.length)throw Error(`Finish your investigation: ${missing.join("; ")}.`);
  s.url=researchThread(s.url,originals);
  s.finding=s.finding.trim();s.reflection=s.reflection.trim();
  s.claims=s.claims.map(c=>({...c,text:c.text.trim()}));
  s.evidence=s.evidence.map(e=>({...e,quote:e.quote.trim()}));
  s.tests=s.tests.map(t=>({...t,prediction:t.prediction.trim(),observed:t.observed.trim()}));
  s.capture={claim:"",source:"",quote:"",prediction:"",observed:""};
  s.focusClaim="";s.focusEvidence="";s.station="resolve";
  s.activeTest=null;
  return s;
}
export function investigationAnswers(raw,fields) {
  const s=requireInvestigation(raw);
  const claims=s.claims.map(c=>`${c.id}: ${c.text}`).join("\n");
  const links=s.evidence.map(e=>`${e.id} ${e.relation} ${e.claimId}: “${e.quote}” — ${e.url}`).join("\n");
  const tests=s.tests.map(t=>`${t.claimId} checked against ${t.evidenceId}. Prediction: ${t.prediction}\nObserved: ${t.observed}`).join("\n");
  const verdicts=s.claims.map(c=>`${c.id}: ${c.verdict}`).join("\n");
  const values={url:s.url,scene:"Original research revisited through these captured claims:\n"+claims,need:"Claims selected for investigation:\n"+claims,frame:claims,integrate:links,reason:verdicts+"\n"+s.finding,experiment:tests,evidence:marker+JSON.stringify(s),how:tests+"\nFinding: "+s.finding,concept:"Claim-to-evidence map:\n"+links+"\nResolutions:\n"+verdicts,takeaway:s.finding,reflection:s.reflection};
  return Object.fromEntries(fields.map(k=>[k,values[k]||s.finding]));
}
export const isInvestigation=value=>typeof value==="string"&&value.startsWith(marker);
export function readInvestigation(value){if(!isInvestigation(value))return null;return investigationState(JSON.parse(value.slice(marker.length)));}
export function displayInvestigation(value) {
  if(!isInvestigation(value))return value;
  try{const s=readInvestigation(value);return ["Research investigation",...s.claims.map(c=>`${c.id} · ${c.verdict}: ${c.text}`),...s.evidence.map(e=>`${e.id} → ${e.claimId} (${e.relation})\n${e.quote}\n${e.url}`),...s.tests.map(t=>`Test ${t.claimId} / ${t.evidenceId}\nPrediction: ${t.prediction}\nObserved: ${t.observed}`),`Finding: ${s.finding}`,`What changed: ${s.reflection}`].join("\n\n");}catch{return "Saved investigation needs review.";}
}
