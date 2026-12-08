"use client";
import Link from "next/link";
import { useRouter as nextRouter } from "next/navigation";
import { createContext, useContext } from "react";
import { scopedWorkspaceHref } from "@/lib/global-cc-path.js";
import { runtimeDocumentHref } from "@/lib/runtime-navigation.js";
import { collegePortalHref } from "@/lib/college-portal-path.js";
export const GlobalWorkspaceContext = createContext(null);
export const CollegePortalContext = createContext(null);
export function WorkspaceAnchor({ href, ...props }) {
  const context = useContext(GlobalWorkspaceContext),
    portal = useContext(CollegePortalContext);
  return (
    <a
      href={collegePortalHref(scopedWorkspaceHref(href, context), portal)}
      {...props}
    />
  );
}
export default function WorkspaceLink({ href, ...props }) {
  const context = useContext(GlobalWorkspaceContext);
  const portal = useContext(CollegePortalContext);
  const destination = collegePortalHref(
    scopedWorkspaceHref(href, context),
    portal,
  );
  const runtimeHref = runtimeDocumentHref(destination);
  if (runtimeHref) {
    const anchorProps = { ...props };
    for (const key of [
      "prefetch",
      "replace",
      "scroll",
      "shallow",
      "locale",
      "onNavigate",
      "as",
    ])
      delete anchorProps[key];
    return <a href={runtimeHref} {...anchorProps} />;
  }
  return <Link href={destination} {...props} />;
}
export function useWorkspaceRouter() {
  const router = nextRouter(),
    context = useContext(GlobalWorkspaceContext),
    portal = useContext(CollegePortalContext);
  const scope = (href) =>
    collegePortalHref(scopedWorkspaceHref(href, context), portal);
  return {
    ...router,
    push: (href, ...args) => {
      const destination = scope(href);
      const runtimeHref = runtimeDocumentHref(destination);
      if (runtimeHref && !window.crossOriginIsolated)
        return window.location.assign(runtimeHref);
      return router.push(destination, ...args);
    },
    replace: (href, ...args) => {
      const destination = scope(href);
      const runtimeHref = runtimeDocumentHref(destination);
      if (runtimeHref && !window.crossOriginIsolated)
        return window.location.replace(runtimeHref);
      return router.replace(destination, ...args);
    },
    prefetch: (href, ...args) => router.prefetch(scope(href), ...args),
  };
}
