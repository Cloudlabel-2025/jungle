import { projectContributor } from "./shared-team-work.js";
import { prefix } from "./catalog.js";
import { defaultPhaseTwoTrail } from "./academy-map.js";
import { programmePath } from "./workspace-navigation.js";
import { programmeFlow } from "./programme-flow.js";

// Guidance uses the existing role-filtered snapshot. It never grants access or
// infers clearance from scores; publication and release remain server decisions.
export function workflowGuidance(data, now = new Date()) {
  const user = data.user;
  const gamer = user.role === "GAMER";
  const centre = user.role === "CENTRE_COMMAND";
  const base = `/${prefix(user.role)}`;
  const p = data.weekOneProgram;
  const flow = programmeFlow(data);
  const showEntry = !data.programme || data.story?.flight;
  const openDay = p?.days?.find((day) => day.state === "OPEN");
  const actions = [];
  const add = (title, detail, href, count) =>
    actions.push({ title, detail, href, count });
  const ownTasks = (data.tasks || []).filter((task) =>
    projectContributor(task, user),
  );
  const recovery = p?.recovery?.participants?.find(
    (row) => row.userId === user._id,
  );
  let stage = openDay ? `Week 1 · Day ${openDay.day}` : "Expedition workspace";
  if (p?.publication) stage = "Week 1 results published";
  if (p?.recovery?.published) stage = "Final teams published";

  if (gamer) {
    const academy = defaultPhaseTwoTrail(data) === "academy";
    const milestone = !data.story?.flight && (academy ? data.academyMap : data.alumniMap)?.find(
      (level) => level.canOpen && level.state !== "CLEARED",
    );
    if (milestone) {
      stage = academy
        ? `Full-stack expedition · Level ${milestone.number}`
        : `Alumni Connect · Sprint ${milestone.number}`;
    }
    const active = p?.attempts?.find(
      (attempt) =>
        attempt.data?.startedAt &&
        !attempt.data.submittedAt &&
        Date.parse(attempt.data.deadline) > new Date(now).getTime(),
    );
    if (active && showEntry)
      add(
        "Continue timed activity",
        "Your timer is running. Return to your saved work.",
        programmePath(user.role, "games"),
      );
    if (recovery && showEntry && !["CLEARED", "WITHDRAWN"].includes(recovery.state)) {
      stage = "Recovery follow-up";
      add(
        "Check recovery status",
        "View your response, schedule and next required step.",
        programmePath(user.role, "results"),
      );
    }
    if (milestone) add(
      `Continue ${milestone.name}`, milestone.statusLabel,
      academy ? `${base}/dashboard?phase2=fullstack&level=${milestone.number}` :
        `${base}/sprint-board?board=programme&sprint=${encodeURIComponent(milestone.sprintId)}`,
      (milestone.tasks || []).filter(task => task.mine && task.state !== "Accepted").length,
    );
    const learner = p?.learners?.find((row) => row.userId === user._id);
    const rules = p?.rules?.at(-1);
    if (showEntry && rules && !learner?.data?.ruleAcks?.[rules.version])
      add(
        "Read and acknowledge rules",
        "Review the current programme rules or ask for clarification.",
        programmePath(user.role, "game-rules"),
      );
    if (showEntry && openDay && !active && !recovery)
      add(
        "Open today's activities",
        `Continue Day ${openDay.day}. Check each activity's availability before starting.`,
        programmePath(user.role, "dashboard"),
      );
    const ready = ownTasks.filter(
      (task) => !["Done", "Review"].includes(task.status),
    );
    if (ready.length && !data.alumniMap)
      add(
        "Review your objectives",
        "Check deadlines, prerequisites and feedback before submitting.",
        flow.objectivesHref,
        ready.length,
      );
    if (showEntry && p?.publication && !recovery)
      add(
        "View your published results",
        "Your personal marks and published outcome.",
        programmePath(user.role, "results"),
      );
    if (flow.hasSprints && !data.story?.flight) add(
      "Programme sprint work",
      "Open assigned sprint tasks, evidence and reviews.",
      `${base}/sprint-board?board=programme`,
    );
    if (academy && !data.story?.flight && flow.hasAcademy) add(
      "View level objectives", "Continue your assigned academy tasks, saved submissions and staff feedback.", `${base}/objectives`,
    );
    add(
      data.story?.flight ? "Ask MC" : "Campfire · Team and help",
      data.story?.flight ? "Ask for help with your current flight activity." : "Talk to your team or open a support request.",
      data.story?.flight ? programmePath(user.role, "ask-mc") : `${base}/team-room`,
    );
  } else {
    if (p?.graduation?.enabled && (p.graduation.eligibleCount ?? ((p.graduation.counts?.ready || 0) + (p.graduation.counts?.reviewed || 0))) > 0) {
      const flow = p.graduation;
      stage = "Flight · Cohort review and release";
      add(
        "Approve all & release Phase 2",
        "MC or CC can approve completed players, publish results and release crews in one action.",
        programmePath(user.role, "results"),
        flow.eligibleCount ?? (flow.counts?.ready || 0) + (flow.counts?.reviewed || 0),
      );
    }
    const reviews = (data.tasks || []).filter(
      (task) => task.status === "Review",
    );
    if (reviews.length && !centre && flow.hasSprints)
      add(
        "Review submitted objectives",
        "Inspect evidence and record feedback for your teams.",
        `${base}/sprints`,
        reviews.length,
      );
    if (flow.hasAcademy) add(
      "Review academy work", "Inspect assigned teams' saved academy tasks, evidence and level reviews.", `${base}/ide`,
    );
    const overdue = p?.overdueReviews?.length || 0;
    if (overdue && !p?.graduation?.enabled)
      add(
        "Review waiting assessments",
        "Submitted evidence has been waiting at least 24 hours.",
        programmePath(user.role, "assessments"),
        overdue,
      );
    if (centre) {
      add(
        "Programme setup",
        "Check accounts, content, schedules and release readiness.",
        programmePath(user.role, "setup"),
      );
      if (p?.signoff && !p.publication)
        add(
          "Check result publication",
          "MC signoff is recorded. Review remaining publication gates.",
          programmePath(user.role, "results"),
        );
      if (flow.hasSprints) add(
        "Sprint setup and permissions",
        "Load approved content and review ownership and kickoff.",
        `${base}/setup?programme=setup#programme-setup`,
      );
    } else {
      if (openDay)
        add(
          "Manage today's delivery",
          `Day ${openDay.day}: agenda, class completion and recaps.`,
          programmePath(user.role, "announcements"),
        );
      if (!p?.graduation?.enabled)
        add(
          "Programme assessments",
          "Review submissions, verification requirements and signoff readiness.",
          programmePath(user.role, "assessments"),
        );
      if (flow.hasSprints) add(
        "Sprint work and reviews",
        "Open programme tasks and your independent review queue.",
        `${base}/sprints?board=programme`,
      );
    }
    add(
      p?.graduation?.enabled
        ? "Cohort results and Phase 2"
        : "Results, recovery and teams",
      "Follow the approved outcome and team publication workflow.",
      programmePath(user.role, "results"),
    );
  }
  return {
    stage,
    title: gamer
      ? "Your next steps"
      : centre
        ? "Council action desk"
        : "Guide's action desk",
    actions: actions.slice(0, 3),
  };
}
