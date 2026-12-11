import { collegeRoute } from "@/lib/college-request.js";
import { currentUser } from "@/lib/auth.js";
import { allowedWriteOrigin } from "@/lib/request-origin.js";
import { boundedJson } from "@/lib/request-body.js";
import { questAction, questSnapshot } from "@/lib/question-quest.js";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
};
async function handle(request) {
  try {
    const user = await currentUser();
    if (!user)
      return Response.json(
        { error: "Please sign in." },
        { status: 401, headers },
      );
    if (request.method === "GET") {
      const params = new URL(request.url).searchParams;
      return Response.json(
        await questSnapshot(user, {
          ...(params.has("week") ? { week: params.get("week") } : {}),
          before: params.get("before"),
          resultsOnly: params.get("view") === "results",
        }),
        { headers },
      );
    }
    if (!allowedWriteOrigin(request))
      return Response.json(
        { error: "Cross-origin commands denied." },
        { status: 403, headers },
      );
    const { action, ...body } = await boundedJson(request, 24000);
    return Response.json(await questAction(user, action, body), { headers });
  } catch (error) {
    return Response.json(
      {
        error: error.status
          ? error.message
          : "Question Quest is unavailable. Please retry.",
      },
      { status: error.status || 503, headers },
    );
  }
}
export const GET = collegeRoute(handle);
export const POST = collegeRoute(handle);
