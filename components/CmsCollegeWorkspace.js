"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Bell, X } from "lucide-react";
import fetch from "@/lib/college-fetch.js";
import { cmsNeedsSnapshot, createCmsStateLoader } from "@/lib/cms-state-loader.js";
import { WorkspaceContext } from "./WorkspaceContext";
import CmsShell from "./CmsShell";
import Link from "./WorkspaceLink";
import {watchSessionEnd} from "@/lib/session-privacy.js";
import StaffHelpInbox, { useStaffHelpInbox, StaffHelpButton, StaffHelpBanner } from "./StaffHelpInbox";

export default function CmsCollegeWorkspace({college,globalWorkspace,screen,initialUser,initialTime,children}) {
  const [ended,setEnded]=useState(false);
  const [data,setData]=useState(null),[error,setError]=useState(""),[toast,setToast]=useState(null),[clock,setClock]=useState(new Date(initialTime));
  const needsSnapshot=cmsNeedsSnapshot(screen),enabled=useRef(needsSnapshot);enabled.current=needsSnapshot;
  const notify=useCallback((message,type="success",options={})=>setToast({message,type,...options}),[]);
  const loader=useRef(null);
  if(!loader.current)loader.current=createCmsStateLoader({
    load:async signal=>{const response=await fetch("/api/state",{cache:"no-store",signal});const result=await response.json();if(response.status===401){window.location.assign("/platform");throw new Error("Sign in to CMS again.");}if(!response.ok)throw new Error(result.error||"Unable to load college data.");return result;},
    onData:result=>{setData(result);setClock(new Date(result.serverTime));setError("");},onError:failure=>setError(failure.message),
  });
  const refresh=useCallback(force=>enabled.current?loader.current.refresh(force):Promise.resolve(),[]);
  useEffect(()=>{
    if(!needsSnapshot){loader.current.cancel();return;}
    refresh(true);
    const resume=()=>{if(document.visibilityState==="visible")refresh();};
    const timer=setInterval(resume,30000+Math.floor(Math.random()*2000));
    document.addEventListener("visibilitychange",resume);
    return()=>{clearInterval(timer);document.removeEventListener("visibilitychange",resume);loader.current.cancel();};
  },[needsSnapshot,refresh]);
  useEffect(()=>{const timer=setInterval(()=>setClock(new Date()),15000);return()=>clearInterval(timer);},[]);
  useEffect(()=>{if(!toast)return;const timer=setTimeout(()=>setToast(null),toast.duration||5000);return()=>clearTimeout(timer);},[toast]);
  const act=useCallback(async(route,body,message="Action recorded by the server.",{throwOnError=false,backgroundRefresh=false}={})=>{
    try {
      const response=await fetch(`/api/${route}`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)}),result=await response.json();
      if(!response.ok)throw Object.assign(new Error(result.error||"Unable to save changes."),{code:result.code,draftConflict:result.draftConflict});
      if(backgroundRefresh)void refresh(true);else await refresh(true);
      if(message)notify(message);return result;
    }catch(failure){notify(failure.message,"error");if(throwOnError)throw failure;return false;}
  },[refresh,notify]);
  const user=data?.user||initialUser;
  useEffect(()=>watchSessionEnd(()=>{loader.current.cancel();setData(null);setEnded(true);}),[]);
  const helpScope=`${globalWorkspace.collegeId}:${globalWorkspace.cohortId}:${user?._id}`;
  const staffHelp=useStaffHelpInbox({user,scopeKey:helpScope});
  if(ended)return <main className="panel"><h1>CMS session ended</h1><button className="btn" onClick={()=>window.location.assign("/platform")}>Sign in again</button></main>;
  return <WorkspaceContext.Provider value={{data,user,act,clock,notify,error,refresh}}><CmsShell admin={{name:globalWorkspace.adminName||initialUser.name,email:globalWorkspace.adminEmail||initialUser.email}} scope={globalWorkspace} college={college} screen={screen} actions={<><StaffHelpButton help={staffHelp}/><Link prefetch={false} className="pa-icon" href="/centre-command/notifications" aria-label={`Notifications (${data?.notifications?.unread||0} unread)`}><Bell size={18}/></Link></>}>
    {error&&needsSnapshot&&<div className="pa-error" role="alert">{error}<button className="pa-text-link" onClick={()=>refresh(true)}>Try again</button></div>}
    {!data&&!error&&needsSnapshot&&<div className="cms-loading" role="status">Loading college data…</div>}
    <StaffHelpBanner help={staffHelp} compact={screen!=="dashboard"}/>
    <div hidden={!staffHelp.open} inert={!staffHelp.open||undefined}><StaffHelpInbox key={helpScope} help={staffHelp}/></div>
    <div className="workspace-page-content" hidden={staffHelp.open} inert={staffHelp.open||undefined}>{children}</div>
    {toast&&<div className={`toast ${toast.type}`} role={toast.type==="error"?"alert":"status"}>{toast.message}{toast.href&&<Link prefetch={false} href={toast.href}>{toast.label}</Link>}<button className="pa-icon" aria-label="Dismiss notification" onClick={()=>setToast(null)}><X size={16}/></button></div>}
  </CmsShell></WorkspaceContext.Provider>;
}
