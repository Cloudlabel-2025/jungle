"use client";
import {publishSessionEnd} from "./session-privacy.js";
const workspaceReads=new Map();
export async function platformWorkspaceOptions(collegeId,{signal}={}) {
  const path=`colleges/${encodeURIComponent(collegeId)}/workspace`;
  if(!workspaceReads.has(path)) {
    const pending=platformApi(path,{signal:AbortSignal.timeout(15000)}).finally(()=>{if(workspaceReads.get(path)===pending)workspaceReads.delete(path);});workspaceReads.set(path,pending);
  }
  const result=await workspaceReads.get(path);
  if(signal?.aborted)throw new DOMException("Request cancelled.","AbortError");
  return result;
}
export async function platformApi(path, { body, method = body ? "POST" : "GET", signal } = {}) {
  const response = await fetch(`/api/platform/${path}`, { method, cache: "no-store", signal,
    ...(body ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}) });
  const result = await response.json();
  if (!response.ok) throw Object.assign(new Error(result.error || "Unable to complete this action."), { status: response.status });
  if(path==="auth/logout"&&method==="POST")publishSessionEnd("platform");
  return result;
}
