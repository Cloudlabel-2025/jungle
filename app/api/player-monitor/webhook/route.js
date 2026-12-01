import { WebhookReceiver } from "livekit-server-sdk";
import { contextForCollege } from "@/lib/college-registry.js";
import { runWithCollege, tenancyEnabled } from "@/lib/college-context.js";
import { monitorWebhook } from "@/lib/player-monitor.js";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function POST(request) {
  if (!process.env.LIVEKIT_API_KEY || !process.env.LIVEKIT_API_SECRET)
    return new Response(null, { status: 503 });
  let event;
  try {
    if (Number(request.headers.get("content-length")) > 100000)
      return new Response(null, { status: 413 });
    const reader = request.body?.getReader();
    if (!reader) return new Response(null, { status: 400 });
    const chunks = [];
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > 100000) {
        await reader.cancel();
        return new Response(null, { status: 413 });
      }
      chunks.push(value);
    }
    const raw = Buffer.concat(chunks).toString("utf8");
    event = await new WebhookReceiver(
      process.env.LIVEKIT_API_KEY,
      process.env.LIVEKIT_API_SECRET,
    ).receive(raw, request.headers.get("authorization"));
  } catch {
    return new Response(null, { status: 401 });
  }
  try {
    const room = event.room?.name || event.egressInfo?.roomName;
    const match = room?.match(/^vow-monitor-([A-Za-z0-9_-]+)-([a-f0-9-]{36})$/);
    if (!match) return new Response(null, { status: 204 });
    const collegeId = Buffer.from(match[1], "base64url").toString();
    if (tenancyEnabled()) {
      try {
        const context = await contextForCollege({ _id: collegeId });
        await runWithCollege(context, () => monitorWebhook(event));
      } catch (error) {
        if (error.status === 403 || error.status === 404) {
          const { stopMonitorRoom } =
            await import("@/lib/player-monitor-media.js");
          await stopMonitorRoom(room);
        } else throw error;
      }
    } else if (collegeId === "local") await monitorWebhook(event);
    return new Response(null, { status: 204 });
  } catch {
    return new Response(null, { status: 503 });
  }
}
