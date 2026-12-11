import { collegeRoute } from "@/lib/college-request.js";
import { currentUser } from "@/lib/auth.js";
import { deliverySource } from "@/lib/scheduled-delivery-store.js";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const GET = collegeRoute(async (request) => {
  const headers = {
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  };
  try {
    const user = await currentUser();
    if (!user)
      return Response.json(
        { error: "Please sign in." },
        { status: 401, headers },
      );
    const id = new URL(request.url).searchParams.get("id");
    if (!id || !/^[\w-]{1,100}$/.test(id))
      return Response.json(
        { error: "Invalid source checkpoint." },
        { status: 400, headers },
      );
    return Response.json(await deliverySource(user, id), { headers });
  } catch (error) {
    return Response.json(
      { error: error.message },
      { status: error.status || 400, headers },
    );
  }
});
