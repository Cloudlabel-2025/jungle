import { notFound } from "next/navigation";
import { collegePage } from "@/lib/college-request.js";
import { isWorkspaceScreen, validProgrammeScreen } from "@/lib/workspace-navigation.js";
import WorkspaceScreen from "@/components/WorkspaceScreen";
import CollegeManagementPage from "@/components/CollegeManagementPage";
export const dynamic="force-dynamic";
export default async function CollegeToolPage({params}) {
  const {screen}=await params;
  if(!isWorkspaceScreen("CENTRE_COMMAND",screen)&&!validProgrammeScreen("CENTRE_COMMAND",screen))notFound();
  return collegePage(()=>screen==="college-management"?<CollegeManagementPage role="CENTRE_COMMAND"/>:<WorkspaceScreen key={screen} screen={screen}/>);
}
