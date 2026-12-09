import { collegeRoute } from "@/lib/college-request.js";
import { currentUser } from "@/lib/auth.js";
import { staffHelpSnapshot } from "@/lib/staff-help.js";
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
    return Response.json(
      await staffHelpSnapshot(actor, {
        view: q.get("view") || "open",
        page: Number(q.get("page") || 0),
      }),
      { headers },
    );
  } catch (error) {
    return Response.json(
      {
        error: error.status
          ? error.message
          : "Player help is temporarily unavailable. Please retry.",
      },
      { status: error.status || 503, headers },
    );
  }
}
export const GET = collegeRoute(handle);
