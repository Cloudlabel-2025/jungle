import { collegeRoute } from "@/lib/college-request.js";
import { currentUser } from "@/lib/auth.js";
import { allowedWriteOrigin } from "@/lib/request-origin.js";
import { boundedJson } from "@/lib/request-body.js";
import { academyRequestError } from "@/lib/academy-request-error.js";
import { scopedAcademyMap } from "@/lib/academy-map-store.js";
import {
  academySnapshot,
  academyAction,
  academyProject,
  academyBuildReadiness,
  academyFoundationProject,
  recordAcademyInputSignal,
  academyInputSignals,
  academyTeams,
  academyHistory,
  academySubmission,
  academyCertificate,
  verifyAcademyCertificate,
} from "@/lib/academy.js";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
async function handle(request) {
  const headers = { "Cache-Control": "private, no-store" };
  try {
    const q = new URL(request.url).searchParams;
    if (request.method === "GET" && q.get("view") === "verify")
      return Response.json(await verifyAcademyCertificate(q.get("id")), {
        headers,
      });
    if (request.method !== "GET" && !allowedWriteOrigin(request, null))
      throw Object.assign(Error("Cross-origin writes are not allowed."), {
        status: 403,
      });
    const actor = await currentUser();
    if (!actor || actor.mustChangePassword)
      throw Object.assign(Error("Sign in with your permanent password."), {
        status: 401,
      });
    let result;
    if (request.method === "POST" && q.get("view") === "input-signals")
      result = await recordAcademyInputSignal(
        actor,
        await boundedJson(request, 2048),
      );
    else if (request.method === "GET" && q.get("view") === "input-signals")
      result = await academyInputSignals(
        actor,
        q.get("teamId"),
        q.get("workId"),
      );
    else if (request.method === "POST")
      result = await academyAction(actor, await boundedJson(request, 5000000));
    else if (q.get("view") === "teams") result = await academyTeams(actor);
    else if (q.get("view") === "map")
      result = await scopedAcademyMap(actor, q.get("teamId") || undefined);
    else if (q.get("view") === "foundation-project")
      result = await academyFoundationProject(
        actor,
        q.get("teamId"),
        Number(q.get("level")),
        q.has("version") ? q.get("version") : undefined,
      );
    else if (q.get("view") === "project")
      result = await academyProject(
        actor,
        q.get("teamId"),
        q.has("version") ? q.get("version") : undefined,
        q.has("level") ? Number(q.get("level")) : undefined,
      );
    else if (q.get("view") === "build-readiness")
      result = await academyBuildReadiness(actor,q.get('teamId'),q.get('workId'));
    else if (q.get("view") === "history")
      result = await academyHistory(
        actor,
        q.get("teamId"),
        q.get("workId"),
        Number(q.get("offset") || 0),
      );
    else if (q.get("view") === "submission")
      result = await academySubmission(
        actor,
        q.get("teamId"),
        q.get("workId"),
        q.get("eventId"),
      );
    else if (q.get("view") === "certificate") {
      const certificate = await academyCertificate(actor, q.get("id"));
      if (certificate.status !== "ISSUED")
        throw Object.assign(Error("This certificate has been revoked."), {
          status: 409,
        });
      const { academyCertificatePdf } =
        await import("@/lib/academy-certificate-pdf.js");
      return new Response(await academyCertificatePdf(certificate), {
        headers: {
          ...headers,
          "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename="full-stack-certificate.pdf"`,
        },
      });
    } else
      result = await academySnapshot(
        actor,
        q.get("teamId") || undefined,
        q.get("revision"),
      );
    return Response.json(result, { headers });
  } catch (e) {
    if (!e.status) console.error("Academy request failed", e);
    const failure = academyRequestError(e);
    return Response.json(failure.body, { status: failure.status, headers });
  }
}
export const GET = collegeRoute(handle);
export const POST = collegeRoute(handle);
