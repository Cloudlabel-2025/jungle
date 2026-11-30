import { randomUUID } from "node:crypto";
import { connect, models, transaction } from "./db.js";
import { demand } from "./access-scope.js";
import { requireExpedition } from "./player-stage.js";
import { projectContributor } from "./shared-team-work.js";

export async function recordTeamContribution(actor, body, now = new Date()) {
  await connect();
  demand(
    body &&
      Object.keys(body).every((k) =>
        ["taskId", "summary", "evidenceReferences", "version"].includes(k),
      ),
    "Provide only contribution fields.",
    400,
  );
  demand(
    typeof body.taskId === "string" &&
      Number.isInteger(body.version) &&
      body.version >= 0,
    "Refresh the shared task before contributing.",
    400,
  );
  demand(
    typeof body.summary === "string" &&
      body.summary.trim().length >= 10 &&
      body.summary.length <= 4000,
    "Explain your contribution in 10–4000 characters.",
    400,
  );
  demand(
    Array.isArray(body.evidenceReferences) &&
      body.evidenceReferences.length >= 1 &&
      body.evidenceReferences.length <= 10 &&
      body.evidenceReferences.every(
        (v) =>
          typeof v === "string" && v.trim().length >= 3 && v.length <= 1000,
      ),
    "Provide 1–10 evidence references.",
    400,
  );
  return transaction(async (session) => {
    const user = await models.User.findById(actor._id).session(session).lean();
    demand(
      user?.role === "GAMER" && user.active !== false,
      "An active player account is required.",
      403,
    );
    await requireExpedition(user, session);
    await models.Cohort.updateOne(
      { _id: user.cohortId || "alpha" },
      { $inc: { accessRevision: 1 } },
      { session },
    );
    const task = await models.Task.findById(body.taskId)
      .session(session)
      .lean();
    demand(
      task &&
        task.sharedWithTeam &&
        task.teamId === user.teamId &&
        projectContributor(task, user),
      "This shared task belongs to another team.",
      403,
    );
    demand(
      !["Review", "Done"].includes(task.status) && !task.membershipPaused,
      "Submitted or paused work cannot be changed.",
      409,
    );
    demand(
      (task.workVersion || 0) === body.version,
      "The shared task changed. Refresh it before adding your contribution.",
      409,
    );
    demand(
      (task.contributionHistory?.length || 0) < 500,
      "This task's contribution history is full. Ask your guide to review it.",
      409,
    );
    const entry = {
      id: randomUUID(),
      by: user._id,
      at: now,
      summary: body.summary.trim(),
      evidenceReferences: body.evidenceReferences.map((v) => v.trim()),
    };
    await models.Task.updateOne(
      { _id: task._id },
      { $push: { contributionHistory: entry }, $inc: { workVersion: 1 } },
      { session },
    );
    return { success: true, version: (task.workVersion || 0) + 1 };
  });
}
