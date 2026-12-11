"use client";
import { useState } from "react";
import Link, { useWorkspaceRouter } from "./WorkspaceLink";
import PhaseTwoFieldGuide from "./PhaseTwoFieldGuide";
import { buildAcademyMap } from "@/lib/academy-map.js";
import { programmeFlow } from "@/lib/programme-flow.js";

export default function PhaseTwoFieldGuidePage({ data }) {
  const flow = programmeFlow(data);
  const [chosenTrail, setTrail] = useState(null);
  const trail = flow.trails.includes(chosenTrail) ? chosenTrail : flow.trail;
  const router = useWorkspaceRouter();
  const academy = data.academyMap?.length
    ? data.academyMap
    : buildAcademyMap(data.user, null);
  const legacy = data.alumniMap || [];
  const levels = trail === "legacy" ? legacy : academy;
  const next =
    levels.find((level) =>
      ["AVAILABLE", "ACTIVE", "REVIEW", "REWORK", "KICKOFF"].includes(
        level.state,
      ),
    ) || levels[0];
  return (
    <section className="academy field-guide-page" aria-label="Field Guide page">
      <div className="academy-level-heading">
        <div>
          <span className="eyebrow">INTO THE WILD / PLAYER HANDBOOK</span>
          <h2>Field Guide</h2>
          <p>
            Learn how to play every level, complete your work and rebuild the
            helicopter with your crew.
          </p>
        </div>
        <Link className="btn" href="/gamer/dashboard">
          Return to expedition map
        </Link>
      </div>
      {flow.trails.length > 1 && (
        <nav className="academy-switch" aria-label="Choose expedition guide">
          <button
            type="button"
            className="btn"
            aria-pressed={trail === "academy"}
            onClick={() => setTrail("academy")}
          >
            Full-stack levels · 10 levels
          </button>
          <button
            type="button"
            className="btn"
            aria-pressed={trail === "legacy"}
            onClick={() => setTrail("legacy")}
          >
            Existing expedition · 5 levels
          </button>
        </nav>
      )}
      <PhaseTwoFieldGuide
        key={trail}
        levels={levels}
        initialLevel={next?.number || 1}
        trail={trail}
        onOpenLevel={(number) => {
          const level = levels.find((item) => item.number === number);
          if (!level || level.state === "LOCKED" || level.canOpen === false)
            return;
          if (trail === "legacy")
            router.push(
              `/gamer/sprint-board?board=programme&sprint=${encodeURIComponent(level.sprintId)}`,
            );
          else router.push(`/gamer/dashboard?phase2=fullstack&level=${number}`);
        }}
      />
    </section>
  );
}
