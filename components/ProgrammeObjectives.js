"use client";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import Link from "./WorkspaceLink";
import { programmeFlow } from "@/lib/programme-flow.js";

const Academy = dynamic(() => import("./PhaseTwoObjectives"), {
  loading: () => <p role="status">Opening level objectives…</p>,
});
const Sprints = dynamic(() => import("./PilotWorkspace"), {
  loading: () => <p role="status">Opening sprint objectives…</p>,
});
const SavedProjects = dynamic(() => import("./Views").then(module => module.GamerView));

export default function ProgrammeObjectives({ data, initialLevel, act, now }) {
  const query = useSearchParams();
  const flow = programmeFlow(data);
  const requested = query.get("track") === "sprint" ? "legacy" : query.get("track");
  const trail = flow.trails.includes(requested) ? requested : flow.trail;
  return <>
    {flow.trails.length > 1 && <nav className="button-row" aria-label="Saved programme objectives">
      <Link className="btn" href="/gamer/objectives?track=academy" aria-current={trail === "academy" ? "page" : undefined}>Academy objectives</Link>
      <Link className="btn" href="/gamer/objectives?track=sprint" aria-current={trail === "legacy" ? "page" : undefined}>Sprint objectives</Link>
    </nav>}
    {trail === "legacy" ? (flow.hasSprints ? <Sprints user={data.user} levels={data.alumniMap || []} /> :
      <SavedProjects screen="sprint-board" objectiveTrack="legacy" data={data} act={act} now={now} />) : <Academy data={data} initialLevel={initialLevel} />}
  </>;
}
