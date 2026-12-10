import { helicopterPart } from "./helicopter-repair.js";
import { academyReviewFeedback } from "./academy-review-feedback.js";
import { projectTaskPosition, academyOwnsWork } from "./academy-workspace.js";
import { academyRetryCancellationPlan } from "./academy-retry-cancellation.js";
import {
  guidedStarterMode,
  isLearningFoundation,
} from "./academy-foundation.js";
import {
  academyRewardAccount,
  creditAcademyReward,
  upgradeLegacyAcademyReward,
} from "./academy-rewards-store.js";
import { academyPersonalResult } from "./academy-rewards.js";
import { playerBalance, spendPlayerEnergy, ist } from "./rules.js";
import { academyWorkStars, academyLevelResult, ACADEMY_TEAM_SCORE_VERSION } from "./academy-results.js";
import { taskRequirementsVersion } from "./academy-task-requirements.js";
import { randomUUID, createHash } from "node:crypto";
import { sanitizeInputCounts } from "./assessed-input-policy.js";
import { connect, models, transaction } from "./db.js";
import { scope, permitted, demand } from "./access-scope.js";
import { requireExpedition } from "./player-stage.js";
import { requirePhaseTwoAttendance } from "./phase-two-attendance.js";
import {
  academyVersion,
  academyLevels,
  academyStack,
  academyFeatures,
  academyFeatureGoals,
} from "./academy-curriculum.js";
import {
  chooseGaps,
  publicPuzzle,
  publicInvestigation,
  investigationSource,
  validateInvestigationSource,
  checkInvestigation,
  checkPuzzle,
  assemblePuzzle,
} from "./academy-puzzles.js";
import { academyStarter } from "./academy-starter.js";
import { alumniVersion, alumniLevels, alumniAssignments, alumniBrief, canAdoptAlumni, usesAlumni, alumniProjectId } from "./alumni-curriculum.js";
import { alumniStarter, alumniTestFiles } from "./alumni-starter.js";
import { alumniModuleTests, upgradeAlumniProject } from "./alumni-module-starter.js";
import { alumniModulesVersion } from "./alumni-modules.js";
import {formattedFoundationStarter} from './foundation-starter-format.js';
import {buildHandInLimits} from './build-hand-in.js';
import {verifyGithubAssignment} from './github-store.js';
import {validateRepositoryAssignment,repositorySubmission,publicTeamRepository,teamRepositoryPolicy} from './team-repository.js';
import { alumniProjectFileAccess, assertAlumniProjectSave } from "./alumni-file-access.js";
import { projectFileAccessVersion } from "./alumni-file-rules.js";
import { validateTeamFiles, validateAlumniFiles } from "./team-lab-project.js";
import { collegeContext } from "./college-context.js";
import {
  foundationVersion,
  individualVersion,
  teamFoundationVersion as learningVersion,
  isPrivateFoundation,
  foundationLevels,
  foundationRole,
  individualRole,
  assignmentRole,
  individualSeat,
  foundationPrerequisite,
  foundationTaskPosition,
} from "./academy-foundation.js";
import { individualTask } from "./academy-individual-project.js";
import { missingFoundationTasks } from "./academy-workload.js";
import { formerAcademyContributors } from "./academy-contributors.js";
import {activateStaffReviewPolicy,reviewAcademyLevel,STAFF_REVIEW_POLICY} from "./academy-level-review.js";
import {
  foundationProjectId,
  initialFoundationProject,
  publishFoundationRepair,
  foundationProjectRuntimeContract,
} from "./academy-team-foundation.js";
import {
  publicFoundation,
  foundationFiles,
  validateFoundationFiles,
  checkFoundation,
} from "./academy-foundation-project.js";

const roles = ["GAMER", "MISSION_COMMANDER", "CENTRE_COMMAND"];
const text = (value, label, min = 10, max = 4000) => {
  demand(
    typeof value === "string" &&
      value.trim().length >= min &&
      value.length <= max,
    `${label}: enter ${min}–${max} characters.`,
    400,
  );
  return value.trim();
};
const url = (value, label) => {
  const s = text(value, label, 8, 1000);
  let parsed;
  try {
    parsed = new URL(s);
  } catch {
    demand(false, `${label}: enter an HTTPS URL.`, 400);
  }
  demand(
    parsed.protocol === "https:" && !parsed.username && !parsed.password,
    `${label}: enter an HTTPS URL without credentials.`,
    400,
  );
  return parsed.href;
};
const idFor = (team) => `academy:${team}`;
async function access(actor, teamId, session = null, write = false) {
  const a = await scope(actor, session),
    u = a.user;
  demand(
    u.active !== false && roles.includes(u.role),
    "An active expedition account is required.",
    403,
  );
  if (u.role === "GAMER") await requireExpedition(u, session);
  else
    demand(
      permitted(u, write ? "game:write" : "reports:read") ||
        permitted(u, "sprint:write"),
      "Full-stack learning permission is required.",
      403,
    );
  const team = a.teams.find(
    (t) => t._id === (u.role === "GAMER" ? u.teamId : teamId),
  );
  demand(
    team && (!teamId || team._id === teamId),
    "Choose a team within your college and management scope.",
    403,
  );
  if (write)
    await models.Cohort.updateOne(
      { _id: team.cohortId || "alpha" },
      { $inc: { accessRevision: 1 } },
      { session },
    );
  const members = await models.User.find({
    teamId: team._id,
    role: "GAMER",
    active: { $ne: false },
  })
    .select("_id name teamId active teamMembershipStatus avatar characterVariant")
    .sort({ _id: 1 })
    .session(session)
    .lean();
  return {
    u,
    team,
    members,
    id: idFor(team._id),
    cohortId: team.cohortId || "alpha",
  };
}
async function event(a, kind, details, session, workId) {
  const [created] = await models.AcademyEvent.create(
    [
      {
        _id: randomUUID(),
        enrollmentId: a.id,
        teamId: a.team._id,
        actorId: a.u._id,
        workId,
        kind,
        details,
        createdAt: new Date(),
      },
    ],
    { session },
  );
  return created._id;
}
const owns = (a, w) =>
  a.u.role === "GAMER" &&
  academyOwnsWork(a.u._id,w,a.members.map(p=>p._id));
const complete = (works, n) => academyLevelResult(works, n).complete;
function safeWork(a, w, works = []) {
  const unlocked = foundationPrerequisite(w, works);
  const position = w.kind === "FOUNDATION" ? foundationTaskPosition(w, works) : projectTaskPosition(w, works);
  const editable = owns(a, w) && unlocked,
    staff = a.u.role !== "GAMER";
  const base = {
    _id: w._id,
    level: w.level,
    slot: w.slot,
    taskIndex: w.taskIndex,
    ...position,
    missionRole: w.missionRole,
    locked: !unlocked,
    expectedCoreTasks: w.expectedCoreTasks,
    feature: alumniBrief(w)?.title || academyFeatures[w.slot],
    featureGoal: alumniBrief(w)?.goal || academyFeatureGoals[w.slot],
    ...(alumniBrief(w) ? { brief: alumniBrief(w) } : {}),
    userId: w.userId,
    originalUserId: w.originalUserId,
    assignmentVersion: w.assignmentVersion,
    assignmentId: w.assignmentId,
    starterMode: w.starterMode,
    core: w.core,
    retryAttempt: w.retryAttempt || 0,
    retryOf: w.retryOf,
    kind: w.kind,
    state: w.state,
    version: w.version,
    submissionVersion: w.submissionVersion,
    canWork: editable,
    ownershipHistory: staff ? w.ownershipHistory || [] : (w.ownershipHistory || []).map(({from,to,at,ranking})=>({from,to,at,ranking})),
    updatedAt: w.updatedAt,
    review: w.review,
    stars: academyWorkStars(w),
    staffApprovalRequired: Boolean(w.staffApprovalRequired),
    levelReview: w.levelReview,
  };
  if (!editable && owns(a, w) && w.kind === "FOUNDATION") {
    const brief = publicFoundation(w, position);
    base.brief = { title: brief.title, goal: brief.goal, roleLabel: brief.roleLabel,
      requirements: brief.requirements, output: brief.output };
  }
  const { files, ...evidence } = w.evidence || {};
  if (editable || staff)
    return {
      ...base,
      answers: w.level === 1 ? undefined : w.answers || {},
      evidence: {
        ...evidence,
        sourceAvailable: Boolean(files) || Boolean(evidence.sourceAvailable),
      },
      result: w.result,
      guidedBackupId: w.guidedBackupId,
      puzzle:
        w.kind === "FOUNDATION"
          ? publicFoundation(w, position)
          : w.kind === "REPAIR"
            ? w.level === 1
              ? publicInvestigation(w)
              : publicPuzzle(w)
            : undefined,
    };
  return base;
}
export async function academySnapshot(actor, teamId, knownRevision) {
  await connect();
  const a = await access(actor, teamId),
    enrollment = await models.AcademyEnrollment.findById(a.id).lean();
  if(enrollment && !enrollment.staffReviewPolicy) await transaction(async session=>{
    const current=await models.AcademyEnrollment.findById(a.id).session(session).lean();
    const rows=await models.AcademyWork.find({enrollmentId:a.id,archivedAt:{$exists:false}}).session(session).lean();
    await activateStaffReviewPolicy(current,rows,a.members,session);
  });
  const currentEnrollment = enrollment ? await models.AcademyEnrollment.findById(a.id).lean() : null;
  const repository=await models.TeamRepository.findById(a.team._id).lean();
  const revision = `staff-review-v1:${teamRepositoryPolicy}:${repository?.version||0}:${repository?.projectLinkedVersion||0}:${taskRequirementsVersion}:${projectFileAccessVersion}:${ACADEMY_TEAM_SCORE_VERSION}:${alumniVersion}:${alumniModulesVersion}:${currentEnrollment?.version ?? -1}:${a.members.map((p) => `${p._id}:${p.name}`).join(",")}`;
  if (knownRevision === revision) return { unchanged: true, revision };
  const works = enrollment
    ? await models.AcademyWork.find({
        enrollmentId: a.id,
        archivedAt: { $exists: false },
      })
        .select("-evidence.files")
        .sort({ level: 1, retryAttempt: -1, slot: 1, taskIndex: 1 })
        .lean()
    : [];
  if (a.u.role !== "GAMER" && works.length) {
    // Review the learner's submitted words, even if a returned task has a newer draft.
    // One scoped query retrieves text only; source files stay behind the source endpoint.
    const submitted = await models.AcademyEvent.aggregate([
      { $match: { enrollmentId: a.id, workId: { $in: works.map(w => w._id) }, kind: "SUBMITTED" } },
      { $project: { workId: 1, createdAt: 1, "details.evidence.explanation": 1, "details.evidence.summary": 1 } },
      { $sort: { workId: 1, createdAt: -1, _id: -1 } },
      { $group: { _id: "$workId", evidence: { $first: "$details.evidence" }, submittedAt: { $first: "$createdAt" } } },
    ]);
    const byWork = new Map(submitted.map(row => [row._id, row]));
    for (const work of works) {
      const row = byWork.get(work._id);
      if (row) work.submittedUnderstanding = { ...row.evidence, submittedAt: row.submittedAt };
    }
  }
  const certificates = enrollment
    ? await models.AcademyCertificate.find({
        enrollmentId: a.id,
        ...(a.u.role === "GAMER" ? { userId: a.u._id } : {}),
      }).lean()
    : [];
  return {
    team: { id: a.team._id, name: a.team.name },
    teamRepository:publicTeamRepository(repository,a.u.role!=='GAMER'),
    user: { id: a.u._id, role: a.u.role },
    members: a.members,
    formerContributors: await formerAcademyContributors(works, a.members.map(p => p._id)),
    enrolled: Boolean(enrollment),
    revision,
    enrollmentVersion: currentEnrollment?.version ?? 0,
    rewards: enrollment
      ? await models.AcademyReward.find({
          enrollmentId: a.id,
          ...(a.u.role === "GAMER" ? { userId: a.u._id } : {}),
        }).lean()
      : [],
    rewardReceipts: enrollment && a.u.role === "GAMER"
      ? await models.AcademyEvent.find({enrollmentId:a.id,kind:"LEVEL_REWARD","details.userId":a.u._id})
          .select("_id createdAt details.userId details.level details.attempt details.xp details.trophies details.rewardVersion details.adjustment")
          .sort({createdAt:-1,_id:-1}).limit(200).lean()
      : [],
    curriculumVersion: enrollment?.curriculumVersion || foundationVersion,
    levels: (
      usesAlumni(enrollment) ? alumniLevels(enrollment.definition.levels) : enrollment?.curriculumVersion === learningVersion
        ? (canAdoptAlumni(enrollment, works) ? alumniLevels(foundationLevels(enrollment.definition.levels, learningVersion)) : foundationLevels(enrollment.definition.levels, learningVersion))
        : enrollment?.definition?.levels || alumniLevels(foundationLevels(academyLevels, learningVersion))
    ).map((level) => ({
      ...level,
      ...academyLevelResult(works, level.number),
      helicopterPart: {
        ...helicopterPart(level.number),
        earned: complete(works, level.number),
      },
      unlocked: level.released !== false && (level.number === 1 || complete(works, level.number - 1)),
    })),
    stack: enrollment?.definition?.stack || academyStack,
    works: works.map((w) => ({ ...safeWork(a, w, works),
      ...(a.u.role !== "GAMER" && w.submittedUnderstanding ? {submittedUnderstanding: w.submittedUnderstanding} : {}) })),
    archivedWorks: enrollment?.foundationUpgrade
      ? (
          await models.AcademyWork.find({
            enrollmentId: a.id,
            archivedAt: { $exists: true },
            retryCancelledAt: { $exists: false },
            ...(a.u.role === "GAMER" ? { userId: a.u._id } : {}),
          })
            .select(
              "_id level slot userId state review staffApprovalRequired levelReview archivedAt archivedCurriculumVersion",
            )
            .sort({ level: 1, slot: 1 })
            .lean()
        ).map((work) => ({ ...work, stars: academyWorkStars(work) }))
      : [],
    foundationUpgrade: enrollment?.foundationUpgrade,
    certificates,
    canIssue: a.u.role === "CENTRE_COMMAND" && permitted(a.u, "game:write"),
    serverTime: new Date().toISOString(),
  };
}
export async function academyFoundationProject(actor, teamId, level, version) {
  await connect();
  const a = await access(actor, teamId);
  demand([1, 2].includes(level), "Choose foundation level 1 or 2.", 400);
  const works = await models.AcademyWork.find({
    enrollmentId: a.id,
    level,
    archivedAt: { $exists: false },
    retryAttempt: { $in: [null, 0] },
  })
    .select("-evidence")
    .lean();
  const project =
    (await models.AcademyProject.findById(
      foundationProjectId(a.id, level),
    ).lean()) ||
    (Number(version) === 0 &&
    works.some((w) => w.assignmentVersion === learningVersion)
      ? { version: 0, contributions: {} }
      : initialFoundationProject(works, level));
  demand(
    project,
    "This team is using its saved earlier curriculum. A reviewed upgrade is required for the shared build.",
    409,
  );
  return {
    version: project.version,
    updatedBy: project.updatedBy,
    updatedAt: project.updatedAt,
    updatedByName: a.members.find((member) => member._id === project.updatedBy)
      ?.name,
    taskCount: works.filter((w) => w.assignmentVersion === learningVersion)
      .length,
    contributions: project.contributions || {},
    ...(Number(version) === project.version
      ? { unchanged: true }
      : { files: project.files, runtimeContract: foundationProjectRuntimeContract(project, works, level) }),
  };
}
export async function academyProject(actor, teamId, version, selectedLevel) {
  await connect();
  const a = await access(actor, teamId);
  const enrollment = await models.AcademyEnrollment.findById(a.id).lean();
  let project = await models.AcademyProject.findById(alumniProjectId(enrollment || { _id: a.id })).lean();
  demand(project, usesAlumni(enrollment) ? "Prepare Level 3 tasks from Objectives before opening the alumni project." : "Enter Phase 2 level 1 from the game map first.", 409);
  const works = await models.AcademyWork.find({
    enrollmentId: a.id,
    archivedAt: { $exists: false },
  })
    .select("enrollmentId slot taskIndex ownershipHistory level core state expectedCoreTasks staffApprovalRequired levelReview retryAttempt kind userId membershipPaused assignmentId assignmentVersion")
    .lean();
  demand(
    complete(works, 2),
    "Complete the first two repair levels before opening the project studio.",
    409,
  );
  if(usesAlumni(enrollment)) {
    // Existing Level 3 players receive the complete tree on refresh, without
    // needing to leave their current task. CAS preserves concurrent saves.
    let manifest;
    try {manifest=JSON.parse(project.files['course/level.json'] || '{}');} catch {}
    const publishedTests={...alumniTestFiles(),...alumniModuleTests()};
    if(manifest?.version!==alumniModulesVersion || Object.entries(publishedTests).some(([path,source])=>project.files[path]!==source)) {
      const files={...upgradeAlumniProject(project.files,Math.max(3,...works.map(w=>w.level))),...publishedTests};
      await models.AcademyProject.updateOne({_id:project._id,version:project.version},{$set:{files,updatedAt:new Date()},$inc:{version:1}});
      project=await models.AcademyProject.findById(project._id).lean();
    }
  }
  return {
    version: project.version,
    updatedBy: project.updatedBy,
    updatedAt: project.updatedAt,
    teamRepository:publicTeamRepository(await models.TeamRepository.findById(a.team._id).lean(),a.u.role!=='GAMER'),
    fileAccess: usesAlumni(enrollment)
      ? alumniProjectFileAccess(works, a.members, a.u,
          alumniLevels(enrollment.definition.levels).filter(l => l.released !== false && (l.number === 1 || complete(works, l.number - 1))).map(l => l.number), selectedLevel)
      : { restricted: false },
    ...(Number(version) === project.version
      ? { unchanged: true }
      : { files: project.files }),
  };
}
async function buildSubmissionStatus(a,enrollment,work,session=null){
  const brief=alumniBrief(work),rules=brief?.fileAccess;
  const escaped=value=>value.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  const paths=rules ? [...rules.files,...rules.prefixes.map(p=>new RegExp(`^${escaped(p)}`)),...rules.testPrefixes.map(p=>new RegExp(`^${escaped(p)}.*\\.test\\.js$`))] : null;
  const contribution=await models.AcademyEvent.exists({enrollmentId:a.id,actorId:a.u._id,kind:'PROJECT_SAVED',createdAt:{$gte:work.createdAt},...(brief?{'details.projectId':alumniProjectId(enrollment),'details.paths':{$in:paths}}:{})}).session(session);
  const project=await models.AcademyProject.findById(alumniProjectId(enrollment)).session(session).lean();
  const checks=[{id:'saved',label:'Your code is saved',passed:Boolean(project&&contribution),message:'Save a change to one of this task’s assigned files in Code Lab first.'}];
  if(brief){
    checks.push({id:'source',label:'Task files are present',passed:brief.artifacts.every(path=>typeof project?.files?.[path]==='string'&&project.files[path].trim()),message:'Your saved project is missing a required task file. Open Code Lab and refresh the project.'});
    checks.push({id:'course',label:'Published checks are up to date',passed:Object.entries({...alumniTestFiles(),...alumniModuleTests()}).every(([path,source])=>project?.files?.[path]===source),message:'The published checks need an update. Use Load team changes in Code Lab; your saved code is retained.'});
    let scripts;try{scripts=JSON.parse(project?.files?.['package.json']).scripts;}catch{}
    const required=JSON.parse(alumniStarter()['package.json']).scripts;
    checks.push({id:'scripts',label:'Assessment commands are intact',passed:['test','test:mongo','test:all'].every(key=>scripts?.[key]===required[key]),message:'The assessment commands have changed. Ask CC/MC to restore the published package.json test commands.'});
  }
  return {project,checks};
}
export async function academyBuildReadiness(actor,teamId,workId){
  await connect();const a=await access(actor,teamId);
  const work=await models.AcademyWork.findOne({_id:workId,enrollmentId:a.id,archivedAt:{$exists:false}}).lean();
  demand(work&&work.kind==='BUILD'&&owns(a,work),'Choose your own active project task.',403);
  const enrollment=await models.AcademyEnrollment.findById(a.id).lean();
  const {checks,project}=await buildSubmissionStatus(a,enrollment,work);
  const repository=await models.TeamRepository.findById(a.team._id).lean();
  return {checks,projectVersion:project?.version,teamRepository:publicTeamRepository(repository)};
}
export async function recordAcademyInputSignal(actor, body) {
  demand(
    body &&
      Object.keys(body).every((key) => ["workId", "counts"].includes(key)),
    "Invalid input signal fields.",
    400,
  );
  demand(
    typeof body.workId === "string" && body.workId.length <= 200,
    "Choose a valid task.",
    400,
  );
  let counts;
  try {
    counts = sanitizeInputCounts(body.counts);
  } catch (error) {
    demand(false, error.message, 400);
  }
  await connect();
  const a = await access(actor);
  demand(
    a.u.role === "GAMER",
    "Only learners report their own editor input.",
    403,
  );
  const work = await models.AcademyWork.findOne({
    _id: body.workId,
    enrollmentId: a.id,
  }).lean();
  demand(
    work && owns(a, work) && ["FOUNDATION", "REPAIR"].includes(work.kind),
    "This task is outside your input reporting scope.",
    403,
  );
  if (work.state !== "WORKING" || work.archivedAt) return { recorded: false };
  const now = new Date(),
    minute = Math.floor(now.getTime() / 60000);
  const id = `academy-input:${createHash("sha256").update(`${a.id}:${a.u._id}:${work._id}:${minute}`).digest("hex")}`;
  // At most one sampled record per actor, task and minute. No gameplay fence,
  // reward, attendance, work revision or source update is performed here.
  let result;
  try {
    result = await models.AcademyEvent.updateOne(
      { _id: id },
      {
        $setOnInsert: {
          enrollmentId: a.id,
          teamId: a.team._id,
          workId: work._id,
          actorId: a.u._id,
          kind: "INPUT_REVIEW_SIGNAL",
          createdAt: now,
          details: { counts, clientReported: true, sampled: true },
        },
      },
      { upsert: true },
    );
  } catch (error) {
    if (error.code !== 11000) throw error;
  }
  return { recorded: Boolean(result?.upsertedCount), sampled: true };
}

export async function academyInputSignals(actor, teamId, workId) {
  await connect();
  const a = await access(actor, teamId);
  demand(a.u.role !== "GAMER", "CC or MC review access is required.", 403);
  demand(
    typeof workId === "string" && workId.length <= 200,
    "Choose a valid task.",
    400,
  );
  demand(
    await models.AcademyWork.exists({ _id: workId, enrollmentId: a.id }),
    "Task not found.",
    404,
  );
  const rows = await models.AcademyEvent.find({
    enrollmentId: a.id,
    workId,
    kind: "INPUT_REVIEW_SIGNAL",
  })
    .sort({ createdAt: -1 })
    .limit(30)
    .select("createdAt actorId details.counts")
    .lean();
  return {
    signals: rows.map((row) => ({
      id: row._id,
      at: row.createdAt,
      actor:
        a.members.find((member) => member._id === row.actorId)?.name ||
        "Team member",
      counts: row.details?.counts || {},
    })),
    sampled: true,
  };
}

export async function academyHistory(actor, teamId, workId, offset = 0) {
  await connect();
  const a = await access(actor, teamId),
    work = await models.AcademyWork.findOne({
      _id: workId,
      enrollmentId: a.id,
    }).lean();
  demand(work, "Work not found.", 404);
  demand(
    a.u.role !== "GAMER" || owns(a, work),
    "Only the learner and staff can inspect individual submission history.",
    403,
  );
  demand(
    Number.isSafeInteger(offset) && offset >= 0 && offset <= 100000,
    "Invalid history page.",
    400,
  );
  const events = await models.AcademyEvent.find({
    enrollmentId: a.id,
    workId,
    kind: { $in: ["SUBMITTED", "REVIEWED", "GUIDED_STARTER_ENABLED"] },
  })
    .select("-details.evidence.files -details.savedCheckpoint.files")
    .sort({ createdAt: -1, _id: -1 })
    .skip(offset)
    .limit(21)
    .lean();
  return {
    events: events.slice(0, 20).map((e) => {
      const { files, ...proof } = e.details?.evidence || {};
      return {
        ...e,
        details: {
          ...e.details,
          ...(work.level === 1 && work.kind === "REPAIR" && a.u.role === "GAMER"
            ? {
                answers: undefined,
                source:
                  e.details?.source ??
                  (e.details?.answers
                    ? investigationSource({
                        ...work,
                        repairSource: undefined,
                        answers: e.details.answers,
                      })
                    : undefined),
              }
            : {}),
          evidence: {
            ...proof,
            sourceAvailable: Boolean(files) || Boolean(proof.sourceAvailable),
          },
        },
      };
    }),
    hasMore: events.length > 20,
    nextOffset: offset + 20,
  };
}
export async function academySubmission(actor, teamId, workId, eventId) {
  await connect();
  const a = await access(actor, teamId),
    work = await models.AcademyWork.findOne({
      _id: workId,
      enrollmentId: a.id,
    }).lean();
  demand(
    work && (a.u.role !== "GAMER" || owns(a, work)),
    "This submission is outside your access.",
    403,
  );
  if (eventId) {
    const event = await models.AcademyEvent.findOne({
      _id: eventId,
      enrollmentId: a.id,
      workId,
      kind: { $in: ["SUBMITTED", "GUIDED_STARTER_ENABLED"] },
    }).lean();
    demand(event, "Submission revision not found.", 404);
    return {
      evidence: event.details.evidence,
      answers: work.level === 1 ? undefined : event.details.answers,
      source:
        work.kind === "REPAIR"
          ? (event.details.source ??
            investigationSource({
              ...work,
              repairSource: undefined,
              answers: event.details.answers,
            }))
          : undefined,
    };
  }
  return {
    evidence:
      work.kind === "FOUNDATION"
        ? { ...work.evidence, files: work.evidence?.files || work.projectFiles }
        : work.evidence,
    ...(a.u.role === "GAMER" && isPrivateFoundation(work.assignmentVersion)
      ? { deviceDraft: { playerId: a.u._id, version: work.assignmentVersion } }
      : {}),
    answers: work.level === 1 ? undefined : work.answers,
    source: work.kind === "REPAIR" ? investigationSource(work) : undefined,
  };
}
export async function academyAction(actor, body) {
  await connect();
  demand(
    body && typeof body.action === "string",
    "Choose an academy action.",
    400,
  );
  demand(
    Object.keys(body).every((k) =>
      [
        "action",
        "teamId",
        "level",
        "workId",
        "version",
        "answers",
        "source",
        "evidence",
        "decision",
        "stars",
        "checks",
        "reason",
        "files",
        "userId",
        "certificateId",
        "attempt",
        "workIds",
        "workVersions",
        "repository",
      ].includes(k),
    ),
    "Unknown learning action fields.",
    400,
  );
  let verifiedRepository;
  if(body.action==='SET_TEAM_REPOSITORY'){
    const a=await access(actor,body.teamId);
    demand(['CENTRE_COMMAND','MISSION_COMMANDER'].includes(a.u.role),'Only CC or the assigned MC can assign a team repository.',403);
    verifiedRepository=await verifyGithubAssignment(a.u,body.repository);
  }
  return transaction(async (session) => {
    const a = await access(actor, body.teamId, session, true),
      now = new Date();
    if(body.action==='USE_TEAM_REPOSITORY'){
      demand(a.u.role==='GAMER','Only active teammates can add the assigned repository to their project.',403);
      const repository=await models.TeamRepository.findById(a.team._id).session(session).lean();
      demand(repository,'Ask CC/MC to assign your team repository first.',409);
      demand(repository.verification?.provider==='github','Ask CC/MC to verify the team repository with GitHub first.',409);
      demand(body.version===repository.version,'The repository assignment changed. Refresh the notification before adding it.',409);
      const enrollment=await models.AcademyEnrollment.findById(a.id).session(session).lean();
      const project=enrollment&&await models.AcademyProject.findById(alumniProjectId(enrollment)).session(session).lean();
      demand(project&&usesAlumni(enrollment),'Open Level 3 Objectives and prepare your team project first, then add this repository.',409);
      if(repository.projectLinkedVersion!==repository.version){
        const linked={url:repository.url,version:repository.version,linkedBy:a.u._id,linkedAt:now};
        await models.AcademyProject.updateOne({_id:project._id},{$set:{repository:linked},$inc:{version:1}},{session});
        await models.TeamRepository.updateOne({_id:repository._id},{$set:{projectLinkedVersion:repository.version,projectLinkedBy:a.u._id,projectLinkedAt:now}},{session});
        await event(a,'TEAM_REPOSITORY_LINKED',{url:repository.url,version:repository.version},session);
      }
      return {linked:true,teamRepository:publicTeamRepository({...repository,projectLinkedVersion:repository.version})};
    }
    if(body.action==='SET_TEAM_REPOSITORY'){
      demand(['CENTRE_COMMAND','MISSION_COMMANDER'].includes(a.u.role),'Only CC or the assigned MC can assign a team repository.',403);
      demand(await models.GitHubConnection.exists({_id:verifiedRepository.connectionId,version:verifiedRepository.connectionVersion}).session(session),'GitHub connection changed. Verify the repository again.',409);
      const assignment=validateRepositoryAssignment({url:verifiedRepository.url,ownerEmail:verifiedRepository.ownerEmail});
      demand(body.reason===undefined||typeof body.reason==='string','Repository change reason must be text.',400);
      const previous=await models.TeamRepository.findById(a.team._id).session(session).lean();
      demand(Number.isInteger(body.version)&&body.version===(previous?.version||0),'The repository assignment changed. Refresh it before saving.',409);
      if(previous&&previous.url!==assignment.url)demand(typeof body.reason==='string'&&body.reason.trim().length>=10&&body.reason.trim().length<=1000,'Explain why the team repository is being replaced (10–1000 characters). Existing submissions keep their original links.',400);
      const assigned=await models.TeamRepository.findOne({url:assignment.url,_id:{$ne:a.team._id}}).session(session).lean();
      demand(!assigned,'This repository is already assigned to another team. Use a separate repository for this team.',409);
      const next={...assignment,verification:verifiedRepository.verification,teamId:a.team._id,cohortId:a.cohortId,version:(previous?.version||0)+1,createdBy:previous?.createdBy||a.u._id,createdAt:previous?.createdAt||now,updatedBy:a.u._id,updatedAt:now};
      try{await models.TeamRepository.updateOne({_id:a.team._id},{$set:next},{upsert:true,session});}catch(error){if(error.code===11000)demand(false,'This repository is already assigned to another team.',409);throw error;}
      await event(a,'TEAM_REPOSITORY_ASSIGNED',{url:next.url,previousUrl:previous?.url,version:next.version,reason:body.reason?.trim()},session);
      return {assigned:true,teamRepository:publicTeamRepository(next,true)};
    }
    // Draft saving remains available when a shift ends, including autosaves
    // already queued in the editor. Progression and grading require clock-in.
    if (!["SAVE_REPAIR", "SAVE_PROJECT", "CANCEL_RETRY"].includes(body.action))
      await requirePhaseTwoAttendance(a.u, session, now);
    let enrollment = await models.AcademyEnrollment.findById(a.id)
      .session(session)
      .lean();
    if (
      body.action === "ENROLL" ||
      (!enrollment && body.action === "ENTER_LEVEL")
    ) {
      if (enrollment) return { enrolled: true };
      if (body.action === "ENTER_LEVEL")
        demand(body.level === 1, "Begin at Phase 2 level 1.", 409);
      demand(
        a.members.length >= 1 && a.members.length <= 5,
        "Teams need 1–5 active learners.",
        409,
      );
      for (const member of a.members) {
        const u = await models.User.findById(member._id)
          .session(session)
          .lean();
        await requireExpedition(u, session, { allowPendingArrival: true });
      }
      await models.AcademyEnrollment.create(
        [
          {
            _id: a.id,
            cohortId: a.cohortId,
            teamId: a.team._id,
            curriculumVersion: learningVersion,
            staffReviewPolicy: STAFF_REVIEW_POLICY,
            staffReviewExemptLevels: [],
            definition: {
              levels: alumniLevels(foundationLevels(academyLevels, learningVersion)),
              stack: academyStack,
              projectVersion: alumniVersion,
            },
            roster: a.members.map((p) => p._id),
            createdAt: now,
            createdBy: a.u._id,
          },
        ],
        { session },
      );
      await models.AcademyProject.create(
        [
          {
            _id: a.id,
            enrollmentId: a.id,
            cohortId: a.cohortId,
            teamId: a.team._id,
            files: academyStarter(),
            version: 0,
            updatedAt: now,
          },
        ],
        { session },
      );
      await event(
        a,
        "ENROLLED",
        { curriculumVersion: learningVersion },
        session,
      );
      if (body.action === "ENROLL") return { enrolled: true };
      enrollment = await models.AcademyEnrollment.findById(a.id)
        .session(session)
        .lean();
    }
    demand(enrollment, "Enter Phase 2 level 1 from the game map first.", 409);
    // A team fence serializes progression, project snapshots, submissions and certification.
    await models.AcademyEnrollment.updateOne(
      { _id: a.id },
      { $inc: { version: 1 } },
      { session },
    );
    const works = await models.AcademyWork.find({
      enrollmentId: a.id,
      archivedAt: { $exists: false },
    })
      .select("-evidence.files")
      .session(session)
      .lean();
    if (usesAlumni(enrollment)) {
      enrollment.definition = { ...enrollment.definition, levels: alumniLevels(enrollment.definition.levels) };
      await models.AcademyEnrollment.updateOne({_id:a.id},{$set:{definition:enrollment.definition}},{session});
    }
    if (["OPEN_LEVEL", "ENTER_LEVEL"].includes(body.action) && body.level === 3 && canAdoptAlumni(enrollment, works)) {
      enrollment.definition = { ...enrollment.definition, levels: alumniLevels(enrollment.definition.levels), projectVersion: alumniVersion };
      await models.AcademyEnrollment.updateOne({ _id: a.id }, { $set: { definition: enrollment.definition } }, { session });
      await event(a, "ALUMNI_CURRICULUM_ADOPTED", { version: alumniVersion }, session);
    }
    const level = enrollment.definition.levels.find(
      (l) => l.number === body.level,
    );
    await activateStaffReviewPolicy(enrollment,works,a.members,session);
    if(body.action === "SETTLE_REWARD_INCREASE") {
      demand(["CENTRE_COMMAND","MISSION_COMMANDER"].includes(a.u.role) && permitted(a.u,"game:write"),"Only CC or the assigned MC can settle a reward increase.",403);
      demand(a.members.some(member => member._id === body.userId),"Settle rewards for an active member of this team.",403);
      const rows=works.filter(work=>work.level===body.level&&work.userId===body.userId&&!work.retryAttempt&&!work.archivedAt);
      demand(rows.length&&rows.every(work=>work.state==='ACCEPTED'&&work.levelReview?.decision==='ACCEPT'),"CC/MC approval is required before settling the increase.",409);
      demand(rows.every(work=>body.workVersions?.[work._id]===(work.version||0)),"The player's level changed. Refresh before settling rewards.",409);
      const account=await models.AcademyReward.findOne({enrollmentId:a.id,userId:body.userId,level:body.level}).session(session).lean();
      demand(account,"No earlier reward payment was found.",409);
      const reward=await upgradeLegacyAcademyReward(a,account,works,session,now);
      await event(a,"LEVEL_REWARD_INCREASE_SETTLED",{userId:body.userId,level:body.level,reward},session);
      return {settled:true,reward};
    }
    if(body.action==="REVIEW_LEVEL") {
      demand(level,"Choose a valid curriculum level.",400);
      const result=await reviewAcademyLevel(a,body,enrollment,works,session,now);
      await event(a,"LEVEL_REVIEWED",{userId:body.userId,level:body.level,attempt:body.attempt||0,decision:body.decision,stars:body.stars,reason:body.reason,workIds:body.workIds||body.checks},session);
      return result;
    }
    if (["OPEN_LEVEL", "ENTER_LEVEL"].includes(body.action)) {
      demand(level, "Choose a valid curriculum level.", 400);
      demand(level.released !== false, "This alumni module is planned. Its requirements and tests must be published before it opens.", 409);
      demand(
        level.number === 1 || complete(works, level.number - 1),
        "Complete the previous level first and wait for CC/MC approval.",
        409,
      );
      demand(
        a.members.length >= 1 && a.members.length <= 5,
        "A team needs 1–5 active learners.",
        409,
      );
      const order = [
        ...enrollment.roster.filter((id) =>
          a.members.some((p) => p._id === id),
        ),
        ...a.members
          .map((p) => p._id)
          .filter((id) => !enrollment.roster.includes(id)),
      ];
      const create = [];
      if (usesAlumni(enrollment) && level.number >= 3) {
        if (!works.some(w => w.level === level.number && w.core)) {
          create.push(...alumniAssignments(a.id, order, level.number).map(work => ({ ...work,
            cohortId: a.cohortId, teamId: a.team._id, seed: randomUUID(), state: "WORKING", createdAt: now, updatedAt: now })));
        }
        await models.AcademyProject.updateOne({ _id: alumniProjectId(enrollment) }, { $setOnInsert: {
          enrollmentId: a.id, cohortId: a.cohortId, teamId: a.team._id, files: alumniStarter(), version: 0, updatedAt: now,
        } }, { upsert: true, session });
        const shared = await models.AcademyProject.findById(alumniProjectId(enrollment)).session(session).lean();
        const activeLevel=Math.max(level.number,Number(JSON.parse(shared.files["course/level.json"] || '{"level":3}').level));
        const expanded=upgradeAlumniProject(shared.files,activeLevel);
        if(JSON.stringify(shared.files)!==JSON.stringify(expanded))await models.AcademyProject.updateOne({_id:shared._id},{$set:{files:expanded,updatedAt:now},$inc:{version:1}},{session});
      } else if (level.kind === "FOUNDATION") {
        const started = works.some((w) => w.level === level.number && w.core);
        const missing = started
          ? order.filter(
              (id) =>
                !works.some(
                  (w) =>
                    w.level === level.number &&
                    w.originalUserId === id &&
                    !w.retryAttempt,
                ),
            )
          : order;
        for (const userId of missing)
          for (let taskIndex = 0; taskIndex < 5; taskIndex++) {
            const individual = isPrivateFoundation(
              enrollment.curriculumVersion,
            );
            const slot = individual
              ? individualSeat(enrollment.roster, userId, [...works, ...create])
              : enrollment.roster.includes(userId)
                ? enrollment.roster.indexOf(userId)
                : order.indexOf(userId);
            if (slot === undefined) continue;
            const position = {
              enrollmentId: a.id,
              level: level.number,
              taskIndex,
              slot: slot % 5,
            };
            create.push({
              _id: `${a.id}:${level.number}:individual:${userId}:${taskIndex}`,
              enrollmentId: a.id,
              cohortId: a.cohortId,
              teamId: a.team._id,
              userId,
              originalUserId: userId,
              ...position,
              missionRole: individual
                ? assignmentRole({
                    ...position,
                    assignmentVersion: enrollment.curriculumVersion,
                  })
                : foundationRole(level.number, taskIndex, slot % 3),
              ...(individual
                ? {
                    assignmentVersion: enrollment.curriculumVersion,
                    assignmentId: individualTask({
                      ...position,
                      assignmentVersion: enrollment.curriculumVersion,
                    }).id,
                  }
                : {}),
              core: !started,
              expectedCoreTasks: order.length * 5,
              kind: "FOUNDATION",
              ...(isLearningFoundation(enrollment.curriculumVersion)
                ? { starterMode: guidedStarterMode }
                : {}),
              seed: randomUUID(),
              state: "WORKING",
              createdAt: now,
              updatedAt: now,
            });
          }
      } else if (!works.some((w) => w.level === level.number && w.core))
        for (let slot = 0; slot < 5; slot++) {
          const userId =
              order[
                (slot + (level.kind === "REPAIR" ? level.number - 1 : 0)) %
                  order.length
              ],
            seed = randomUUID();
          create.push({
            _id: `${a.id}:${level.number}:${slot}`,
            enrollmentId: a.id,
            cohortId: a.cohortId,
            teamId: a.team._id,
            userId,
            originalUserId: userId,
            level: level.number,
            slot,
            core: true,
            kind: level.kind,
            seed,
            gaps:
              level.kind === "REPAIR"
                ? chooseGaps(level.number, slot, seed)
                : [],
            answers: {},
            state: "WORKING",
            createdAt: now,
            updatedAt: now,
          });
        }
      // New members can catch up without reopening completed team checkpoints.
      else if (
        a.u.role === "GAMER" &&
        !works.some((w) => w.level === level.number && w.userId === a.u._id)
      ) {
        const slot = order.indexOf(a.u._id) % 5,
          seed = randomUUID();
        create.push({
          _id: `${a.id}:${level.number}:catchup:${a.u._id}`,
          enrollmentId: a.id,
          cohortId: a.cohortId,
          teamId: a.team._id,
          userId: a.u._id,
          originalUserId: a.u._id,
          level: level.number,
          slot,
          core: false,
          kind: level.kind,
          seed,
          gaps:
            level.kind === "REPAIR" ? chooseGaps(level.number, slot, seed) : [],
          answers: {},
          state: "WORKING",
          createdAt: now,
          updatedAt: now,
        });
      }
      if (level.kind === "FOUNDATION" && enrollment.curriculumVersion === learningVersion && !complete(works, level.number)) {
        for (const position of missingFoundationTasks(a.id, level.number, order, [...works, ...create])) {
          const assignment = { ...position, enrollmentId: a.id, level: level.number, assignmentVersion: learningVersion };
          create.push({ ...assignment,
            _id: `${a.id}:${level.number}:curriculum-seat:${position.slot}:${position.taskIndex}`,
            cohortId: a.cohortId, teamId: a.team._id,
            assignmentId: individualTask(assignment).id,
            missionRole: assignmentRole(assignment),
            core: true, expectedCoreTasks: 25, kind: "FOUNDATION",
            starterMode: guidedStarterMode, seed: randomUUID(), state: "WORKING",
            createdAt: now, updatedAt: now,
          });
        }
        for (const work of create) if (work.core) work.expectedCoreTasks = 25;
        await models.AcademyWork.updateMany({ enrollmentId: a.id, level: level.number,
          core: true, archivedAt: { $exists: false }, retryAttempt: { $in: [null, 0] } },
          { $set: { expectedCoreTasks: 25 } }, { session });
      }
      for(const work of create) work.staffApprovalRequired=!(enrollment.staffReviewExemptLevels||[]).includes(work.level);
      await Promise.all(create.filter(work=>work.kind==='FOUNDATION'&&isLearningFoundation(work.assignmentVersion)).map(async work=>{work.projectFiles=await formattedFoundationStarter(work);}));
      if (create.length)
        await models.AcademyWork.create(create, { session, ordered: true });
      return { opened: true };
    }
    if (body.action === "RETRY_LEVEL") {
      demand(
        a.u.role === "GAMER",
        "Only a player can retry their own level.",
        403,
      );
      demand(
        level && body.version === enrollment.version,
        "This level changed. Refresh before retrying.",
        409,
      );
      const originals = works.filter(
        (w) =>
          w.level === level.number && w.userId === a.u._id && !w.retryAttempt,
      );
      demand(
        academyPersonalResult(works, level.number, a.u._id).approved,
        "Complete your assigned tasks and wait for CC/MC approval before retrying this level.",
        409,
      );
      demand(
        !works.some(
          (w) =>
            w.level === level.number &&
            w.userId === a.u._id &&
            w.retryAttempt &&
            (w.state !== "ACCEPTED" || (w.staffApprovalRequired && w.levelReview?.decision !== "ACCEPT")),
        ),
        "Continue your existing retry before starting another.",
        409,
      );
      const account = await academyRewardAccount(
        a,
        a.u._id,
        level.number,
        works,
        session,
      );
      const attempt = account.latestAttempt + 1;
      const player = await models.User.findById(a.u._id).session(session),
        balance = playerBalance(player);
      demand(
        balance.energy >= 1,
        "Retry needs 1 energy. Your completed work is safe.",
        409,
      );
      const charge = spendPlayerEnergy(player);
      player.hp = charge.hp;
      player.energy = charge.energy;
      await player.save({ session });
      await models.Energy.create(
        [
          {
            _id: randomUUID(),
            userId: player._id,
            resource: "ENERGY",
            change: -1,
            result: player.hp,
            energyResult: player.energy,
            lifeChange: charge.lifeChange,
            reason: `Retry Phase 2 Level ${level.number}`,
            eventKey: `academy-retry:${account._id}:${attempt}`,
            day: ist(now).day,
            createdAt: now,
          },
        ],
        { session },
      );
      if (player.hp === 0 && !(await models.Rescue.exists({ userId: player._id, status: { $ne: "CLOSED" } }).session(session)))
        await models.Rescue.create([{ _id: randomUUID(), userId: player._id, teamId: player.teamId,
          missionEventKey: `academy-retry:${account._id}:${attempt}` }], { session });
      const copies = originals.map((w) => {
        const seed = randomUUID();
        return {
          ...w,
          _id: `${w._id}:retry:${attempt}:${a.u._id}`,
          retryOf: w._id,
          retryAttempt: attempt,
          staffApprovalRequired: true,
          levelReview: undefined,
          core: false,
          seed,
          gaps: w.kind === "REPAIR" ? chooseGaps(w.level, w.slot, seed) : [],
          answers: {},
          repairSource: undefined,
          projectFiles: undefined,
          guidedBackupId: undefined,
          evidence: undefined,
          review: undefined,
          result: undefined,
          state: "WORKING",
          version: 0,
          submissionVersion: 0,
          createdAt: now,
          updatedAt: now,
        };
      });
      await models.AcademyWork.create(copies, { session, ordered: true });
      account.latestAttempt = attempt;
      await models.AcademyReward.replaceOne({ _id: account._id }, account, {
        session,
      });
      await event(
        a,
        "LEVEL_RETRY",
        { level: level.number, userId: a.u._id, attempt, cost: 1 },
        session,
      );
      return { retried: true, attempt, workId: copies[0]._id, balance:{hp:player.hp,energy:player.energy},energySpent:1,lifeChange:charge.lifeChange,eventId:`academy-retry:${account._id}:${attempt}` };
    }
    if (body.action === "CANCEL_RETRY") {
      demand(a.u.role === "GAMER", "Only a player can quit their own retry.",403);
      demand(!body.userId || body.userId === a.u._id,"Quit only your own retry.",403);
      demand(level && Number.isInteger(body.attempt) && body.attempt > 0,"Choose an active retry to quit.",400);
      const rows=works.filter(w=>w.userId===a.u._id&&w.level===body.level&&w.retryAttempt===body.attempt);
      demand(rows.length,"This retry was already quit or is no longer active. Refresh saved status.",409);
      const account=await academyRewardAccount(a,a.u._id,body.level,works,session);
      const resume=academyRetryCancellationPlan(works,{userId:a.u._id,level:body.level,attempt:body.attempt,paidAttempts:account.paidAttempts});
      await models.AcademyWork.updateMany({_id:{$in:rows.map(w=>w._id)}},{$set:{archivedAt:now,retryCancelledAt:now,archiveId:`abandoned-retry:${a.id}:${a.u._id}:${body.level}:${body.attempt}`,archivedCurriculumVersion:enrollment.curriculumVersion},$inc:{version:1}},{session});
      account.cancelledAttempts=[...new Set([...(account.cancelledAttempts||[]),body.attempt])];
      await models.AcademyReward.replaceOne({_id:account._id},account,{session});
      await event(a,"LEVEL_RETRY_CANCELLED",{level:body.level,userId:a.u._id,attempt:body.attempt,workIds:rows.map(w=>w._id),energyRefund:0},session);
      return {cancelled:true,attempt:body.attempt,workId:resume.workId,resumeTaskNumber:resume.resumeTaskNumber,discardedWorks:rows.map(w=>({_id:w._id,assignmentVersion:w.assignmentVersion,userId:w.userId}))};
    }
    if (body.action === "SAVE_PROJECT") {
      demand(
        a.u.role === "GAMER",
        "Only active teammates can edit their project.",
        403,
      );
      demand(complete(works, 2), "Complete both foundation levels first.", 409);
      demand(
        (usesAlumni(enrollment) ? validateAlumniFiles : validateTeamFiles)(body.files),
        "Use a bounded source tree without secrets, private env files or unsafe paths.",
        400,
      );
      const project = await models.AcademyProject.findById(alumniProjectId(enrollment))
        .session(session)
        .lean();
      demand(project, "Prepare the assigned level from Objectives before saving its project.", 409);
      demand(
        project.version === body.version,
        "The team project changed. Reload its latest version before merging your draft.",
        409,
      );
      const paths = [
        ...new Set([...Object.keys(project.files), ...Object.keys(body.files)]),
      ].filter((path) => project.files[path] !== body.files[path]);
      demand(paths.length, "There are no changed files to save.", 400);
      if (usesAlumni(enrollment)) {
        const access = alumniProjectFileAccess(works, a.members, a.u,
          enrollment.definition.levels.filter(l => l.released !== false && (l.number === 1 || complete(works, l.number - 1))).map(l => l.number), body.level);
        assertAlumniProjectSave(access, project.files, body.files);
        // Even the package owner cannot bypass published assessment commands.
        if (paths.includes("package.json")) {
          let scripts;
          try { scripts = JSON.parse(body.files["package.json"]).scripts; } catch {}
          const required = JSON.parse(alumniStarter()["package.json"]).scripts;
          demand(["test", "test:mongo", "test:all"].every(name => scripts?.[name] === required[name]),
            "Keep the published test, test:mongo and test:all commands intact.", 403);
        }
      }
      await models.AcademyProject.updateOne(
        { _id: alumniProjectId(enrollment) },
        {
          $set: { files: body.files, updatedBy: a.u._id, updatedAt: now },
          $inc: { version: 1 },
        },
        { session },
      );
      await event(
        a,
        "PROJECT_SAVED",
        { version: project.version + 1, projectId: project._id, paths, files: body.files },
        session,
      );
      return { version: project.version + 1 };
    }
    if (body.action === "ISSUE_CERTIFICATE") {
      demand(
        a.u.role === "CENTRE_COMMAND" && permitted(a.u, "game:write"),
        "CC publishes certificates after staff assessment.",
        403,
      );
      demand(
        a.members.some((p) => p._id === body.userId),
        "Choose an active learner in this team.",
        403,
      );
      demand(
        enrollment.definition.levels.every((l) => complete(works, l.number)),
        "Complete the integrated team project and all ten checkpoints first.",
        409,
      );
      const own = works.filter(
        (w) => w.userId === body.userId && w.state === "ACCEPTED",
      );
      demand(
        enrollment.definition.levels.every(
          (l) => academyPersonalResult(works, l.number, body.userId).approved,
        ),
        "This learner needs individually accepted evidence for all ten levels, including catch-up work.",
        409,
      );
      const final = own.find(
        (w) =>
          w.level === 10 &&
          w.review?.decision === "ACCEPT" &&
          w.review?.checks?.every(Boolean),
      );
      demand(
        final,
        "The individual capstone walkthrough and evidence must be assessed first.",
        409,
      );
      const existing = await models.AcademyCertificate.findOne({
        enrollmentId: a.id,
        userId: body.userId,
        status: "ISSUED",
      })
        .session(session)
        .lean();
      if (existing) return { certificateId: existing._id };
      const recipient = a.members.find((p) => p._id === body.userId),
        certificateId = `VOW-FS-${randomUUID()}`;
      await models.AcademyCertificate.create(
        [
          {
            _id: certificateId,
            enrollmentId: a.id,
            cohortId: a.cohortId,
            teamId: a.team._id,
            userId: body.userId,
            curriculumVersion: enrollment.curriculumVersion,
            recipient: recipient.name,
            issuer: collegeContext()?.college.name || "Voyage of Wilderness",
            projectUrl: final.evidence.deploymentUrl,
            repositoryUrl: final.evidence.repositoryUrl,
            issuedBy: a.u._id,
            issuedAt: now,
          },
        ],
        { session },
      );
      await event(
        a,
        "CERTIFICATE_ISSUED",
        { certificateId, userId: body.userId },
        session,
      );
      return { certificateId };
    }
    if (body.action === "REVOKE_CERTIFICATE") {
      demand(
        a.u.role === "CENTRE_COMMAND" && permitted(a.u, "game:write"),
        "CC certificate permission is required.",
        403,
      );
      const reason = text(body.reason, "Revocation reason");
      const result = await models.AcademyCertificate.updateOne(
        { _id: body.certificateId, enrollmentId: a.id, status: "ISSUED" },
        { $set: { status: "REVOKED", reason } },
        { session },
      );
      demand(result.matchedCount, "Issued certificate not found.", 404);
      await event(
        a,
        "CERTIFICATE_REVOKED",
        { certificateId: body.certificateId, reason },
        session,
      );
      return { revoked: true };
    }
    demand(
      typeof body.workId === "string" && body.workId.length <= 200,
      "Choose a valid learning task.",
      400,
    );
    const work = await models.AcademyWork.findOne({
      _id: body.workId,
      enrollmentId: a.id,
    })
      .session(session)
      .lean();
    demand(work, "Task not found in this team's learning journey.", 404);
    demand(
      !work.archivedAt,
      "This previous-curriculum task is archived. Its saved work is retained in Previous curriculum work. Continue your new task in Code Lab.",
      409,
    );
    demand(
      work.version === body.version,
      "This work changed. Refresh before saving; your draft has not been applied.",
      409,
    );
    const rewardAccount = await academyRewardAccount(
      a,
      a.u.role === "GAMER" ? a.u._id : work.userId,
      work.level,
      works,
      session,
    );
    const definition = enrollment.definition.levels.find(
      (l) => l.number === work.level,
    );
    if (body.action === "RATE_RESULT") {
      demand(
        a.u.role !== "GAMER" && a.u._id !== work.userId,
        "Independent MC or CC review is required.",
        403,
      );
      demand(!work.staffApprovalRequired,"Use the overall level review to award this player's stars.",409);
      demand(
        work.state === "ACCEPTED",
        "Only accepted work can be regraded.",
        409,
      );
      demand(
        Number.isInteger(body.stars) && body.stars >= 1 && body.stars <= 3,
        "Choose 1, 2 or 3 stars.",
        400,
      );
      const previousReview = work.review;
      work.review = {
        ...work.review,
        decision: "ACCEPT",
        stars: body.stars,
        reason: text(body.reason, "Reason for star validation"),
        by: a.u._id,
        at: now,
      };
      await event(
        a,
        "REVIEWED",
        {
          review: work.review,
          previousReview,
          submissionVersion: work.submissionVersion,
        },
        session,
        work._id,
      );
    } else if (body.action === "REVIEW") {
      demand(
        a.u.role !== "GAMER" && a.u._id !== work.userId,
        "Independent MC or CC review is required.",
        403,
      );
      demand(work.state === "REVIEW", "Review a submitted task.", 409);
      demand(
        ["ACCEPT", "RETURN"].includes(body.decision),
        "Choose accept or return.",
        400,
      );
      const reason = academyReviewFeedback(body.reason);
      if (body.decision === "ACCEPT")
        demand(
          Array.isArray(body.checks) &&
            body.checks.length === (alumniBrief(work)?.requirements || definition.criteria).length &&
            body.checks.every((v) => v === true),
          "Verify every level criterion against the learner's actual evidence.",
          400,
        );
      if (body.decision === "ACCEPT")
        demand(
          body.stars === undefined ||
            (Number.isInteger(body.stars) &&
              body.stars >= 1 &&
              body.stars <= 3),
          "Choose 1, 2 or 3 stars.",
          400,
        );
      work.state = body.decision === "ACCEPT" ? "ACCEPTED" : "WORKING";
      work.review = {
        decision: body.decision,
        stars: body.decision === "ACCEPT" ? (body.stars ?? 3) : 0,
        checks: body.checks,
        reason,
        by: a.u._id,
        at: now,
      };
      await event(
        a,
        "REVIEWED",
        {
          review: work.review,
          submissionVersion: work.submissionVersion,
          evidence: work.evidence,
        },
        session,
        work._id,
      );
    } else {
      demand(
        owns(a, work),
        "Work on your own task or help finish a departed teammate's task.",
        403,
      );
      demand(
        foundationPrerequisite(work, works),
        "Complete your previous assigned task before starting this investigation.",
        409,
      );
      demand(
        work.state === "WORKING",
        "Submitted and accepted work is sealed.",
        409,
      );
      if (work.userId !== a.u._id) {
        work.userId = a.u._id;
        await event(
          a,
          "HANDOFF",
          { from: work.originalUserId, to: a.u._id },
          session,
          work._id,
        );
      }
      if (
        body.action === "ENABLE_GUIDED_STARTER" &&
        work.kind === "FOUNDATION"
      ) {
        demand(
          isLearningFoundation(work.assignmentVersion),
          "Guided starters are available for the current foundation tasks.",
          409,
        );
        demand(
          work.starterMode !== guidedStarterMode,
          "This task already uses the lighter starter.",
          409,
        );
        try {
          validateFoundationFiles(body.files, work);
        } catch (error) {
          demand(false, error.message, 400);
        }
        work.guidedBackupId = await event(
          a,
          "GUIDED_STARTER_ENABLED",
          {
            evidence: {
              files: body.files,
              explanation:
                typeof body.evidence?.explanation === "string"
                  ? body.evidence.explanation.slice(0, 2000)
                  : "",
            },
            savedCheckpoint: {
              files: work.projectFiles,
              explanation: work.evidence?.explanation,
              result: work.result,
            },
            previousStarterMode: work.starterMode,
          },
          session,
          work._id,
        );
        work.starterMode = guidedStarterMode;
        const starter = foundationFiles({ ...work, projectFiles: undefined });
        const assigned = individualTask(work).file;
        work.projectFiles = { ...body.files, [assigned]: starter[assigned] };
        work.evidence = {
          explanation:
            typeof body.evidence?.explanation === "string"
              ? body.evidence.explanation.slice(0, 2000)
              : "",
        };
        work.result = undefined;
      } else if (
        body.action === "RESTORE_DEFAULTS" &&
        work.kind === "FOUNDATION"
      ) {
        demand(
          !isPrivateFoundation(work.assignmentVersion),
          "Restore starter code locally in Code Lab. This action must not overwrite another device's draft.",
          409,
        );
        // Generate this assignment's original faulty starter, never the solution.
        // Ownership, prerequisite, sealed-state and revision guards run above.
        work.projectFiles = foundationFiles({
          ...work,
          projectFiles: undefined,
        });
        work.result = undefined;
        work.evidence = { explanation: "" };
        await event(
          a,
          "DEFAULTS_RESTORED",
          { level: work.level, taskIndex: work.taskIndex },
          session,
          work._id,
        );
      } else if (
        ["SAVE_REPAIR", "RUN_REPAIR", "SUBMIT"].includes(body.action) &&
        work.kind === "FOUNDATION"
      ) {
        try {
          validateFoundationFiles(body.files, work);
        } catch (error) {
          demand(false, error.message, 400);
        }
        const changed =
          JSON.stringify(foundationFiles(work)) !== JSON.stringify(body.files);
        work.projectFiles = body.files;
        work.result =
          body.action === "SAVE_REPAIR"
            ? changed
              ? undefined
              : work.result
            : checkFoundation(work, body.files);
        if (typeof body.evidence?.explanation === "string")
          work.evidence = {
            explanation: body.evidence.explanation.slice(0, 2000),
          };
        if (body.action === "SUBMIT") {
          demand(
            work.result.passed,
            `Fix the failed checks before submitting: ${work.result.checks
              .filter((check) => !check.passed)
              .map((check) => check.label)
              .join("; ")}`,
            409,
          );
          work.evidence = {
            explanation: text(
              body.evidence?.explanation,
              "Explain your investigation",
              30,
              2000,
            ),
            sourceAvailable: true,
            files: body.files,
          };
          work.state = "ACCEPTED";
          work.review = {
            decision: "ACCEPT",
            stars: work.staffApprovalRequired ? undefined : 3,
            by: work.result.verification === 'BEHAVIOR_AND_INTEGRITY' ? 'AUTOMATIC_BEHAVIOR_CHECKS' : "AUTOMATIC_STRUCTURAL_CHECKS",
            at: now,
            checks: work.result.checks.map((c) => c.passed),
          };
          if (work.assignmentVersion === learningVersion) {
            const projectId = foundationProjectId(a.id, work.level);
            const existing = await models.AcademyProject.findById(projectId)
              .session(session)
              .lean();
            const baseline =
              existing || initialFoundationProject(works, work.level);
            demand(
              baseline,
              "Open your team level before publishing a repair.",
              409,
            );
            const merged = publishFoundationRepair(baseline, work, body.files);
            if (merged.published) {
              await models.AcademyProject.replaceOne(
                { _id: projectId },
                {
                  _id: projectId,
                  enrollmentId: a.id,
                  cohortId: a.cohortId,
                  teamId: a.team._id,
                  files: merged.files,
                  contributions: merged.contributions,
                  version: merged.version,
                  updatedBy: a.u._id,
                  updatedAt: now,
                },
                { session, upsert: true },
              );
              await event(
                a,
                "FOUNDATION_PUBLISHED",
                {
                  level: work.level,
                  path: individualTask(work).file,
                  version: merged.version,
                },
                session,
                work._id,
              );
            }
          }
        }
      } else if (
        ["SAVE_REPAIR", "RUN_REPAIR", "SUBMIT"].includes(body.action) &&
        work.kind === "REPAIR"
      ) {
        try {
          if (work.level === 1 && body.source !== undefined)
            validateInvestigationSource(body.source);
          else assemblePuzzle(work, body.answers);
        } catch (e) {
          demand(false, e.message, 400);
        }
        const fullSource = work.level === 1 && body.source !== undefined;
        const result = fullSource
          ? checkInvestigation(work, body.source)
          : checkPuzzle(work, body.answers);
        if (fullSource) work.repairSource = body.source;
        else {
          work.answers = body.answers;
          if (work.level === 1)
            work.repairSource = investigationSource({
              ...work,
              repairSource: undefined,
            });
        }
        work.result = { ...result, preview: undefined };
        if (typeof body.evidence?.explanation === "string")
          work.evidence = {
            explanation: body.evidence.explanation.slice(0, 2000),
          };
        if (body.action === "SUBMIT") {
          demand(
            result.passed,
            `Fix the failed checks before submitting: ${result.checks
              .filter((check) => !check.passed)
              .map((check) => check.label)
              .join("; ")}`,
            409,
          );
          work.evidence = {
            explanation: text(
              body.evidence?.explanation,
              "Explain one repaired line",
              30,
              2000,
            ),
          };
          work.state = "ACCEPTED";
          work.review = {
            decision: "ACCEPT",
            stars: work.staffApprovalRequired ? undefined : 3,
            by: "AUTOMATIC_CODE_CHECKS",
            at: now,
            checks: result.checks.map((c) => c.passed),
          };
        }
      } else if (body.action === "SUBMIT" && work.kind === "BUILD") {
        const proof = body.evidence || {};
        const assignedRepository=await models.TeamRepository.findById(a.team._id).session(session).lean();
        const {project,checks}=await buildSubmissionStatus(a,enrollment,work,session);
        const blocker=checks.find(check=>!check.passed);
        demand(!blocker,blocker?.message,409);
        const gitProof=repositorySubmission(assignedRepository,proof);
        work.evidence = {
          summary: text(proof.summary, "What you learnt", buildHandInLimits.summary.min, buildHandInLimits.summary.max),
          testEvidence: text(
            proof.testEvidence,
            "Actual test results and boundary cases",
            buildHandInLimits.tests.min,
            buildHandInLimits.tests.max,
          ),
          ...gitProof,
          projectVersion: project.version,
          sourceAvailable: true,
          ...(work.level >= 9
            ? {
                deploymentUrl: url(
                  proof.deploymentUrl,
                  "Deployed application URL",
                ),
              }
            : {}),
        };
        // Preserve the exact source reviewed; later saves cannot rewrite submitted evidence.
        work.evidence.files = project.files;
        work.state = "REVIEW";
      } else demand(false, "Unknown learning action for this task.", 400);
      if (body.action === "SUBMIT") {
        work.submissionVersion++;
        await event(
          a,
          "SUBMITTED",
          {
            answers: work.level === 1 ? undefined : work.answers,
            source:
              work.level === 1 && work.kind === "REPAIR"
                ? investigationSource(work)
                : undefined,
            evidence: work.evidence,
            result: work.result,
            submissionVersion: work.submissionVersion,
          },
          session,
          work._id,
        );
      }
    }
    let reward = null;
    if (body.action === "RATE_RESULT") {
      const validated = academyPersonalResult(
        works.map((w) => (w._id === work._id ? work : w)),
        work.level,
        work.userId,
        work.retryAttempt || 0,
      );
      rewardAccount.bestStars = Math.max(
        rewardAccount.bestStars,
        validated.stars,
      );
      await models.AcademyReward.replaceOne(
        { _id: rewardAccount._id },
        rewardAccount,
        { session },
      );
    }
    if (
      (body.action === "SUBMIT" || body.action === "REVIEW") &&
      work.state === "ACCEPTED"
    ) {
      reward = await creditAcademyReward(
        a,
        rewardAccount,
        works.map((w) => (w._id === work._id ? work : w)),
        work.retryAttempt || 0,
        session,
        now,
      );
    }
    work.version++;
    work.updatedAt = now;
    await models.AcademyWork.replaceOne({ _id: work._id }, work, { session });
    return {
      work: safeWork(
        a,
        work,
        works.map((w) => (w._id === work._id ? work : w)),
      ),
      reward,
      ...(body.action === "RUN_REPAIR"
        ? {
            result:
              work.kind === "FOUNDATION"
                ? work.result
                : work.level === 1
                  ? checkInvestigation(work, investigationSource(work))
                  : checkPuzzle(work, work.answers),
          }
        : {}),
    };
  });
}
export async function academyCertificate(actor, id) {
  await connect();
  const cert = await models.AcademyCertificate.findById(id).lean();
  demand(cert, "Certificate not found.", 404);
  const a = await scope(actor);
  demand(a.user.active !== false, "An active account is required.", 403);
  demand(
    a.user._id === cert.userId ||
      (["MISSION_COMMANDER", "CENTRE_COMMAND"].includes(a.user.role) &&
        a.teamIds.includes(cert.teamId) &&
        (permitted(a.user, "reports:read") ||
          permitted(a.user, "sprint:write"))),
    "This certificate is outside your access.",
    403,
  );
  return cert;
}
export async function academyTeams(actor) {
  await connect();
  const a = await scope(actor);
  demand(
    a.user.role !== "GAMER" &&
      a.user.active !== false &&
      (permitted(a.user, "reports:read") || permitted(a.user, "sprint:write")),
    "Staff learning access is required.",
    403,
  );
  return { teams: a.teams.map((t) => ({ id: t._id, name: t.name })) };
}
export async function verifyAcademyCertificate(id) {
  await connect();
  demand(
    typeof id === "string" && /^VOW-FS-[0-9a-f-]{36}$/.test(id),
    "Invalid certificate reference.",
    400,
  );
  const c = await models.AcademyCertificate.findById(id)
    .select("status curriculumVersion issuer issuedAt")
    .lean();
  return {
    valid: c?.status === "ISSUED",
    status: c?.status || "NOT_FOUND",
    ...(c
      ? {
          programme: "Full-Stack Development",
          curriculumVersion: c.curriculumVersion,
          issuer: c.issuer,
          issuedAt: c.issuedAt,
        }
      : {}),
  };
}
