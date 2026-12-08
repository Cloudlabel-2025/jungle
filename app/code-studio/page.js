import { collegeRedirect } from "@/lib/college-redirect.js";

import { collegePage } from "@/lib/college-request.js";
import { currentUser } from "@/lib/auth.js";
import { requireExpedition } from "@/lib/player-stage.js";
import Studio from "@/components/TeamCodeStudio.js";

export default async function Page({ searchParams }) {
  const query = await searchParams;
  const academy = query?.workspace === "academy";
  const academyLevel = Math.min(10, Math.max(3, Number(query?.level) || 5));
  return collegePage(async (college) => {
    const user = await currentUser();
    if (!user || user.mustChangePassword)
      await collegeRedirect("/gamer/dashboard");
    if (!["GAMER", "MISSION_COMMANDER", "CENTRE_COMMAND"].includes(user.role))
      await collegeRedirect("/");
    try {
      if (user.role === "GAMER") await requireExpedition(user);
    } catch {
      await collegeRedirect("/gamer/dashboard");
    }
    return (
      <Studio
        academy={academy}
        academyLevel={academyLevel}
        studioTeamId={typeof query?.team === "string" ? query.team : undefined}
        user={{
          _id: user._id,
          name: user.name,
          role: user.role,
          collegeId: college?._id,
          teamId: user.teamId,
        }}
      />
    );
  });
}
