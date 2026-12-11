import { collegeRoute } from "@/lib/college-request.js";
import { currentUser } from "@/lib/auth.js";
import { boundedJson } from "@/lib/request-body.js";
import { allowedWriteOrigin } from "@/lib/request-origin.js";
import {
  discussionAction,
  discussionSnapshot,
} from "@/lib/group-discussion.js";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
const headers = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
};
async function handle(request) {
  try {
    const user = await currentUser();
    if (!user)
      throw Object.assign(new Error("Please sign in."), { status: 401 });
    if (request.method === "GET")
      return Response.json(
        await discussionSnapshot(
          user,
          new URL(request.url).searchParams.get("week"),
        ),
        { headers },
      );
    if (!allowedWriteOrigin(request))
      throw Object.assign(new Error("Cross-origin commands are not allowed."), {
        status: 403,
      });
    const { action, ...body } = await boundedJson(request, 16000);
    return Response.json(await discussionAction(user, action, body), {
      headers,
    });
  } catch (error) {
    return Response.json(
      {
        error: error.status
          ? error.message
          : "Group discussion is unavailable. Please retry.",
      },
      { status: error.status || 503, headers },
    );
  }
}
export const GET = collegeRoute(handle);
export const POST = collegeRoute(handle);
