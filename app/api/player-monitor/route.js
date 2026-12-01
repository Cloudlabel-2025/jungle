import { collegeRoute } from "@/lib/college-request.js";
import { currentUser } from "@/lib/auth.js";
import { allowedWriteOrigin } from "@/lib/request-origin.js";
import { boundedJson } from "@/lib/request-body.js";
import {
  monitorAction,
  monitorPulse,
  monitorRecordings,
  monitorRoster,
} from "@/lib/player-monitor.js";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
async function handle(request) {
  const headers = { "Cache-Control": "private, no-store" };
  try {
    const actor = await currentUser();
    if (!actor || actor.mustChangePassword)
      throw Object.assign(Error("Sign in with your permanent password."), {
        status: 401,
      });
    const q = new URL(request.url).searchParams;
    let result;
    if (request.method === "POST") {
      if (!allowedWriteOrigin(request, null))
        throw Object.assign(Error("Cross-origin writes are not allowed."), {
          status: 403,
        });
      const body = await boundedJson(request, 2048);
      result =
        body.action === "pulse"
          ? await monitorPulse(actor, body)
          : await monitorAction(actor, body);
    } else
      result =
        q.get("view") === "recordings"
          ? await monitorRecordings(
              actor,
              q.get("userId"),
              q.get("recordingId"),
            )
          : await monitorRoster(actor);
    return Response.json(result, { headers });
  } catch (error) {
    return Response.json(
      {
        error: error.status
          ? error.message
          : "Monitoring is temporarily unavailable. Your game and saved work are unaffected.",
      },
      { status: error.status || 503, headers },
    );
  }
}
export const GET = collegeRoute(handle);
export const POST = collegeRoute(handle);
