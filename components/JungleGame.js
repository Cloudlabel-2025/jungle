"use client";
import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { buildAcademyMap, defaultPhaseTwoTrail } from "@/lib/academy-map.js";
const AcademyLevelMission = dynamic(() => import("./AcademyLevelMission"));
import Link from "./WorkspaceLink";
import {
  Tent,
  BookOpen,
  Users,
  Check,
  Footprints,
  ListChecks,
  LifeBuoy,
  X,
  ChevronLeft,
  ChevronRight,
  Cog,
} from "lucide-react";
import AlumniLevelBriefing from "./AlumniLevelBriefing";
import { Modal, Receipt } from "./ui";
import ExpeditionTrail from "./ExpeditionTrail";
import ExpeditionMapStop from "./ExpeditionMapStop";
import PhaseTwoFieldGuide from "./PhaseTwoFieldGuide";
import PhaseTwoObjectives from "./PhaseTwoObjectives";
import LevelEmblem from "./LevelEmblem";
import {
  consecutiveMapPositions,
  missionMapPoint,
  missionMapWidth,
} from "@/lib/mission-map.js";
import LevelBriefing from "./LevelBriefing";
import { projectState as missionState } from "./Projects";
import { alumniLevels } from "@/lib/alumni-map.js";
import { playerMapLevels } from "@/lib/player-map-levels.js";
import WorkflowOverview from "./WorkflowOverview";
import HelicopterRepairBay from "./HelicopterRepairBay";
import { helicopterRepairProgress } from "@/lib/helicopter-repair.js";
import { programmeFlow } from "@/lib/programme-flow.js";

export default function JungleGame({
  data,
  now,
  act,
  camp,
  party,
  onQuest,
  support,
  discovery,
  dailyWork,
}) {
  const flow = programmeFlow(data);
  const [chosenTrail, setTrail] = useState(null);
  const trail = flow.trails.includes(chosenTrail) ? chosenTrail : defaultPhaseTwoTrail(data);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("phase2") === "fullstack" && flow.trails.includes("academy")) {
      setTrail("academy");
      const n = Number(params.get("level"));
      if (Number.isInteger(n) && n >= 1 && n <= 10)
        setSelected({ _id: `academy-${n}` });
    }
  }, []);
  const [panel, setPanel] = useState(null),
    [selected, setSelected] = useState(null);
  const [mapSize, setMapSize] = useState({ width: 6000, height: 2000 / 3 });
  const viewport = useRef(null),
    drag = useRef(null);
  const campControl = useRef(null);
  const campTrigger = useRef(null);
  const hold = useRef({
    frame: null,
    direction: 0,
    started: 0,
    previous: 0,
    moved: false,
  });
  const [edges, setEdges] = useState({ left: true, right: false });
  const chapters = 1;
  const measureEdges = () => {
    const el = viewport.current;
    if (el)
      setEdges({
        left: el.scrollLeft <= 1,
        right: el.scrollLeft >= el.scrollWidth - el.clientWidth - 1,
      });
  };
  function stopHold() {
    hold.current.direction = 0;
    cancelAnimationFrame(hold.current.frame);
  }
  function startHold(event, direction) {
    if (event.button !== 0) return;
    stopHold();
    event.currentTarget.setPointerCapture(event.pointerId);
    hold.current = {
      frame: null,
      direction,
      started: performance.now(),
      previous: performance.now(),
      moved: false,
    };
    const tick = (now) => {
      const state = hold.current;
      if (!state.direction) return;
      if (now - state.started > 280) {
        viewport.current?.scrollBy({
          left: state.direction * Math.min(now - state.previous, 40) * 0.65,
          behavior: "instant",
        });
        state.moved = true;
      }
      state.previous = now;
      state.frame = requestAnimationFrame(tick);
    };
    hold.current.frame = requestAnimationFrame(tick);
  }
  useEffect(() => () => stopHold(), []);
  useEffect(() => {
    const world = viewport.current?.firstElementChild;
    if (!world) return;
    const measure = () =>
      setMapSize((previous) => {
        const width = world.clientWidth,
          height = world.clientHeight;
        return previous.width === width && previous.height === height
          ? previous
          : { width, height };
      });
    measure();
    measureEdges();
    const observer = new ResizeObserver(() => {
      measure();
      measureEdges();
    });
    observer.observe(world);
    observer.observe(viewport.current);
    return () => observer.disconnect();
  }, [chapters]);
  useEffect(() => {
    if (panel !== "camp") return;
    function dismiss(event) {
      if (!campControl.current?.contains(event.target)) setPanel(null);
    }
    function escape(event) {
      if (event.key !== "Escape") return;
      event.preventDefault();
      setPanel(null);
      campTrigger.current?.focus();
    }
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("keydown", escape);
    };
  }, [panel]);
  const sprintLevels =
    trail === "academy"
      ? data.academyMap || buildAcademyMap(data.user, null)
      : data.alumniMap ||
        alumniLevels.map((level) => ({
          ...level,
          state: "WAITING_RELEASE",
          statusLabel: "Waiting for Commander release",
          tasks: [],
          acceptance: [],
          acceptedTasks: 0,
        }));
  const customMissions = playerMapLevels(data, {
    teamId: data.user.teamId,
    track: "legacy",
  })
    .filter((level) => level.kind === "PROJECT")
    .map((level) => {
      const { state } = missionState(data, level);
      return {
        ...level,
        kind: "PROJECT",
        sourceLevel: level,
        state,
        statusLabel:
          {
            AVAILABLE: "Ready to start",
            ACTIVE: "Mission in progress",
            REVIEW: "Awaiting review",
            CLEARED: "Mission completed",
            LOCKED: "Complete the previous mission",
          }[state] || state,
        tasks: data.tasks
          .filter((t) => t.projectLevelId === level._id)
          .map((t) => ({
            ...t,
            mine: t.assigneeId === data.user._id,
            state: t.status === "Done" ? "Accepted" : t.status,
          })),
      };
    });
  const hasLegacy =
    (data.alumniMap || []).some((l) => l.sprintId) ||
    (data.projectAttempts || []).length > 0 ||
    customMissions.length > 0;
  const coreTotal = trail === "academy" ? 10 : 5;
  const modules = [
    ...sprintLevels,
    ...(trail === "legacy" ? customMissions : []),
  ];
  if (trail === "academy") modules.sort((a, b) => a.number - b.number);
  const positions =
    trail === "academy"
      ? consecutiveMapPositions(modules, data.mapLayout?.positions)
      : data.mapLayout?.positions || {};
  const worldWidth = missionMapWidth(modules, positions);
  const completed = modules
    .filter((level) => level.state === "CLEARED")
    .map((level) => level._id);
  const selectedLevel = modules.find(
    (level) => level._id === selected?._id && level.state !== "LOCKED",
  );
  const next =
    trail === "academy"
      ? sprintLevels.find((m) => m.state !== "CLEARED" && m.state !== "LOCKED")
      : modules.find((m) =>
          ["ACTIVE", "REWORK", "AVAILABLE"].includes(m.state),
        ) || modules.find((m) => !completed.includes(m._id));
  const workLevel =
    next || (trail === "academy" ? sprintLevels.at(-1) : modules.at(-1));
  const tasks = (workLevel?.tasks || []).filter((t) => t.mine);
  const rescue = data.rescues.some(
    (r) => r.userId === data.user._id && r.status !== "CLOSED",
  );
  const repair = helicopterRepairProgress(sprintLevels, trail);
  const ready = repair.ready;
  function locate() {
    const target = next || modules.at(-1);
    const stop =
      target &&
      missionMapPoint(
        target,
        positions,
        modules.findIndex((m) => m._id === target._id),
        mapSize.height,
      );
    const el = viewport.current;
    if (!el || !stop) return;
    el.scrollTo({
      left: stop.x - el.clientWidth / 2,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    });
  }
  useEffect(() => {
    const frame = requestAnimationFrame(locate);
    return () => cancelAnimationFrame(frame);
  }, [
    data.user._id,
    next?._id,
    mapSize.width,
    mapSize.height,
    data.mapLayout?.revision,
  ]);
  useEffect(() => {
    const el = viewport.current;
    function wheel(event) {
      if (event.ctrlKey || Math.abs(event.deltaX) >= Math.abs(event.deltaY))
        return;
      const max = el.scrollWidth - el.clientWidth;
      const delta =
        event.deltaY *
        (event.deltaMode === 1
          ? 16
          : event.deltaMode === 2
            ? el.clientWidth
            : 1);
      if (
        (delta < 0 && el.scrollLeft > 0) ||
        (delta > 0 && el.scrollLeft < max)
      ) {
        event.preventDefault();
        el.scrollLeft += delta;
      }
    }
    el.addEventListener("wheel", wheel, { passive: false });
    return () => {
      el.removeEventListener("wheel", wheel);
    };
  }, []);
  function pan(direction) {
    const el = viewport.current;
    el.scrollBy({
      left: el.clientWidth * 0.7 * direction,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    });
  }
  const panels = {
    nextSteps: "Your next steps",
    fieldguide: "Field guide / How to play",
    camp: "Base camp",
    party: "Your expedition party",
    objectives: trail === "academy" ? "My level work" : "My sprint work",
    extraction: "Helicopter repair & final clearance",
    repair: "Helicopter repair bay",
    encounters:
      trail === "academy" ? "Full-stack levels" : "Existing expedition levels",
    leaderboard: "Trophy leaderboard",
    support: "Help Desk & growth",
    discovery: "Day 1 discovery mission",
  };
  return (
    <section
      className={`jungle-game${hasLegacy ? " has-existing-trail" : ""}`}
      aria-label="Expedition game map"
    >
      <div
        className="game-map-window"
        ref={viewport}
        onScroll={measureEdges}
        tabIndex={0}
        aria-label="Uncharted jungle. Use left and right arrow keys, drag, or scroll to explore the forest."
        onKeyDown={(e) => {
          if (e.target !== e.currentTarget) return;
          if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
            e.preventDefault();
            pan(e.key === "ArrowRight" ? 1 : -1);
          }
          if (e.key === "Home" || e.key === "End") {
            e.preventDefault();
            e.currentTarget.scrollTo({
              left: e.key === "Home" ? 0 : e.currentTarget.scrollWidth,
            });
          }
        }}
        onPointerDown={(e) => {
          if (e.pointerType !== "mouse" || e.target.closest("button")) return;
          drag.current = { x: e.clientX, left: e.currentTarget.scrollLeft };
          e.currentTarget.setPointerCapture(e.pointerId);
          e.currentTarget.classList.add("is-dragging");
        }}
        onPointerMove={(e) => {
          if (drag.current)
            e.currentTarget.scrollLeft =
              drag.current.left + drag.current.x - e.clientX;
        }}
        onPointerUp={(e) => {
          drag.current = null;
          e.currentTarget.classList.remove("is-dragging");
          if (e.currentTarget.hasPointerCapture(e.pointerId))
            e.currentTarget.releasePointerCapture(e.pointerId);
        }}
        onPointerCancel={(e) => {
          drag.current = null;
          e.currentTarget.classList.remove("is-dragging");
        }}
      >
        <div
          className="game-world mission-map-world"
          style={{ width: `${worldWidth}px`, minWidth: "100%" }}
        >
          {trail === "academy" && (
            <ExpeditionTrail
              levels={modules}
              positions={positions}
              width={worldWidth}
              height={mapSize.height}
            />
          )}
          {modules.map((m, index) => {
            const e = missionMapPoint(m, positions, index, mapSize.height),
              clear = completed.includes(m._id),
              active = next?._id === m._id;
            return (
              <ExpeditionMapStop
                key={m._id}
                level={m}
                point={e}
                clear={clear}
                active={active}
                onSelect={setSelected}
              />
            );
          })}
        </div>
      </div>
      <div className="game-vignette" aria-hidden="true" />
      {[-1, 1].map((direction) => (
        <button
          key={direction}
          className={`map-scroll-arrow ${direction < 0 ? "map-scroll-left" : "map-scroll-right"}`}
          aria-label={`Scroll map ${direction < 0 ? "left" : "right"}`}
          disabled={direction < 0 ? edges.left : edges.right}
          onPointerDown={(e) => startHold(e, direction)}
          onPointerUp={stopHold}
          onPointerCancel={stopHold}
          onLostPointerCapture={stopHold}
          onBlur={stopHold}
          onClick={(e) => {
            if (e.detail === 0 || !hold.current.moved) pan(direction);
            hold.current.moved = false;
          }}
        >
          {direction < 0 ? <ChevronLeft /> : <ChevronRight />}
        </button>
      ))}
      <header className="game-map-heading">
        <span className="game-location">
          <span>
            <small>
              {trail === "academy"
                ? "FULL-STACK EXPEDITION"
                : "EXISTING EXPEDITION"}{" "}
              · {modules.length} LEVELS
            </small>
            <h1>The Verdant Wilds</h1>
          </span>
        </span>
        {flow.trails.length > 1 && (
          <nav className="game-trail-switch" aria-label="Phase 2 expedition">
            <button
              aria-pressed={trail === "academy"}
              onClick={() => {
                setTrail("academy");
                setSelected(null);
                setPanel(null);
              }}
            >
              Full-stack levels
            </button>
            <button
              aria-pressed={trail === "legacy"}
              onClick={() => {
                setTrail("legacy");
                setSelected(null);
                setPanel(null);
              }}
            >
              Existing expedition
            </button>
          </nav>
        )}
        <button
          className="game-progress"
          onClick={() => setPanel("repair")}
          aria-label={`Open helicopter repair bay: ${repair.recovered} of ${repair.total} parts recovered`}
        >
          <Cog size={18} />
          <span>
            {repair.recovered}
            <small> / {repair.total} PARTS</small>
          </span>
        </button>
      </header>
      <div className="game-action-rail" aria-label="Expedition controls">
        <div className="camp-control" ref={campControl}>
          <button
            ref={campTrigger}
            className="game-camp-trigger"
            onClick={() => setPanel(panel === "camp" ? null : "camp")}
            aria-label="Open daily check-in"
            aria-expanded={panel === "camp"}
            aria-controls="map-camp-panel"
            title="Daily check-in"
          >
            <Tent size={21} />
            <span>Check-in</span>
          </button>
          {panel === "camp" && (
            <section
              className="camp-popover"
              id="map-camp-panel"
              aria-label="Camp"
            >
              <header>
                <span>
                  <Tent size={17} /> Daily check-in
                </span>
                <button
                  className="icon-btn"
                  aria-label="Close camp"
                  onClick={() => {
                    setPanel(null);
                    campTrigger.current?.focus();
                  }}
                >
                  <X size={16} />
                </button>
              </header>
              {camp}
            </section>
          )}
        </div>
        {[
          ["nextSteps", Footprints, "Next steps"],
          ["fieldguide", BookOpen, "Field guide"],
          ["objectives", ListChecks, "My work"],
          ["party", Users, "Team"],
          ["support", LifeBuoy, "Help"],
        ].map(([key, Icon, label]) => (
          <button
            key={key}
            onClick={() => setPanel(key)}
            aria-label={`Open ${label.toLowerCase()}`}
            title={label}
          >
            <Icon size={21} />
            <span>{label}</span>
          </button>
        ))}
      </div>
      <div className="game-next" role="group" aria-label="Your next expedition mission">
        <small className="game-next-kicker">{next ? "Your next mission" : "Expedition clearance"}</small>
        <button
          className="btn primary"
          onClick={() => (next ? setSelected(next) : setPanel("extraction"))}
        >
          {next
            ? `${next.state === "AVAILABLE" ? "Play" : "Continue"} Level ${next.number}`
            : "Review clearance"}
        </button>
        <span>
          {next
            ? next.name
            : ready
              ? trail === "academy"
                ? "Helicopter repaired · review individual certification"
                : "Your crew has repaired the helicopter"
              : `${coreTotal} core levels completed`}
        </span>
      </div>
      {selectedLevel?.kind === "ACADEMY" ? (
        <AcademyLevelMission
          playSession={data.playSession}
          key={selectedLevel._id}
          level={selectedLevel}
          user={data.user}
          close={() => setSelected(null)}
          onNextLevel={(number) => setSelected({ _id: `academy-${number}` })}
        />
      ) : selectedLevel?.kind === "PROJECT" ? (
        <LevelBriefing
          key={selectedLevel._id}
          level={selectedLevel.sourceLevel}
          data={data}
          act={act}
          close={() => setSelected(null)}
          onQuest={onQuest}
        />
      ) : (
        selectedLevel && (
          <AlumniLevelBriefing
            key={selected._id}
            level={selectedLevel}
            data={data}
            act={act}
            close={() => setSelected(null)}
            onQuest={onQuest}
          />
        )
      )}
      {panel && panel !== "camp" && (
        <Modal
          title={panels[panel]}
          kicker="EXPEDITION / FIELD EQUIPMENT"
          wide={panel === "fieldguide"}
          close={() => setPanel(null)}
        >
          {panel === "fieldguide" && (
            <PhaseTwoFieldGuide
              levels={sprintLevels}
              initialLevel={next?.number || 1}
              trail={trail}
              onOpenLevel={(number) => {
                const level = sprintLevels.find(
                  (item) =>
                    item.number === number &&
                    item.state !== "LOCKED" &&
                    item.canOpen !== false,
                );
                if (level) {
                  setPanel(null);
                  setSelected(level);
                }
              }}
            />
          )}
          {panel === "nextSteps" &&
            (trail === "academy" ? (
              <div className="game-objective-list">
                <h3>
                  {next
                    ? `Level ${next.number} · ${next.name}`
                    : "Full-stack expedition complete"}
                </h3>
                <p>
                  {next?.goal ||
                    "Open the final level to review individual assessment and your programme certificate."}
                </p>
                <button
                  className="btn primary"
                  onClick={() => {
                    setPanel(null);
                    setSelected(next || sprintLevels.at(-1));
                  }}
                >
                  {next
                    ? "Continue this level"
                    : "Open capstone & certification"}
                </button>
              </div>
            ) : (
              <WorkflowOverview data={data} now={now} />
            ))}
          {panel === "party" && party}
          {panel === "support" && support}
          {panel === "discovery" && discovery}
          {panel === "leaderboard" && (
            <div className="game-objective-list">
              <p className="muted">
                {data.rankingPaused
                  ? "Week 1 discovery is descriptive. Student rankings are paused."
                  : "Ranked by earned trophies within your team. XP tracks your personal experience level."}
              </p>
              <ol className="trophy-rankings">
                {data.leaderboard.map((person) => (
                  <li
                    key={person._id}
                    className={person._id === data.user._id ? "is-you" : ""}
                  >
                    <span className="rank">{person.rank}</span>
                    <span>{person.name}</span>
                    <strong>
                      {person.trophies}
                      <small> trophies</small>
                    </strong>
                  </li>
                ))}
              </ol>
              <Link href="/gamer/rewards" className="btn">
                View trophies & perks
              </Link>
            </div>
          )}
          {panel === "objectives" && trail === "academy" && (
            <PhaseTwoObjectives
              compact
              data={{ ...data, academyMap: modules }}
              onPlay={(level) => {
                setPanel(null);
                setSelected(level);
              }}
            />
          )}
          {panel === "objectives" && trail !== "academy" && (
            <div className="game-objective-list">
              {tasks.length ? (
                tasks.map((t) =>
                  workLevel.kind === "ACADEMY" ? (
                    <button
                      key={t._id}
                      onClick={() => {
                        setPanel(null);
                        setSelected(workLevel);
                      }}
                    >
                      <span>
                        <strong>{t.title}</strong>
                        <small>
                          {t.state} · Level {workLevel.number}
                        </small>
                      </span>
                    </button>
                  ) : workLevel.kind === "PROJECT" ? (
                    <button
                      key={t._id}
                      onClick={() => {
                        setPanel(null);
                        onQuest?.(
                          data.tasks.find((task) => task._id === t._id) || t,
                        );
                      }}
                    >
                      <span>
                        <strong>{t.title}</strong>
                        <small>
                          {t.state} · Mission {workLevel.number}
                        </small>
                      </span>
                    </button>
                  ) : (
                    <Link
                      key={t._id}
                      className="btn"
                      href={`/gamer/sprint-board?board=programme&sprint=${encodeURIComponent(workLevel.sprintId)}`}
                    >
                      <span>
                        <strong>{t.title}</strong>
                        <small>
                          {t.state} · {t.code} · Sprint {workLevel.number}
                        </small>
                      </span>
                    </Link>
                  ),
                )
              ) : (
                <p className="lesson-copy">
                  {trail === "academy"
                    ? "Open your next map level to start its mission or resume your saved work."
                    : "No existing sprint work assigned yet. Preview the next level while you wait for release."}
                </p>
              )}
              {trail === "academy" ? (
                <button
                  className="btn"
                  onClick={() => {
                    setPanel(null);
                    setSelected(workLevel);
                  }}
                >
                  Open current level
                </button>
              ) : (
                <Link
                  href={
                    workLevel.kind === "PROJECT"
                      ? "/gamer/sprint-board"
                      : "/gamer/sprint-board?board=programme"
                  }
                  className="btn"
                >
                  Open my work board
                </Link>
              )}
              {trail === "legacy" && dailyWork && (
                <details>
                  <summary>My Day and weekly sprint work</summary>
                  {dailyWork}
                </details>
              )}
            </div>
          )}
          {panel === "encounters" && (
            <div className="game-objective-list">
              {modules.map((m) => (
                <button
                  key={m._id}
                  onClick={() => {
                    setPanel(null);
                    setSelected(m);
                  }}
                >
                  <LevelEmblem level={m} className="level-list-emblem" />
                  <span>
                    <strong>
                      {String(m.number).padStart(2, "0")} · {m.name}
                    </strong>
                    <small>{m.statusLabel}</small>
                  </span>
                  {completed.includes(m._id) && <Check size={17} />}
                </button>
              ))}
            </div>
          )}
          {(panel === "repair" || panel === "extraction") && (
            <>
              <HelicopterRepairBay
                progress={repair}
                onLevel={(id) => {
                  const level = modules.find(
                    (row) => row._id === id && row.state !== "LOCKED",
                  );
                  if (level) {
                    setPanel(null);
                    setSelected(level);
                  }
                }}
              />
              {trail === "academy" ? (
                <p className="lesson-copy">
                  Recover all ten parts by completing the full-stack levels.
                  MC/CC validate project evidence; CC publishes each qualified
                  player's certificate.
                </p>
              ) : (
                <p className="lesson-copy">
                  Recover all five assemblies by completing the approved Alumni
                  Connect levels. CC verifies each sprint, the final release and
                  individual demonstrations.
                </p>
              )}
              {ready && trail === "academy" && (
                <button
                  className="btn primary"
                  onClick={() => {
                    setPanel(null);
                    setSelected(sprintLevels.at(-1));
                  }}
                >
                  Review final project & certification
                </button>
              )}
              {ready && trail === "legacy" && (
                <Receipt>
                  All five assemblies are fitted. Your crew has repaired the
                  helicopter and completed the core Alumni Connect expedition.
                </Receipt>
              )}
            </>
          )}
        </Modal>
      )}
    </section>
  );
}
