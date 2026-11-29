import { redirect, notFound } from "next/navigation";
import {globalCCPageContext} from "@/lib/global-cc-page-context.js";
import { runWithCollege } from "@/lib/college-context.js";
import { publicPlayer } from "@/lib/player-stage.js";
import WorkspaceShell from "@/components/WorkspaceShell";
import "@/app/platform/platform.css";
export const dynamic="force-dynamic";
export default async function CollegeWorkspaceLayout({params,children}) {
  const {collegeId,cohortId}=await params;let context;
  try{context=await globalCCPageContext(collegeId,cohortId);}catch(error){if([400,404].includes(error.status))notFound();if(error.status===403)redirect(`/platform?college=${encodeURIComponent(collegeId)}`);throw error;}
  if(!context)redirect("/platform");
  return runWithCollege(context,async()=> <WorkspaceShell college={{id:context.college._id,name:context.college.name,slug:context.college.slug,status:context.college.status}} tenancy globalWorkspace={context.globalCC} workspace="centre-command" initialUser={JSON.parse(JSON.stringify(await publicPlayer(context.globalCCUser)))} initialTime={new Date().toISOString()} demo={false}>{children}</WorkspaceShell>);
}
