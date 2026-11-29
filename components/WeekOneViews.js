"use client";
import Link from "./WorkspaceLink";
import {
  Compass,
  Radio,
  Trophy,
  ShieldCheck,
  ScrollText,
  Users,
  Settings2,
  Crosshair,
  ArrowLeft,
} from "lucide-react";
import { weekOneNavigation } from "@/lib/week-one-catalog.js";
import {
  MyDay,
  Announcements,
  Games,
  Rules,
  Questions,
  Challenges,
  MyResults,
  PublishedRecognition,
} from "./WeekOneLearner";
import {
  Configuration,
  StaffAnnouncements,
  Assessments,
  StaffChallenges,
  StaffRules,
  StaffDashboard,
  StaffResults,
} from "./WeekOneAdmin";
import Showcase from "./WeekOneShowcase";
import ExpeditionHeading from "./ExpeditionHeading";
import WeekOneAudit from "./WeekOneAudit";
import { RecoveryLearner, RecoveryStaff } from "./Recovery";
import { programmePath } from "@/lib/workspace-navigation.js";

export const hasWeekOneView = (role, screen) =>
  weekOneNavigation[role]?.some((n) => n[1] === screen);
export default function WeekOneView({ screen, data, act, now }) {
  const gamer = data.user.role === "GAMER",
    p = data.weekOneProgram;
  const route = weekOneNavigation[data.user.role].find((n) => n[1] === screen);
  if (!p || !route) return null;
  let content;
  const recoveryStage = Boolean(
    !p.graduation?.enabled && p.recovery?.policy &&
    p.days.some((d) => d.day === 5 && d.state === "CLOSED"),
  );
  if (gamer) {
    if (screen === "dashboard")
      content = <MyDay data={data} act={act} now={now} />;
    if (screen === "announcements")
      content = <Announcements data={data} act={act} />;
    if (screen === "games") content = <Games data={data} act={act} now={now} />;
    if (screen === "ask-mc") content = <Questions data={data} act={act} />;
    if (screen === "showcase")
      content = <Showcase data={data} act={act} now={now} />;
    if (screen === "challenges")
      content = <Challenges data={data} act={act} now={now} />;
    if (screen === "game-rules") content = <Rules data={data} act={act} />;
    if (screen === "results") content = <MyResults data={data} />;
  } else {
    if (screen === "dashboard")
      content = <StaffDashboard data={data} act={act} now={now} />;
    if (screen === "setup") content = <Configuration data={data} act={act} />;
    if (screen === "announcements")
      content = <StaffAnnouncements data={data} act={act} now={now} />;
    if (screen === "assessments")
      content = <Assessments data={data} act={act} />;
    if (screen === "questions")
      content = <Questions data={data} act={act} staff />;
    if (screen === "showcase")
      content = <Showcase data={data} act={act} now={now} staff />;
    if (screen === "challenges")
      content = <StaffChallenges data={data} act={act} />;
    if (screen === "behaviour" || screen === "rules-approvals")
      content = (
        <>
          <StaffRules data={data} act={act} />
          <WeekOneAudit />
        </>
      );
    if (screen === "rewards")
      content = (
        <>
          <Showcase data={data} act={act} now={now} staff />
          <StaffChallenges data={data} act={act} />
          <PublishedRecognition data={data} />
        </>
      );
    if (screen === "results") content = <StaffResults data={data} act={act} />;
  }
  if (gamer && recoveryStage && ["dashboard", "games"].includes(screen))
    content = null;
  return (
    <div
      className={`week-one-views game-stations ${gamer ? "crew-stations" : "command-stations"}`}
    >
      <ExpeditionHeading
        code={route[0]}
        title={route[2]}
        subtitle="Week 1 · Discover, Explore, STORY, FIRE and Prove"
      />
      <nav className="mission-station-nav" aria-label="Week 1 programme">
        {gamer && data.story?.flight && (
          <Link
            className="mission-station return-station"
            href="/gamer/dashboard"
          >
            <ArrowLeft size={18} />
            <span>Return to sky map</span>
          </Link>
        )}
        {weekOneNavigation[data.user.role]
          .filter(
            ([, page]) =>
              !data.story?.flight ||
              data.story.introComplete ||
              page === "ask-mc",
          )
          .map(([code, page, label], index) => {
            const Icon =
              {
                dashboard: Compass,
                setup: Settings2,
                announcements: Radio,
                questions: Radio,
                "ask-mc": Radio,
                results: Trophy,
                assessments: Crosshair,
                showcase: Users,
                challenges: Crosshair,
                rewards: Trophy,
                "game-rules": ScrollText,
                behaviour: ShieldCheck,
                "rules-approvals": ShieldCheck,
              }[page] || Compass;
            return (
              <Link
                key={code}
                className={`mission-station ${page === screen ? "is-active" : ""}`}
                aria-current={page === screen ? "page" : undefined}
                href={programmePath(data.user.role, page)}
              >
                <Icon size={18} />
                <span>{label}</span>
                <small>{String(index + 1).padStart(2, "0")}</small>
              </Link>
            );
          })}
      </nav>
      {gamer ? (
        !p.graduation?.enabled && (screen === "results" ||
          (recoveryStage && ["dashboard", "games"].includes(screen))) && (
          <RecoveryLearner data={data} act={act} now={now} screen={screen} />
        )
      ) : (
        !data.weekOneProgram.graduation?.enabled&&<RecoveryStaff data={data} act={act} screen={screen} />
      )}
      {content}
    </div>
  );
}
