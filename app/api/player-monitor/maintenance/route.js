import { timingSafeEqual } from "node:crypto";
import { registryModels, contextForCollege } from "@/lib/college-registry.js";
import { runWithCollege, tenancyEnabled } from "@/lib/college-context.js";
import { monitorMaintenance } from "@/lib/player-monitor.js";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
export async function POST(request) {
  const secret = process.env.MONITOR_JOB_SECRET,
    provided = request.headers.get("authorization") || "";
  if (!secret) return new Response(null, { status: 503 });
  const expected = Buffer.from(`Bearer ${secret}`),
    received = Buffer.from(provided);
  if (
    expected.length !== received.length ||
    !timingSafeEqual(expected, received)
  )
    return new Response(null, { status: 401 });
  try {
    if (!tenancyEnabled())
      return Response.json(await monitorMaintenance(), {
        headers: { "Cache-Control": "no-store" },
      });
    const { College } = await registryModels();
    const colleges = await College.find({
      status: {
        $in: ["ACTIVE", "INACTIVE", "SUSPENDED", "MAINTENANCE", "ARCHIVED"],
      },
    })
      .select("_id")
      .lean();
    let failed = 0;
    for (const college of colleges)
      try {
        const context = await contextForCollege(
          { _id: college._id },
          { administrative: true, includeInactive: true },
        );
        const result = await runWithCollege(context, monitorMaintenance);
        failed += result.failed;
      } catch {
        failed++;
      }
    return Response.json(
      { colleges: colleges.length, failed },
      { status: failed ? 503 : 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return new Response(null, { status: 503 });
  }
}
