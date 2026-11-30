import { models } from "./db.js";
import { sprintRoleAssignments, sprintTaskOwners } from "./role-rotation.js";

// Upgrade only unsealed vacant-seat work. Active learners keep their cards,
// submitted evidence, task stages and original timers across deployment.
export async function upgradeFlexibleSprint(sprint, session, now = new Date()) {
  if (
    ["DRAFT", "CLOSED"].includes(sprint.state) ||
    (sprint.data.roleRotationVersion || 0) >= 2 ||
    !Array.isArray(sprint.data.template?.tasks)
  )
    return;
  for (const team of sprint.data.teams) {
    if (!team.members.length) continue;
    team.roleAssignments = sprintRoleAssignments(
      team.members,
      sprint.data.number,
    );
    const intended = sprintTaskOwners(
      sprint.data.template.tasks,
      team.members,
      team.commanderId,
    );
    const cards = await models.PilotTask.find({
      sprintId: sprint._id,
      teamId: team.teamId,
      state: { $nin: ["Accepted", "In Review"] },
      userId: { $nin: team.members },
    })
      .session(session)
      .lean();
    for (const card of cards) {
      const to = intended[card.data.code] || team.members[0];
      await models.PilotTask.updateOne(
        { _id: card._id },
        {
          $set: { userId: to },
          $inc: { version: 1 },
          $push: {
            "data.ownershipHistory": {
              from: card.userId,
              to,
              at: now,
              reason: "Active players cover vacant team responsibilities",
            },
          },
        },
        { session },
      );
      team.owners ||= {};
      team.owners[card.data.code] = to;
    }
  }
  sprint.data.roleRotationVersion = 2;
}
