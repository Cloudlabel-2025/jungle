const eventName = "codewild:session-ended",
  channelName = "codewild-session";
const currentKind = () =>
  typeof window !== "undefined" &&
  /^\/platform(?:\/|$)/.test(window.location?.pathname || "")
    ? "platform"
    : "college";
export function publishSessionEnd(kind = currentKind()) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(eventName, { detail: { kind } }));
  try {
    const channel = new BroadcastChannel(channelName);
    channel.postMessage({ type: "SESSION_ENDED", kind });
    channel.close();
  } catch {
    try {
      localStorage.setItem(
        eventName,
        JSON.stringify({ kind, nonce: `${Date.now()}:${Math.random()}` }),
      );
      localStorage.removeItem(eventName);
    } catch {}
  }
}
export function watchSessionEnd(callback) {
  if (typeof window === "undefined") return () => {};
  const storage = (event) => {
    if (event.key === eventName && event.newValue) {
      try {
        if (JSON.parse(event.newValue).kind === currentKind()) callback();
      } catch {}
    }
  };
  const local = (event) => {
    if (event.detail?.kind === currentKind()) callback();
  };
  window.addEventListener(eventName, local);
  window.addEventListener("storage", storage);
  let channel;
  try {
    channel = new BroadcastChannel(channelName);
    channel.onmessage = (event) => {
      if (
        event.data?.type === "SESSION_ENDED" &&
        event.data.kind === currentKind()
      )
        callback();
    };
  } catch {}
  return () => {
    window.removeEventListener(eventName, local);
    window.removeEventListener("storage", storage);
    channel?.close();
  };
}
