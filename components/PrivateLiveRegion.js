"use client";
import { useEffect, useRef } from "react";
export default function PrivateLiveRegion({ ready, children }) {
  const node = useRef(null);
  useEffect(() => {
    // Hide synchronously before a page enters the back/forward cache.
    const hide = () => {
      if (node.current) node.current.hidden = true;
    };
    const visibility = () => {
      if (document.visibilityState === "hidden") hide();
    };
    window.addEventListener("pagehide", hide);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      window.removeEventListener("pagehide", hide);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, []);
  return (
    <div className="live-private-region" ref={node} hidden={!ready}>
      {children}
    </div>
  );
}
