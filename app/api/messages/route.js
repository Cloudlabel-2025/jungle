import { collegeRoute } from "@/lib/college-request.js";
import { currentUser } from "@/lib/auth.js";
import { allowedWriteOrigin } from "@/lib/request-origin.js";
import { boundedJson } from "@/lib/request-body.js";
import { sendTeamMessage, teamMessagesSnapshot } from "@/lib/team-messages.js";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
async function handle(request) {
  const headers = { "Cache-Control": "private, no-store" };
  try {
    const user = await currentUser();
    if (!user || user.mustChangePassword)
      throw Object.assign(
        Error("Please sign in with your permanent password."),
        { status: 401 },
      );
    if (request.method === "POST" && !allowedWriteOrigin(request, null))
      throw Object.assign(Error("Cross-origin writes are not allowed."), {
        status: 403,
      });
    const result =
      request.method === "POST"
        ? await sendTeamMessage(user, await boundedJson(request, 12000))
        : await teamMessagesSnapshot(
            user,
            Object.fromEntries(new URL(request.url).searchParams),
          );
    return Response.json(result, { headers });
  } catch (error) {
    if (error instanceof SyntaxError)
      return Response.json(
        { error: "Send a valid JSON message." },
        { status: 400, headers },
      );
    return Response.json(
      {
        error: error.status
          ? error.message
          : "Team messages are temporarily unavailable. Your draft is retained.",
      },
      { status: error.status || 503, headers },
    );
  }
}
export const GET = collegeRoute(handle);
export const POST = collegeRoute(handle);
