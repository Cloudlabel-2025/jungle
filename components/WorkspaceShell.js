"use client";
import { useSelectedLayoutSegment } from "next/navigation";
import dynamic from "next/dynamic";
import { GlobalWorkspaceContext, CollegePortalContext } from "./WorkspaceLink";
import CmsCollegeWorkspace from "./CmsCollegeWorkspace";
const Arena = dynamic(() => import("./Arena"));

// Layouts survive screen navigation. Keep the authenticated session's data,
// polling and header here; page-specific forms still unmount with their page.
export default function WorkspaceShell({ children, ...props }) {
  const screen = useSelectedLayoutSegment();
  return (
    <CollegePortalContext.Provider value={props.collegePortal || null}>
      <GlobalWorkspaceContext.Provider value={props.globalWorkspace}>
        {props.globalWorkspace ? (
          <CmsCollegeWorkspace
            key={`${props.globalWorkspace.collegeId}:${props.globalWorkspace.cohortId}`}
            {...props}
            screen={screen}
          >
            {children}
          </CmsCollegeWorkspace>
        ) : (
          <Arena {...props} screen={screen}>
            {children}
          </Arena>
        )}
      </GlobalWorkspaceContext.Provider>
    </CollegePortalContext.Provider>
  );
}
