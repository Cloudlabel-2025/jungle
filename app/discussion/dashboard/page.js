import { collegePage } from "@/lib/college-request.js";
import { collegeRedirect } from "@/lib/college-redirect.js";
import { currentUser } from "@/lib/auth.js";
import { publicPlayer } from "@/lib/player-stage.js";
import { prefix } from "@/lib/catalog.js";
import DiscussionGuestWorkspace from "@/components/DiscussionGuestWorkspace";
export const dynamic = "force-dynamic";
export default function Page() {
  return collegePage(async (college) => {
    const user = await currentUser();
    if (!user) await collegeRedirect("/gamer/dashboard");
    if (user.role !== "DISCUSSION_ONLY")
      await collegeRedirect(`/${prefix(user.role)}/dashboard`);
    return (
      <DiscussionGuestWorkspace
        user={JSON.parse(JSON.stringify(await publicPlayer(user)))}
        college={college ? { id: college._id, name: college.name } : null}
      />
    );
  });
}
