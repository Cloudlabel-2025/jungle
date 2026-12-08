import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { collegeEntryHeader, collegePathHeader } from "./college-routing.js";
import { collegePortalHref } from "./college-portal-path.js";
export async function collegeRedirect(href) {
  const incoming = await headers();
  redirect(
    collegePortalHref(href, {
      slug: incoming.get(collegeEntryHeader),
      pathBased: incoming.get(collegePathHeader) === "1",
    }),
  );
}
