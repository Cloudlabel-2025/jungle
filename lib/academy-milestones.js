import { academyRewardReceipt } from "./academy-reward-receipts.js";
// Snapshot-only milestones: automated checks alone never count as completion.
export function academyMilestoneState(data, userId, level, attempt = 0) {
  const active = new Set((data.members || []).map((p) => p._id));
  const rows = (data.works || []).filter(
    (w) => !w.archivedAt && w.level === level && active.has(w.userId),
  );
  const own = rows.filter(
    (w) => w.userId === userId && (w.retryAttempt || 0) === attempt,
  );
  const base = rows.filter((w) => !w.retryAttempt);
  const accepted = own.filter((w) => w.state === "ACCEPTED");
  const personal = own.length > 0 && accepted.length === own.length;
  const approved =
    personal &&
    own.every(
      (w) => !w.staffApprovalRequired || w.levelReview?.decision === "ACCEPT",
    );
  const team =
    data.levels?.find((l) => l.number === level)?.tasksComplete === true &&
    base.length > 0 &&
    [...active].every((id) => base.some((w) => w.userId === id)) &&
    base.every((w) => w.state === "ACCEPTED");
  const cleared =
    team && data.levels?.find((l) => l.number === level)?.complete === true;
  const reward = data.rewards?.find(
    (r) => r.userId === userId && r.level === level,
  );
  const previousLevel = data.levels?.find((l) => l.number === level - 1);
  const currentLevel = data.levels?.find((l) => l.number === level);
  const priorGrade =
    (data.works || []).find(
      (w) =>
        !w.archivedAt &&
        !w.retryAttempt &&
        w.userId === userId &&
        w.level === level - 1 &&
        w.levelReview?.decision === "ACCEPT",
    )?.levelReview?.stars || 0;
  const rewardReceipt = academyRewardReceipt(data, userId, level, attempt);
  const previousRewardReceipt = academyRewardReceipt(
    data,
    userId,
    level - 1,
    0,
  );
  return {
    level,
    attempt,
    transitionReady:
      !attempt &&
      level > 1 &&
      previousLevel?.complete === true &&
      currentLevel?.unlocked === true &&
      own.length > 0 &&
      own.every((w) => w.state === "WORKING" && !(w.submissionVersion > 0)),
    previousLevel: level - 1,
    previousStars: priorGrade,
    levelName: currentLevel?.name || `Level ${level}`,
    rewardReceipt,
    previousRewardReceipt,
    rewardReceiptToReveal: approved
      ? rewardReceipt
      : previousLevel?.complete
        ? previousRewardReceipt
        : null,
    tasks: own.map((w) => ({
      id: w._id,
      accepted: w.state === "ACCEPTED",
      number: w.taskNumber ?? (w.taskIndex || 0) + 1,
      version: w.version || 0,
    })),
    done: accepted.length,
    total: own.length,
    personal,
    approved,
    team,
    cleared: !attempt && cleared,
    stars:
      own.find((w) => w.levelReview?.decision === "ACCEPT")?.levelReview
        .stars || 0,
    feedback:
      own.find((w) => w.levelReview?.decision === "ACCEPT")?.levelReview
        .reason || "",
    xp: reward?.creditedXp || 0,
    trophies: reward?.creditedTrophies || 0,
    teamRevision: base
      .map((w) => `${w._id}@${w.version || 0}`)
      .sort()
      .join(","),
    crew: (data.members || []).map((p) => {
      const tasks = base.filter((w) => w.userId === p._id);
      return {
        id: p._id,
        name: p.name,
        done: tasks.filter((w) => w.state === "ACCEPTED").length,
        total: tasks.length,
      };
    }),
  };
}

export function academyMilestoneEvent(previous, next) {
  if (!next.total) return null;
  const completed = previous
    ? next.tasks.filter(
        (t) =>
          t.accepted &&
          previous.tasks?.some((old) => old.id === t.id && !old.accepted),
      )
    : [];
  let kind = null;
  if (next.transitionReady && (!previous || !previous.transitionReady))
    kind = "transition";
  else if (next.cleared && previous && !previous.cleared) kind = "cleared";
  else if (next.approved && previous && !previous.approved) kind = "approved";
  else if (
    next.rewardReceiptToReveal &&
    next.rewardReceiptToReveal.id !== previous?.rewardReceiptToReveal?.id
  )
    kind = "reward";
  else if (
    next.team &&
    !next.attempt &&
    !next.cleared &&
    (!previous || !previous.team)
  )
    kind = "team";
  else if (next.personal && !next.cleared && (!previous || !previous.personal))
    kind = "personal";
  else if (completed.length) kind = "task";
  if (!kind) return null;
  const signature = next.tasks
    .map((t) => `${t.id}@${t.version}`)
    .sort()
    .join(",");
  return {
    kind,
    state: next,
    completed: completed.map((t) => t.number),
    id: `${next.level}:${next.attempt}:${kind}:${signature}:${
      kind === "task"
        ? completed
            .map((t) => `${t.id}@${t.version}`)
            .sort()
            .join(",")
        : ["team", "cleared"].includes(kind)
          ? next.teamRevision
          : ""
    }`,
  };
}

export function academyMilestoneValid(event, state) {
  return Boolean(
    event &&
    state.total &&
    event.state.level === state.level &&
    event.state.attempt === state.attempt &&
    (event.kind === "reward"
      ? Boolean(
          state.rewardReceiptToReveal &&
          state.rewardReceiptToReveal.id ===
            event.state.rewardReceiptToReveal?.id,
        )
      : event.kind === "transition"
        ? state.transitionReady
        : event.kind === "personal"
          ? state.personal
          : event.kind === "team"
            ? state.team
            : event.kind === "cleared"
              ? state.cleared
              : event.kind === "approved"
                ? state.approved
                : true),
  );
}

export function academyMilestoneDialogue(event) {
  const s = event.state,
    retry = s.attempt ? `retry ${s.attempt}` : `Level ${s.level}`;
  const prefix = event.completed?.length
    ? `${event.completed.length === 1 ? `Task ${event.completed[0]}` : `${event.completed.length} tasks`} complete! `
    : "";
  const common = {
    mood: "celebrate",
    celebration: ["cleared", "transition", "reward"].includes(event.kind)
      ? "grand"
      : "small",
  };
  if (event.kind === "reward")
    return {
      ...common,
      title: `Your Level ${s.rewardReceiptToReveal.level} rewards!`,
      text: "Your earned XP and trophies are ready to reveal. Tap Reveal my rewards and let's celebrate what you've achieved together!",
    };
  if (event.kind === "transition")
    return {
      ...common,
      title: `Level ${s.level} is unlocked!`,
      text: `We did it! Your team cleared Level ${s.previousLevel}, and CC/MC approved the team's work.${s.previousStars ? ` You earned ${s.previousStars} overall stars.` : ""} Now let's explore ${s.levelName} together. Your next set of tasks is ready!`,
    };
  if (event.kind === "cleared")
    return {
      ...common,
      title: `Level ${s.level} cleared!`,
      text: `${prefix}Your whole team has finished its tasks and all required CC/MC approvals are complete. ${s.level < 10 ? "Our next adventure is ready!" : "You've completed the full-stack expedition!"}`,
    };
  if (event.kind === "team")
    return {
      ...common,
      title: "The whole crew made it!",
      text: `${prefix}Your team has finished all required tasks for Level ${s.level}. Now wait for CC/MC to review your work and learning explanations. The next level opens after everyone's required approval.`,
    };
  if (event.kind === "approved")
    return {
      ...common,
      title: "Your result is approved!",
      text: `CC/MC approved your ${retry} with ${s.stars || "validated"} stars. ${s.attempt ? "Your retry uses reduced rewards and doesn't change the team's level clearance." : "Hold here while the rest of the team's required reviews are completed."}`,
    };
  if (event.kind === "personal")
    return {
      ...common,
      title: `All ${s.total} of your tasks are done!`,
      text: `${prefix}${s.attempt ? "Your retry tasks are complete! Wait for CC/MC to review this attempt. Your accepted original result stays safe." : s.team ? "Your team has finished its tasks too. Hold here for CC/MC review." : "Great work! Hold here while your teammates finish their missions. CC/MC will review your work and what you learnt before awarding stars and rewards."}`,
    };
  return {
    ...common,
    title: prefix.trim() || "Our next adventure",
    text: `Your work is accepted. You've completed ${s.done} of ${s.total} assigned tasks in ${retry}. Ready to investigate the next one together? Stars and rewards come after CC/MC approval.`,
  };
}
