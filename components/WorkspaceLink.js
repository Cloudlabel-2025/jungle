"use client";
import Link from "next/link";
import { useRouter as nextRouter } from "next/navigation";
import { createContext, useContext } from "react";
import { scopedWorkspaceHref } from "@/lib/global-cc-path.js";
export const GlobalWorkspaceContext = createContext(null);
export function WorkspaceAnchor({href,...props}) {
 const context=useContext(GlobalWorkspaceContext);return <a href={scopedWorkspaceHref(href,context)} {...props}/>;
}
export default function WorkspaceLink({ href, ...props }) {
  const context = useContext(GlobalWorkspaceContext);
  return <Link href={scopedWorkspaceHref(href, context)} {...props} />;
}
export function useWorkspaceRouter() {
  const router = nextRouter(),
    context = useContext(GlobalWorkspaceContext);
  return {
    ...router,
    push: (href, ...args) =>
      router.push(scopedWorkspaceHref(href, context), ...args),
    replace: (href, ...args) =>
      router.replace(scopedWorkspaceHref(href, context), ...args),
    prefetch: (href, ...args) =>
      router.prefetch(scopedWorkspaceHref(href, context), ...args),
  };
}
