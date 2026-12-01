"use client";
import fetch from "@/lib/college-fetch.js";
export async function monitorApi(body, query = "") {
  const response = await fetch(
    `/api/player-monitor${query}`,
    body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
          cache: "no-store",
        }
      : { cache: "no-store" },
  );
  const value = await response.json();
  if (!response.ok)
    throw Error(value.error || "Monitoring is temporarily unavailable.");
  return value;
}
