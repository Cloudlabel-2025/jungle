"use client";
import { useEffect, useState } from "react";
import {
  retryWorkBlocked,
  retryDiscardKey,
} from "@/lib/academy-retry-client.js";
export default function useRetryDiscard(workId) {
  const [blocked, setBlocked] = useState(() => retryWorkBlocked(workId));
  useEffect(() => {
    const update = (event) => {
      if (event.type === "storage" && event.key !== retryDiscardKey(workId))
        return;
      setBlocked(retryWorkBlocked(workId));
    };
    window.addEventListener("vow:retry-state", update);
    window.addEventListener("storage", update);
    return () => {
      window.removeEventListener("vow:retry-state", update);
      window.removeEventListener("storage", update);
    };
  }, [workId]);
  return blocked;
}
