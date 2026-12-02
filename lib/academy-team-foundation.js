import { teamFoundationVersion } from "./academy-foundation.js";
import {
  foundationReference,
  foundationFiles,
} from "./academy-foundation-project.js";
import { individualTask } from "./academy-individual-project.js";
import { foundationRuntimeContract } from "./foundation-runtime-contract.js";

export function foundationProjectRuntimeContract(project, works, level) {
  if (!project?.files?.["public/assignment.json"]) return undefined;
  const id = JSON.parse(project.files["public/assignment.json"]).id;
  const baseline = works.find(work => work.level === level && work.assignmentVersion === teamFoundationVersion && individualTask(work).id === id);
  return baseline ? foundationRuntimeContract(foundationReference(baseline), level) : undefined;
}

export const foundationProjectId = (enrollmentId, level) =>
  `${enrollmentId}:foundation:${teamFoundationVersion}:${level}`;

// The shared build contains every active assignment's faults. Private branches
// are never used as a team baseline. Only accepted, file-scoped repairs publish.
export function initialFoundationProject(works, level) {
  const rows = works.filter(
    (w) =>
      w.level === level &&
      !w.archivedAt &&
      !w.retryAttempt &&
      w.assignmentVersion === teamFoundationVersion,
  );
  if (!rows.length) return null;
  const files = { ...foundationReference(rows[0]).files },
    contributions = {};
  for (const work of rows) {
    const task = individualTask(work);
    files[task.file] =
      work.state === "ACCEPTED"
        ? (work.projectFiles?.[task.file] ?? files[task.file])
        : foundationFiles({ ...work, projectFiles: undefined })[task.file];
    if (work.state === "ACCEPTED")
      contributions[task.file] = {
        workId: work._id,
        userId: work.userId,
        assignmentId: task.id,
      };
  }
  return { files, contributions, version: 0 };
}

export function publishFoundationRepair(project, work, files) {
  const task = individualTask(work),
    previous = project.contributions?.[task.file];
  // A retry keeps its own evidence and rewards; it cannot replace a sealed
  // contribution. No unrelated file from a private branch can enter this build.
  if (previous) return { ...project, published: false };
  return {
    files: { ...project.files, [task.file]: files[task.file] },
    contributions: {
      ...project.contributions,
      [task.file]: {
        workId: work._id,
        userId: work.userId,
        assignmentId: task.id,
      },
    },
    version: project.version + 1,
    published: true,
  };
}
