import { cache } from "react";
import { currentPlatformAdmin } from "./platform-session.js";
import { globalCCWorkspace } from "./global-cc.js";

// React memoizes only within this server render, never across accounts or requests.
export const globalCCPageContext=cache(async(collegeId,cohortId)=>{
  const admin=await currentPlatformAdmin();
  if(!admin||admin.mustChangePassword)return null;
  return globalCCWorkspace(admin._id,collegeId,cohortId);
});
