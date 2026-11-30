"use client";
import { useContext, useMemo } from "react";
import { ChevronRight, Radio } from "lucide-react";
import AvatarPortrait from "./AvatarPortrait";
import { WorkspaceContext } from "./WorkspaceContext";
import { avatarFor } from "@/lib/avatar.js";
import { foundationWalkthrough } from "@/lib/foundation-guide.js";
import { foundationRoleLabels } from "@/lib/academy-foundation.js";

export default function FoundationCoach({
  player,
  work,
  step,
  onNext,
  onSkip,
  reaction,
}) {
  const context = useContext(WorkspaceContext),
    actor = player || context?.data?.user;
  const avatar = useMemo(
    () => avatarFor(actor || {}),
    [actor?.avatar, actor?.characterVariant],
  );
  const guide = reaction
    ? {
        title: `${reaction.taskName} cleared!`,
        text:
          reaction.role !== work.missionRole
            ? `We're switching to ${foundationRoleLabels[work.missionRole]}. Start with the highlighted investigation files for this responsibility.`
            : "Our repair is accepted. The next investigation is ready in your own saved project.",
      }
    : foundationWalkthrough[step];
  return (
    <section
      className="foundation-coach"
      aria-label={reaction ? "Mission update" : "First mission walkthrough"}
    >
      {actor?.characterHidden ? (
        <Radio size={28} />
      ) : (
        <AvatarPortrait
          avatar={avatar}
          profile={false}
          mood={reaction ? "celebrate" : "determined"}
          alt="Your avatar guide"
        />
      )}
      <div aria-live="polite">
        <span>
          {reaction
            ? "YOUR AVATAR · CREW UPDATE"
            : `YOUR AVATAR · ${step + 1} / ${foundationWalkthrough.length}`}
        </span>
        <h4>{guide.title}</h4>
        <p>{guide.text}</p>
        {step === 0 && work.puzzle?.affectedFiles?.length > 0 && (
          <small>Start with {work.puzzle.affectedFiles.join(" or ")}.</small>
        )}
      </div>
      {!reaction && (
        <div className="foundation-coach-controls">
          <button className="lab-tool lab-primary" onClick={onNext}>
            {step === foundationWalkthrough.length - 1 ? "Let's play" : "Next"}
            <ChevronRight size={16} />
          </button>
          <button className="lab-tool" onClick={onSkip}>
            Skip guide
          </button>
        </div>
      )}
    </section>
  );
}
