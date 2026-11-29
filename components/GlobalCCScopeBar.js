"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Building2, GraduationCap, LoaderCircle } from "lucide-react";
import { platformApi, platformWorkspaceOptions } from "@/lib/platform-client.js";
import { cmsHomeHref, cmsSwitchHref } from "@/lib/cms-navigation.js";
export default function GlobalCCScopeBar({scope,college,screen="dashboard",onCollegeChange,onCohortChange}) {
  const router=useRouter(),sequence=useRef(0);
  const [search,setSearch]=useState(""),[colleges,setColleges]=useState([]),[cohorts,setCohorts]=useState([]),[error,setError]=useState(""),[switching,setSwitching]=useState(false);
  useEffect(()=>{const controller=new AbortController(),timer=setTimeout(()=>{platformApi(`colleges?picker=1&search=${encodeURIComponent(search)}`,{signal:controller.signal}).then(r=>{setColleges(r.colleges);setError("");}).catch(e=>{if(e.name!=="AbortError")setError(e.message);});},200);return()=>{clearTimeout(timer);controller.abort();};},[search]);
  useEffect(()=>{const controller=new AbortController();setCohorts([]);if(scope?.collegeId)platformWorkspaceOptions(scope.collegeId,{signal:controller.signal}).then(r=>setCohorts(r.cohorts)).catch(e=>{if(e.name!=="AbortError")setError(e.message);});return()=>{controller.abort();sequence.current++;};},[scope?.collegeId]);
  async function switchCollege(id){
    if(id===scope?.collegeId)return;const generation=++sequence.current;setSwitching(true);setError("");
    try {
      if(!id){if(onCollegeChange)await onCollegeChange("");else router.push("/platform");return;}
      const row=colleges.find(c=>c.id===id);
      if(row?.status!=="ACTIVE"){if(onCollegeChange)await onCollegeChange(id,{inactive:true});else router.push(cmsHomeHref("colleges",{collegeId:id}));return;}
      const options=await platformWorkspaceOptions(id);if(generation!==sequence.current)return;
      if(onCollegeChange)await onCollegeChange(id,options);
      else if(options.cohorts.length){const cohort=options.cohorts.find(c=>c.id===scope?.cohortId)||options.cohorts[0];router.push(cmsSwitchHref({collegeId:id,cohortId:cohort.id},screen));}
      else router.push(cmsHomeHref("colleges",{collegeId:id}));
    }catch(e){if(generation===sequence.current)setError(e.message);}finally{if(generation===sequence.current)setSwitching(false);}
  }
  return <section className="global-cc-scope" aria-label="CMS college and cohort" aria-busy={switching}>
    <label className="cms-college-picker"><Building2 size={16}/><span className="sr-only">College</span><select aria-label="Switch college" value={scope?.collegeId||""} disabled={switching} onChange={e=>switchCollege(e.target.value)}><option value="">All colleges</option>{scope?.collegeId&&!colleges.some(c=>c.id===scope.collegeId)&&<option value={scope.collegeId}>{college?.name||"Selected college"}</option>}{colleges.map(c=><option key={c.id} value={c.id}>{c.name}{c.status!=="ACTIVE"?` · ${c.status.toLowerCase()}`:""}</option>)}</select></label>
    <label className="cms-cohort-picker"><GraduationCap size={16}/><span className="sr-only">Cohort</span><select aria-label="Switch cohort" value={scope?.cohortId||""} disabled={!scope?.collegeId||!cohorts.length||switching||Boolean(college?.status&&college.status!=="ACTIVE")} onChange={e=>onCohortChange?onCohortChange(e.target.value):router.push(cmsSwitchHref({...scope,cohortId:e.target.value},screen))}>{!scope?.cohortId&&<option value="">{scope?.collegeId?"Select cohort":"Select a college first"}</option>}{scope?.cohortId&&!cohorts.some(c=>c.id===scope.cohortId)&&<option value={scope.cohortId}>{scope.cohortName||"Selected cohort"}</option>}{cohorts.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
    <label className="cms-college-search"><span className="sr-only">Find a college</span><input aria-label="Find a college" placeholder="Find college…" value={search} onChange={e=>setSearch(e.target.value)}/></label>
    <span className="cms-scope-note">{switching?<><LoaderCircle size={14}/>Switching college…</>:"One portal · All colleges"}</span>{error&&<p role="alert">{error}</p>}
  </section>;
}
