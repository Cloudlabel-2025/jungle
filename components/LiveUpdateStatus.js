"use client";
export default function LiveUpdateStatus({ status }) {
  const messages = {
    live: "Updates connected",
    checking: "Checking current access…",
    retrying:
      "Reconnecting. Your unsent text is retained; nothing is sent automatically.",
    offline:
      "Offline. Reconnect to view current private content. Nothing is sent automatically.",
    paused: "Checking access when you return…",
    "access-ended": "Access ended. Sign in or refresh your workspace.",
  };
  return (
    <p className="quest-update-status" role="status" aria-live="polite">
      {messages[status] || messages.checking}
    </p>
  );
}
