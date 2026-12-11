import mongoose from "mongoose";
import { mongoNetworkOptions } from "./mongo-network.js";
import { registerModel } from "./model-registry.js";
import { MAX_LIVES, MAX_ENERGY } from "./rules.js";
import { avatarOptions, avatarColors, avatarRanges, defaultAvatar } from "./avatar.js";
import { collegeContext, tenancyEnabled, requireCollegeContext } from "./college-context.js";
const { Schema } = mongoose;
const string = { type: String, required: true };
const base = { _id: string };
const definitions = {
  QuestWeek: {
    ...base, cohortId:string, week:{type:Number,min:1,max:6,required:true},
    version:{type:Number,default:0}, state:{type:String,enum:["PREPARED","OPEN","CLOSED","FINALIZED","UNDER_REVIEW"],required:true},
    data:Schema.Types.Mixed,
  },
  QuestQuestion: {
    ...base, cohortId:string, week:{type:Number,min:1,max:6,required:true}, gamerId:string,
    groupId:string, entryKind:{...string,enum:["COMPETITION","HELP"]}, slot:Number,
    requestId:string, payloadHash:string, createdAt:Date, version:{type:Number,default:0}, data:Schema.Types.Mixed,
  },
  QuestWall: {
    ...base,cohortId:string,week:{type:Number,min:1,max:6,required:true},dayKey:string,
    questionId:string,version:{type:Number,default:0},data:Schema.Types.Mixed,
  },
  DiscussionGrant: {
    ...base,cohortId:string,userId:string,week:Number,groupId:string,active:Boolean,
    version:{type:Number,default:0},updatedAt:Date,updatedBy:String,
  },
  MonitorPresence: {
    ...base, cohortId:string,teamId:string,userId:string,heartbeatAt:Date,activeAt:Date,
    visible:Boolean,page:String,workId:String,help:String,expiresAt:Date,
  },
  MonitorSession: {
    ...base,cohortId:string,teamId:string,userId:string,room:string,state:String,
    requestedBy:String,requestedName:String,createdAt:Date,updatedAt:Date,expiresAt:Date,
    sharingAt:Date,endedAt:Date,recordingConsent:Boolean,egressId:String,cleanupPending:Boolean,open:{type:Boolean,default:true},
  },
  MonitorViewer: {
    ...base,sessionId:string,userId:string,name:String,identity:string,expiresAt:Date,
  },
  MonitorRecording: {
    ...base,sessionId:string,cohortId:string,teamId:string,userId:string,egressId:String,
    objectKey:String,state:String,createdAt:Date,expiresAt:Date,
  },
  MonitorAudit: {
    ...base,sessionId:String,actorId:string,action:string,createdAt:Date,
  },
  AcademyEnrollment: {
    staffReviewPolicy:String,staffReviewExemptLevels:[Number],
    ...base,cohortId:string,teamId:string,curriculumVersion:string,definition:Schema.Types.Mixed,
    roster:[String],createdAt:Date,createdBy:String,version:{type:Number,default:0},
    foundationUpgrade:Schema.Types.Mixed,
  },
  TeamRepository: {
    ...base,teamId:string,cohortId:string,url:string,ownerEmail:String,
    projectLinkedVersion:Number,projectLinkedBy:String,projectLinkedAt:Date,
    verification:Schema.Types.Mixed,
    version:{type:Number,default:1},createdBy:string,createdAt:Date,updatedBy:string,updatedAt:Date,
  },
  GitHubConnection:{...base,actorId:string,cohortId:string,githubId:string,login:string,email:string,encryptedToken:{type:Schema.Types.Mixed,select:false},version:Number,connectedAt:Date},
  GitHubOAuthAttempt:{...base,actorId:string,cohortId:string,binding:string,verifier:{type:Schema.Types.Mixed,select:false},expiresAt:Date,usedAt:Date},
  AcademyWork: {
    retryCancelledAt:Date,
    staffApprovalRequired:Boolean,levelReview:Schema.Types.Mixed,
    membershipPaused:Boolean,ownershipHistory:[Schema.Types.Mixed],
    assignmentVersion:String,assignmentId:String,starterMode:String,guidedBackupId:String,
    ...base,enrollmentId:string,cohortId:string,teamId:string,userId:string,originalUserId:string,
    level:Number,slot:Number,core:Boolean,kind:String,seed:String,gaps:[Number],answers:Schema.Types.Mixed,
    retryAttempt:Number,retryOf:String,repairSource:String,
    taskIndex:Number,missionRole:String,expectedCoreTasks:Number,projectFiles:Schema.Types.Mixed,
    archivedAt:Date,archiveId:String,archivedCurriculumVersion:String,
    state:{type:String,enum:["WORKING","REVIEW","ACCEPTED"],default:"WORKING"},
    evidence:Schema.Types.Mixed,result:Schema.Types.Mixed,review:Schema.Types.Mixed,
    version:{type:Number,default:0},submissionVersion:{type:Number,default:0},createdAt:Date,updatedAt:Date,
  },
  AcademyProject: {
    ...base,enrollmentId:string,cohortId:string,teamId:string,files:Schema.Types.Mixed,
    repository:Schema.Types.Mixed,
    contributions:Schema.Types.Mixed,
    version:{type:Number,default:0},updatedAt:Date,updatedBy:String,
  },
  AcademyTaskTime: {
    ...base,cohortId:string,teamId:string,workId:string,userId:string,
    activeMs:{type:Number,default:0},lastPulseAt:Date,running:Boolean,
  },
  AcademyReward: {
    cancelledAttempts:[Number],
    ...base,enrollmentId:string,teamId:string,userId:string,level:Number,
    bestStars:Number,latestAttempt:Number,paidAttempts:[Number],creditedXp:Number,creditedTrophies:Number,historical:Boolean,rewardVersion:String,
  },
  AcademyEvent: {
    ...base,enrollmentId:string,teamId:string,workId:String,actorId:string,kind:string,details:Schema.Types.Mixed,createdAt:Date,
  },
  AcademyCertificate: {
    ...base,enrollmentId:string,cohortId:string,teamId:string,userId:string,curriculumVersion:string,
    recipient:string,issuer:string,projectUrl:string,repositoryUrl:string,issuedBy:string,issuedAt:Date,
    status:{type:String,enum:["ISSUED","REVOKED"],default:"ISSUED"},reason:String,
  },
  PipProgress: {
    ...base, userId: string, cohortId: string, generation: { type: Number, required: true },
    seen: [String], dismissed: [String], completed: [String], following: Boolean, updatedAt: Date, version: { type: Number, default: 0 },
  },
  ExtraPlaySession: {
    ...base, userId: string, cohortId: string,
    attendanceId: { type: String, required() { return this.purpose !== "UAT"; } }, day: string,
    purpose: { type: String, enum: ["EXTRA", "UAT"], default: "EXTRA" },
    reason: String, createdBy: String,
    startAt: { type: Date, required: true }, endAt: Date, plannedEndAt: Date,
    state: { type: String, enum: ["ACTIVE", "OUT"], required: true },
    endReason: String, timeZone: String,
  },
  AttendanceResult: {
    ...base, cohortId: string, userId: string, day: string,
    automaticAbsentAt: Date,
    override: { type: String, enum: ["PRESENT", "LATE", "FULL_DAY", "HALF_DAY", "ABSENT", "EXCUSED"] },
    durationPolicy: Schema.Types.Mixed, scheduleSnapshot: Schema.Types.Mixed, automaticStatus: String,
    officialMilliseconds: Number, assessedAt: Date,
    reason: String, updatedAt: Date, updatedBy: String,
    version: { type: Number, default: 0 },
  },
  AttendanceCorrection: {
    ...base, cohortId: string, userId: string, day: string, actorId: string,
    before: Schema.Types.Mixed, after: Schema.Types.Mixed,
    reason: string, createdAt: Date, version: Number,
  },
  AttendanceEnergyDecision:{...base,cohortId:string,userId:string,day:string,policyId:String,late:Boolean,streak:Number,lateMinutes:Number,previous:Number,desired:Number,charged:Number,lifeCharged:Number,livesBefore:Number,livesAfter:Number,lifeChange:Number,change:Number,before:Number,after:Number,revision:Number,updatedAt:Date},
  AttendanceEnergyEvent:{...base,cohortId:string,userId:string,day:string,actorId:String,reason:String,at:Date,data:Schema.Types.Mixed},
  CalendarEvent: {
    ...base, cohortId: string, actorId: string, date: string,
    before: Schema.Types.Mixed, after: Schema.Types.Mixed,
    reason: string, version: Number, createdAt: Date,
  },
  WeekOneLevel: {
    ...base,
    userId: string,
    cohortId: string,
    day: Number,
    version: { type: Number, default: 0 },
    data: Schema.Types.Mixed,
  },
  FlightOpening: {
    ...base,
    userId: string,
    cohortId: string,
    completedAt: Date,
  },
  LevelOneReward: {
    ...base, userId: string, cohortId: string, trophies: { type: Number, required: true }, xp: { type: Number, required: true }, attempt: Number, reason: string, actorId: string, createdAt: Date,
  },
  CrashArrival: {
    ...base,
    userId: string,
    cohortId: string,
    completedAt: Date,
    characterSelectedAt: Date,
  },
  ResearchSelection: {
    ...base,
    cohortId: string,
    roundId: string,
    teamId: string,
    bankVersion: string,
    questionSelection: { type: String, enum: ["RANDOM", "PLAYER_CHOICE"] },
    flexibleGroup: {type:Boolean,default:false},
    members: [String],
    revision: Number,
    offers: [Schema.Types.Mixed],
    assignments: [Schema.Types.Mixed],
  },
  PrivateReportFile: {
    ...base,
    cohortId: string,
    bytes: { type: Buffer, required: true, select: false },
    sha256: string,
    createdAt: Date,
    expiresAt: Date,
  },
  MapLayout: {
    ...base,
    revision: { type: Number, default: 0 },
    positions: Schema.Types.Mixed,
    updatedBy: String,
    updatedAt: Date,
  },
  PlayerResultNotice: {
    ...base,cohortId:string,userId:string,day:Number,version:Number,
    actorId:string,actorName:String,actorRole:string,
    operation:{...string,enum:["validate","revalidate","result","reopen","replay"]},
    before:Schema.Types.Mixed,after:Schema.Types.Mixed,reason:string,createdAt:Date,
  },
  NotificationReceipt: {
    ...base,
    userId: { ...string, index: true },
    cohortId: string,
    notificationId: string,
    readAt: Date,
  },
  WeekOneDelivery: {
    ...base,
    cohortId: string,
    userId: string,
    publicationVersion: Number,
    status: String,
    leaseUntil: Date,
    sentAt: Date,
    attempts: { type: Number, default: 0 },
    detail: String,
  },
  WeekOneProgram: {
    ...base,
    version: { type: Number, default: 0 },
    data: Schema.Types.Mixed,
  },
  WeekOneLearner: {
    ...base,
    cohortId: string,
    userId: string,
    data: Schema.Types.Mixed,
  },
  WeekOneAttempt: {
    ...base,
    cohortId: string,
    userId: string,
    activityId: string,
    day: Number,
    version: { type: Number, default: 0 },
    data: Schema.Types.Mixed,
  },
  WeekOneTicket: {
    ...base,
    cohortId: string,
    userId: string,
    day: Number,
    category: String,
    data: Schema.Types.Mixed,
  },
  WeekOneBatch: {
    ...base,
    cohortId: string,
    activityId: string,
    data: Schema.Types.Mixed,
  },
  WeekOneRelease: {
    ...base,
    revision: { type: Number, default: 0 },
    days: [Schema.Types.Mixed],
  },
  WeekOneEvent: {
    ...base,
    cohortId: string,
    actorId: string,
    kind: string,
    createdAt: Date,
    details: Schema.Types.Mixed,
  },
  DayOneSetup: {
    ...base,
    revision: { type: Number, default: 0 },
    editVersion: { type: Number, default: 0 },
    draft: Schema.Types.Mixed,
    released: Schema.Types.Mixed,
    versions: [Schema.Types.Mixed],
    champion: Schema.Types.Mixed,
  },
  DayOneRecord: {
    ...base,
    cohortId: string,
    userId: string,
    version: { type: Number, default: 0 },
    questAccessRevision: Number,
    // Retained for historical Day 1 records; current balances live on User.
    energy: { type: Number, min: 0, max: 5, default: 3 },
    initializedAt: Date,
    data: Schema.Types.Mixed,
  },
  DayOneEvent: {
    ...base,
    cohortId: string,
    userId: String,
    actorId: string,
    kind: string,
    createdAt: Date,
    details: Schema.Types.Mixed,
  },
  Migration: {
    ...base,
    appliedAt: { type: Date, default: Date.now },
    description: string,
  },
  Credential: {
    ...base,
    passwordHash: string,
    mustChangePassword: { type: Boolean, default: true },
    passwordChangedAt: Date,
    failures: { type: Number, default: 0 },
    lockedUntil: Date,
  },
  User: {
    ...base,
    globalCCId:String,
    globalCCSeat:{type:Boolean,default:false},
    authVersion: { type: Number, default: 1 },
    managementVersion: { type: Number, default: 1 },
    managementFence: { type: Number, default: 0 },
    cohortId: { type: String, default: "alpha" },
    effortLock: { type: Number, default: 0 },
    permissions: { type: [String], default: undefined },
    name: string,
    email: { ...string, unique: true },
    username: String,
    role: { ...string, enum: ["GAMER", "MISSION_COMMANDER", "CENTRE_COMMAND", "DISCUSSION_ONLY"] },
    teamId: String,
    assignment: String,
    teamRoleCodes: {type:[{type:String,enum:["TEAM_LEAD","FULL_STACK","FRONTEND","BACKEND","DATABASE_QA","DEVOPS"]}],default:undefined},
    teamMembershipStatus: {type:String,enum:["ACTIVE","DISCONTINUED"]},
    previousTeamId: String,
    previousTeamName: String,
    teamMembershipHistory: {type:[Schema.Types.Mixed],default:undefined},
    characterKey: {
      type: String,
      enum: ["blaze", "glitch", "shade", "pulse", "rune"],
    },
    characterVariant: { type: String, enum: ["male", "female"] },
    avatar: { type: new Schema({
      version: { type: Number, enum: [1], required: true },
      ...Object.fromEntries(Object.entries(avatarOptions).map(([key, values]) => [key, { type: String, enum: values, required: true, ...(["expression", "pose", "body", "hairDye", "profilePose", "profileBackground"].includes(key) ? { default: defaultAvatar()[key] } : {}) }])),
      ...Object.fromEntries(Object.keys(avatarColors).map(key => [key, { type: String, match: /^#[a-f0-9]{6}$/i, required: true, ...(key === "hairAccentColor" ? { default: defaultAvatar()[key] } : key === "facialHairColor" ? {default:function(){return this.hairColor||defaultAvatar().hairColor;}} : {}) }])),
      ...Object.fromEntries(Object.entries(avatarRanges).map(([key, [min, max]]) => [key, { type: Number, min, max, required: true, ...(["beardLength","beardDensity"].includes(key)?{default:1}:{}) }])),
    }, { _id: false, strict: "throw" }), default: undefined },
    avatarVersion: { type: Number, default: 0 },
    avatarUpdatedAt: Date,
    teamRoleCode: {
      type: String,
      enum: ["TEAM_LEAD", "FULL_STACK", "FRONTEND", "BACKEND", "DATABASE_QA", "DEVOPS"],
    },
    roleRotation: { type: new Schema({
      sprintNumber: { type: Number, min: 1, required: true },
      baseIndex: { type: Number, min: 0, max: 4, required: true },
      teamId: { type: String, required: true },
    }, { _id: false }), default: undefined },
    active: { type: Boolean, default: true },
    attendanceTrackingStartDay: String,
    lastSeenAt: Date,
    pipGeneration: { type: Number, default: 1 },
    hp: { type: Number, min: 0, max: MAX_LIVES, default: MAX_LIVES },
    recoveryRevision: { type: Number, default: 0 },
    trophyConductRevision: { type: Number, default: 0 },
    energy: { type: Number, min: 0, max: MAX_ENERGY, default: MAX_ENERGY },
    xp: { type: Number, min: 0, default: 0 },
    trophies: { type: Number, min: 0, default: 0 },
    rewardVersion: { type: Number, default: 2 },
    drops: { type: Number, default: 0 },
    streak: { type: Number, default: 0 },
    lastSettledDay: String,
    xpDay: String,
    dailyXp: { type: Number, default: 0 },
    trophyDay: String,
    dailyTrophies: { type: Number, default: 0 },
  },
  Team: {
    ...base,
    version: { type: Number, default: 1 },
    name: string,
    code: string,
    color: String,
    cohortId: { type: String, default: "alpha" },
    commanderId: String,
    membershipPaused: Boolean,
  },
  PlatformManagementEvent: {
    ...base, actorId: string, action: string, cohortId: String, teamId: String,
    details: Schema.Types.Mixed, createdAt: { type: Date, default: Date.now },
  },
  TeamMembershipEvent:{...base,cohortId:string,teamId:string,userId:string,actorId:string,action:string,reason:string,createdAt:Date,details:Schema.Types.Mixed},
  Cohort: {
    ...base,
    comparisonReviewers: [String],
    name: string,
    college: string,
    startDate: string,
    currentWeek: { type: Number, min: 1, max: 52 },
    shift: String,
    scenario: String,
    version: { type: Number, default: 1 },
    rulesVersion: { type: Number, default: 1 },
    workingCalendar: {
      timeZone: String,
      intervals: {
        type: [{ _id: false, startMinute: Number, endMinute: Number }],
        default: undefined,
      },
      startMinute: Number,
      weekdays: [Number],
      holidays: [String],
      dateOverrides: { type: [{ _id: false, date: String, status: { type: String, enum: ["LEAVE", "WORKING"] }, label: String }], default: undefined },
    },
    attendanceHours: { startTime: String, endTime: String },
    attendanceSetup: Schema.Types.Mixed,
    attendanceHoursHistory: { type: [{ _id:false, effectiveDay:String,startTime:String,endTime:String }], default:undefined },
    attendanceMinimumsHistory: { type: [{ _id:false, effectiveDay:String,fullDayMinutes:Number,halfDayMinutes:Number }], default:undefined },
    attendanceTrackingStartDay: String,
    attendanceAssessedThrough: String,
    calendarVersion: { type: Number, default: 0 },
    calendarAttendanceLock: { type: Number, default: 0 },
    discoveryPrompt: String,
    discoveryVersion: { type: Number, default: 0 },
    rosterVersion: { type: Number, default: 0 },
    accessRevision: { type: Number, default: 0 },
    projectVersion: { type: Number, default: 0 },
  },
  Task: {
    ...base,
    teamId: string,
    assigneeId: string,
    title: string,
    description: String,
    status: { ...string, enum: ["Backlog", "In Progress", "Review", "Done"] },
    dueAt: { type: Date, required: true },
    report: String,
    reportedAt: Date,
    deadlineChecked: { type: Boolean, default: false },
    dependencyId: String,
    priority: String,
    xp: { type: Number, default: 10 },
    approvedAt: Date,
    projectAttemptId: String,
    projectLevelId: String,
    targetCharacter: String,
    featureId: String,
    featureName: String,
    discipline: String,
    performanceScores: {
      quality: Number,
      verification: Number,
      timeliness: Number,
      collaboration: Number,
    },
    performanceScore: Number,
    reviewedBy: String,
    challengeId: String,
    definitionId: String,
    challengeName: String,
    targetRole: String,
    originalAssigneeId: String,
    ownershipHistory: {type:[Schema.Types.Mixed],default:undefined},
    submittedBy: String,
    sharedWithTeam: Boolean,
    collaboratorIds: {type:[String],default:undefined},
    contributionHistory: {type:[Schema.Types.Mixed],default:undefined},
    dueHistory: {type:[Schema.Types.Mixed],default:undefined},
    workVersion: {type:Number,default:0},
    membershipPaused: Boolean,
    releasedAt: Date,
    acceptanceCriteria: String,
    submissionSummary: String,
    evidenceReferences: [String],
    submittedAt: Date,
    submissionVersion: { type: Number, default: 0 },
    reviewFeedback: String,
  },
  ProjectLevel: {
    ...base,
    cohortId: { type: String, default: "alpha" },
    draft: Schema.Types.Mixed,
    published: Schema.Types.Mixed,
    version: { type: Number, default: 1 },
    createdBy: string,
    updatedBy: string,
    createdAt: Date,
    updatedAt: Date,
    publishedAt: Date,
  },
  ProjectLevelEvent: {
    ...base,
    levelId: string,
    actorId: string,
    kind: string,
    version: Number,
    definition: Schema.Types.Mixed,
    createdAt: Date,
  },
  ProjectAttempt: {
    ...base,
    teamId: string,
    levelId: string,
    number: Number,
    definitionSnapshot: Schema.Types.Mixed,
    status: { ...string, enum: ["ACTIVE", "REVIEW", "CLEARED"] },
    version: { type: Number, default: 1 },
    startedAt: Date,
    startedBy: String,
    dueAt: Date,
    lateUntil: Date,
    submittedAt: Date,
    submissionVersion: { type: Number, default: 0 },
    submissionSummary: String,
    evidenceReferences: [String],
    feedback: String,
    reviewedBy: String,
    clearedAt: Date,
    stars: { type: Number, min: 0, max: 3, default: 0 },
    rewards: [{ userId: String, score: Number, xp: Number, trophies: Number }],
  },
  ProjectEvent: {
    ...base,
    attemptId: string,
    teamId: string,
    actorId: string,
    kind: string,
    details: Schema.Types.Mixed,
    createdAt: Date,
  },
  Challenge: {
    ...base,
    cohortId: string,
    name: string,
    description: string,
    status: { ...string, enum: ["DRAFT", "PUBLISHED"] },
    version: { type: Number, default: 1 },
    createdBy: string,
    createdAt: Date,
    updatedAt: Date,
    publishedAt: Date,
    publishedBy: String,
    definitions: [
      {
        _id: string,
        title: string,
        instructions: string,
        acceptanceCriteria: string,
        targetRole: {
          ...string,
          enum: ["TEAM_LEAD", "FRONTEND", "BACKEND", "DATABASE_QA", "DEVOPS"],
        },
        dueAt: { type: Date, required: true },
        priority: { ...string, enum: ["MEDIUM", "HIGH", "CRITICAL"] },
      },
    ],
  },
  ChallengeEvent: {
    ...base,
    challengeId: string,
    actorId: string,
    kind: string,
    details: Schema.Types.Mixed,
    createdAt: Date,
  },
  TaskEvent: {
    ...base,
    taskId: string,
    challengeId: string,
    teamId: string,
    actorId: string,
    kind: string,
    details: Schema.Types.Mixed,
    createdAt: Date,
  },
  Attendance: {
    ...base,
    userId: string,
    day: string,
    clockAt: { type: Date, required: true },
    officialStartAt: Date,
    officialEndAt: Date,
    scheduleSnapshot: Schema.Types.Mixed,
    onTime: Boolean,
    reason: String,
    cohortId: String,
    sessionState: { type: String, enum: ["ACTIVE", "OUT"] },
    cutoffAt: Date,
    checkDueAt: Date,
    warningAt: Date,
    responseDeadline: Date,
    endDecision: { type: String, enum: ["PENDING", "CONTINUED", "FINISHED", "EXPIRED"] },
    clockOutAt: Date,
    clockOutReason: String,
    sessionEvents: [Schema.Types.Mixed],
    timeZone: String,
  },
  Trophy: {
    ...base,
    userId: string,
    amount: { type: Number, min: 0 },
    legacyAmount: Number,
    rewardVersion: { type: Number, default: 2 },
    reason: string,
    eventKey: { ...string, unique: true },
    day: string,
    createdAt: { type: Date, default: Date.now },
  },
  TrophyConduct: {
    ...base, cohortId:string, userId:string, actorId:string, actorRole:string,
    action:{...string,enum:["WARNING","DEDUCT","RESTORE"]}, ruleId:String,
    incidentRef:string, violationCode:String, reason:string, evidence:string,
    fingerprint:string, eventKey:{...string,unique:true}, warningId:String,
    originalId:String, requestedAmount:Number, amount:Number, before:Number, after:Number,
    deadlineAt:Date, createdAt:{type:Date,default:Date.now},
  },
  Experience: {
    ...base,
    userId: string,
    amount: { type: Number, min: 0, required: true },
    reason: string,
    eventKey: { ...string, unique: true },
    day: string,
    createdAt: { type: Date, default: Date.now },
  },
  RewardMigration: {
    ...base,
    userId: { ...string, unique: true },
    legacyXp: Number,
    legacyDailyXp: Number,
    legacyXpDay: String,
    xp: Number,
    trophies: Number,
    convertedAt: { type: Date, default: Date.now },
  },
  Energy: {
    ...base,
    userId: string,
    resource: { type: String, enum: ["ENERGY", "LIFE"] },
    energyResult: Number,
    lifeChange: Number,
    change: Number,
    result: Number,
    reason: string,
    ruleId: Number,
    eventKey: { ...string, unique: true },
    day: string,
    createdAt: { type: Date, default: Date.now },
  },
  Rescue: {
    ...base,
    userId: string,
    // Flight players have no published team yet; ownership remains user-scoped.
    teamId: String,
    missionEventKey: String,
    status: {
      type: String,
      enum: ["OPEN", "RECOVERING", "CLOSED"],
      default: "OPEN",
    },
    plan: String,
    openedAt: { type: Date, default: Date.now },
    closedAt: Date,
  },
  Progress: {
    ...base,
    userId: string,
    moduleId: string,
    completedAt: { type: Date, default: Date.now },
  },
  Journal: {
    ...base,
    userId: string,
    teamId: string,
    day: string,
    workDone: string,
    learnings: string,
    blockers: String,
    tomorrowPlan: string,
    supportTicketIds: [String],
    submittedAt: { type: Date, default: Date.now },
  },
  Message: {
    ...base,
    channelKind:String,questWeek:Number,groupId:String,
    cohortId: String,
    requestId: String,
    broadcastId: String,
    audience: String,
    senderRole: String,
    teamId: string,
    senderId: string,
    senderName: string,
    message: string,
    isBlocker: Boolean,
    resolvedAt: Date,
    createdAt: { type: Date, default: Date.now },
  },
  MessageDispatch: {
    ...base, cohortId: string, senderId: string, payloadHash: string,
    teamIds: [String], createdAt: { type: Date, default: Date.now },
  },
  Proposal: {
    ...base,
    proposerId: string,
    recipientId: string,
    perkId: string,
    kind: {
      type: String,
      enum: ["PERK", "HP_OVERRIDE", "XP_OVERRIDE"],
      default: "PERK",
    },
    amount: Number,
    rationale: string,
    status: {
      type: String,
      enum: ["PENDING_APPROVAL", "APPROVED", "REJECTED"],
      default: "PENDING_APPROVAL",
    },
    approvers: [String],
    rejectedBy: String,
    createdAt: { type: Date, default: Date.now },
  },
  ClientEvent: {
    ...base,
    cohortId: { type: String, default: "alpha" },
    title: string,
    description: string,
    disruptionType: string,
    broadcastAt: { type: Date, default: Date.now },
    creatorId: string,
  },
  Coaching: {
    ...base,
    userId: string,
    authorId: string,
    notes: string,
    standupRating: { type: Number, min: 1, max: 5 },
    createdAt: { type: Date, default: Date.now },
  },
  RuleVersion: {
    ...base,
    cohortId: { type: String, default: "alpha" },
    version: Number,
    text: string,
    authorId: string,
    createdAt: { type: Date, default: Date.now },
  },
  Clearance: {
    ...base,
    userId: string,
    reviewerId: string,
    competency: { type: Number, min: 1, max: 5 },
    createdAt: { type: Date, default: Date.now },
  },
  Lab: {
    ...base,
    files: [
      { _id: false, path: string, content: { type: String, required: true } },
    ],
    updatedAt: { type: Date, default: Date.now },
    version: { type: Number, default: 0 },
  },
  TeamLab: {
    ...base,
    cohortId: string,
    teamId: string,
    files: [{ _id: false, path: string, content: String }],
    version: { type: Number, default: 0 },
    updatedAt: Date,
    updatedBy: String,
    reviewRevision: {type:Number,default:0},
  },
  TeamLabReview: {
    ...base,
    projectId: string,
    version: Number,
    sequence: Number,
    userId: string,
    author: String,
    role: String,
    status: {type:String,enum:['REQUESTED','APPROVED','CHANGES_REQUESTED','COMMENT'],required:true},
    feedback: String,
    path: String,
    line: Number,
    createdAt: Date,
  },
  TeamLabLocalGrant: {
    ...base,
    projectId: string,
    userId: string,
    secretHash: string,
    authVersion: Number,
    collegeRevision: Number,
    createdAt: Date,
    expiresAt: Date,
    revokedAt: Date,
    lastSeenAt: Date,
  },
  TeamLabRevision: {
    ...base,
    projectId: string,
    version: Number,
    userId: String,
    author: String,
    createdAt: Date,
    paths: [String],
    files: [{ _id: false, path: string, content: String }],
  },
  TeamLabPresence: {
    ...base,
    projectId: string,
    userId: string,
    name: String,
    path: String,
    expiresAt: Date,
  },
  LabCheckpoint: {
    ...base,
    userId: string,
    cohortId: string,
    day: string,
    timeZone: string,
    sessionId: String,
    files: [{_id:false,path:string,content:{type:String,required:true}}],
    version: Number,
    savedAt: Date,
  },
  HelpTicket: {
    ...base,
    effortVersion: { type: Number, default: 0 },
    cohortId: string,
    teamId: string,
    createdBy: string,
    taskId: String,
    issueId: String,
    description: string,
    category: {
      type: String,
      enum: [null, "EXPERIENCE", "COGNITION", "EXPERT_INTERVENTION_NEEDED"],
      default: null,
    },
    tags: [String],
    state: {
      ...string,
      enum: [
        "NEW",
        "TRIAGED",
        "ASSIGNED",
        "IN_PROGRESS",
        "RESPONDED",
        "RESOLVED",
        "CLOSED",
      ],
    },
    assignedTo: String,
    assignedAt: Date,
    dueAt: Date,
    firstResponseAt: Date,
    acknowledgedAt: Date,
    resolvedAt: Date,
    escalated: { type: Boolean, default: false },
    breachedAt: Date,
    calendarSnapshot: {
      timeZone: String,
      intervals: {
        type: [{ _id: false, startMinute: Number, endMinute: Number }],
        default: undefined,
      },
      startMinute: Number,
      weekdays: [Number],
      holidays: [String],
      dateOverrides: { type: [{ _id: false, date: String, status: { type: String, enum: ["LEAVE", "WORKING"] }, label: String }], default: undefined },
    },
    createdAt: { type: Date, default: Date.now },
    updatedAt: Date,
  },
  SupportEvent: {
    ...base,
    cohortId: string,
    ticketId: string,
    actorId: string,
    kind: string,
    details: Schema.Types.Mixed,
    createdAt: { type: Date, default: Date.now },
  },
  SupportIntervention: {
    ...base,
    ticketId: string,
    kind: {
      ...string,
      enum: ["INT01", "INT02", "INT03", "INT04", "INT05", "INT06"],
    },
    approvedBy: string,
    performerId: string,
    plannedAt: Date,
    actualAt: Date,
    guidance: string,
    outcome: String,
    artifact: String,
    createdAt: Date,
  },
  SupportAttempt: {
    ...base,
    ticketId: string,
    actorId: string,
    approach: string,
    rationale: string,
    result: { ...string, enum: ["SUCCESSFUL", "UNSUCCESSFUL"] },
    artifact: string,
    verifiedBy: String,
    createdAt: Date,
  },
  TechnicalIssue: {
    ...base,
    cohortId: string,
    symptom: string,
    cause: String,
    taskId: String,
    recurrenceOf: String,
    createdBy: string,
    createdAt: Date,
  },
  KnowledgeCase: {
    ...base,
    comparisonId: String,
    comparisonVersion: Number,
    cohortId: string,
    ticketId: string,
    status: { ...string, enum: ["DRAFT", "PUBLISHED", "WITHDRAWN"] },
    version: Number,
    authorId: string,
    reviewerId: String,
    content: Schema.Types.Mixed,
    updatedAt: Date,
  },
  CaseVersion: {
    ...base,
    caseId: string,
    version: Number,
    actorId: string,
    status: string,
    content: Schema.Types.Mixed,
    createdAt: Date,
  },
  DiscoveryBaseline: {
    ...base,
    cohortId: string,
    userId: { ...string, unique: true },
    prompt: string,
    promptVersion: Number,
    priorExposure: string,
    activity: string,
    helpUsed: string,
    reflection: string,
    reasoning: String,
    commanderNotes: String,
    reviewerId: String,
    createdAt: Date,
    updatedAt: Date,
  },
  EffortSession: {
    ...base,
    cohortId: string,
    ticketId: string,
    learnerId: string,
    startedAt: { type: Date, required: true },
    endedAt: Date,
    manualMinutes: Number,
    sessionKind: { ...string, enum: ["ACTIVE", "BLOCKED", "WAITING"] },
    origin: { ...string, enum: ["TIMER", "MANUAL", "IMPORT"] },
    submittedBy: string,
    reason: string,
    createdAt: Date,
    updatedAt: Date,
    version: { type: Number, default: 1 },
    deletedAt: Date,
  },
  EffortWrite: {
    ...base,
    actorId: string,
    fingerprint: string,
    createdAt: Date,
  },
  VerifiedComparison: {
    ...base,
    cohortId: string,
    originalTicketId: string,
    repeatTicketId: string,
    proposedBy: string,
    createdAt: Date,
    updatedAt: Date,
    status: { ...string, enum: ["PENDING", "VERIFIED", "REJECTED"] },
    rationale: string,
    technology: string,
    difficulty: string,
    environment: string,
    aiUse: string,
    humanGuidance: string,
    evidence: string,
    reviewerId: String,
    reviewedAt: Date,
    reviewReason: String,
    originalMinutes: Number,
    repeatMinutes: Number,
    deltaMinutes: Number,
    version: { type: Number, default: 1 },
    deletedAt: Date,
  },
  GrowthReport: {
    ...base,
    cohortId: string,
    userId: { ...string, unique: true },
    proposedBy: string,
    validatedBy: String,
    status: {
      ...string,
      enum: ["PROPOSED", "VALIDATED", "CORRECTION_REQUESTED"],
    },
    strengths: string,
    unobserved: string,
    trajectory: string,
    support: string,
    pathway: String,
    comparison: string,
    evidenceIds: [String],
    scores: [Number],
    total: Number,
    correction: String,
    rubricVersion: string,
    updatedAt: Date,
  },
};
for (const kind of [
  "Sprint",
  "Task",
  "Review",
  "Event",
  "Ledger",
  "Handover",
  "Daily",
  "Client",
  "Bank",
  "Batch",
  "Evidence",
  "Policy",
  "Notice",
  "Recovery",
])
  definitions[`Pilot${kind}`] = {
    ...base,
    cohortId: string,
    sprintId: String,
    teamId: String,
    userId: String,
    state: String,
    version: { type: Number, default: 1 },
    createdAt: Date,
    data: Schema.Types.Mixed,
  };
// Cold tenant connections should compile and initialise only models a request
// actually uses. Enumeration still initialises every model for provisioning.
const modelSets = new WeakMap();
export function createModels(connection = mongoose) {
  if (modelSets.has(connection)) return modelSets.get(connection);
  const result = {};
  for (const [name, fields] of Object.entries(definitions)) Object.defineProperty(result, name, {
    enumerable: true,
    configurable: true,
    get() {
      const model = createModel(connection, name, fields);
      Object.defineProperty(result, name, { value: model, enumerable: true, configurable: true });
      return model;
    },
  });
  modelSets.set(connection, result);
  return result;
}
function createModel(connection, name, fields) {
    const schema = new Schema(fields, { versionKey: false, strict: "throw" });
    if(name === "DiscussionGrant")schema.index({cohortId:1,userId:1,week:1,groupId:1},{unique:true});
    if(name === "QuestWall") {
      schema.set("collection", "cwQuestionQuestWall");
      schema.index({cohortId:1,week:1,dayKey:1},{unique:true});
    }
    if(name === "QuestWeek") {
      schema.set("collection", "cwQuestionQuestWinners");
      schema.index({cohortId:1,week:1},{unique:true});
      schema.index({cohortId:1,state:1},{unique:true,partialFilterExpression:{state:"OPEN"}});
    }
    if(name === "QuestQuestion") {
      schema.set("collection", "cwQuestionQuestQuestions");
      schema.index({cohortId:1,week:1,gamerId:1,slot:1},{unique:true,partialFilterExpression:{entryKind:"COMPETITION"}});
      schema.index({cohortId:1,gamerId:1,requestId:1},{unique:true});
      schema.index({cohortId:1,week:1,groupId:1,createdAt:-1,_id:-1});
      schema.index({cohortId:1,week:1,gamerId:1,createdAt:-1,_id:-1});
    }
    if(name === "MonitorPresence") schema.index({expiresAt:1},{expireAfterSeconds:0});
    if(name === "MonitorViewer") schema.index({sessionId:1,expiresAt:1});
    if(name === "MonitorPresence") schema.index({cohortId:1,teamId:1});
    if(name === "MonitorSession") schema.index({userId:1,state:1,expiresAt:1});
    if(name === "MonitorSession") schema.index({userId:1},{unique:true,partialFilterExpression:{open:true}});
    if(name === "MonitorRecording") schema.index({teamId:1,userId:1,createdAt:-1});
    if (name === "PrivateReportFile")
      schema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
    if (name.startsWith("Pilot"))
      schema.index({ cohortId: 1, sprintId: 1, teamId: 1, state: 1 });
    if (name === "DayOneRecord")
      schema.index({ cohortId: 1, userId: 1 }, { unique: true });
    if (name === "DayOneEvent") schema.index({ cohortId: 1, createdAt: 1 });
    if (name === "PlayerResultNotice") schema.index({cohortId:1,userId:1,createdAt:-1});
    if (name === "CalendarEvent") schema.index({ cohortId: 1, date: 1, createdAt: -1 });
    if (name === "WeekOneEvent") schema.index({ cohortId: 1, createdAt: 1 });
    if (name === "TrophyConduct") schema.index({cohortId:1,userId:1,createdAt:-1});
    if (name === "WeekOneLearner")
      schema.index({ cohortId: 1, userId: 1 }, { unique: true });
    if (name === "WeekOneAttempt")
      schema.index({ cohortId: 1, userId: 1, activityId: 1 }, { unique: true });
    if (name === "WeekOneTicket" || name === "WeekOneBatch")
      schema.index({ cohortId: 1 });
    if (name === "User")
      schema.index(
        { username: 1 },
        {
          unique: true,
          partialFilterExpression: { username: { $type: "string" } },
        },
      );
    if (name === "Attendance" || name === "Journal")
      schema.index({ userId: 1, day: 1 }, { unique: true });
    if (name === "Attendance") schema.index({ sessionState: 1, checkDueAt: 1 });
    if (name === "ExtraPlaySession") {
      schema.index({ userId: 1 }, { unique: true, partialFilterExpression: { state: "ACTIVE" } });
      schema.index({ userId: 1, startAt: -1 });
    }
    if (name === "AttendanceResult") schema.index({ cohortId: 1, userId: 1, day: 1 }, { unique: true });
    if (name === "AttendanceCorrection") schema.index({ cohortId: 1, day: 1, userId: 1, createdAt: -1 });
    if (name === "TeamMembershipEvent") schema.index({cohortId:1,teamId:1,createdAt:-1});
    if (name === "AttendanceEnergyDecision") schema.index({cohortId:1,userId:1,day:1},{unique:true});
    if (name === "AttendanceEnergyEvent") schema.index({cohortId:1,userId:1,at:-1});
    if (name === "LabCheckpoint") schema.index({ userId: 1, savedAt: -1 });
    if (name === "TeamLabRevision") schema.index({ projectId: 1, version: -1 }, { unique: true });
    if (name === "TeamLabReview") {schema.index({projectId:1,sequence:-1});schema.index({projectId:1,version:1,sequence:-1});}
    if(name==='TeamLabLocalGrant'){schema.index({expiresAt:1},{expireAfterSeconds:0});schema.index({userId:1,projectId:1});}
    if (name === "TeamLabPresence") {
      schema.index({ projectId: 1, expiresAt: 1 });
      schema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
    }
    if (name === "Progress")
      schema.index({ userId: 1, moduleId: 1 }, { unique: true });
    if (name === "Task") {
      schema.index({ teamId: 1, dueAt: 1 });
      schema.index(
        { projectAttemptId: 1, targetRole: 1 },
        {
          unique: true,
          partialFilterExpression: { projectAttemptId: { $type: "string" } },
        },
      );
      schema.index(
        { challengeId: 1, definitionId: 1, teamId: 1 },
        {
          unique: true,
          partialFilterExpression: { challengeId: { $type: "string" } },
        },
      );
    }
    if (name === "ChallengeEvent")
      schema.index({ challengeId: 1, createdAt: 1 });
    if(name==="AcademyWork")schema.index({enrollmentId:1,level:1,core:1,state:1});
    if(name==='TeamRepository')schema.index({url:1},{unique:true});
    if(name==='GitHubOAuthAttempt')schema.index({expiresAt:1},{expireAfterSeconds:0});
    if(name==="AcademyTaskTime")schema.index({cohortId:1,teamId:1,workId:1,userId:1});
    if(name==="AcademyReward")schema.index({enrollmentId:1,userId:1});
    if(name==="AcademyEvent"){
      schema.index({enrollmentId:1,workId:1,createdAt:-1});
      schema.index({enrollmentId:1,actorId:1,kind:1,createdAt:-1});
    }
    if(name==="AcademyCertificate")schema.index({enrollmentId:1,userId:1},{unique:true,partialFilterExpression:{status:"ISSUED"}});
    if (name === "ProjectAttempt")
      schema.index({ teamId: 1, levelId: 1 }, { unique: true });
    if (name === "ProjectEvent") schema.index({ attemptId: 1, createdAt: 1 });
    if (name === "TaskEvent") schema.index({ taskId: 1, createdAt: 1 });
    if (name === "Message") schema.index({ teamId: 1, createdAt: -1 });
    if (name === "MessageDispatch") schema.index({ cohortId: 1, senderId: 1, createdAt: -1 });
    if (name === "HelpTicket")
      schema.index({ cohortId: 1, assignedTo: 1, createdAt: -1 });
    if (name === "EffortSession") schema.index({ learnerId: 1, startedAt: 1 });
    if (name === "VerifiedComparison") {
      schema.index({ cohortId: 1, status: 1 });
      schema.index({ originalTicketId: 1, repeatTicketId: 1 });
    }
    if (
      name === "SupportEvent" ||
      name === "SupportAttempt" ||
      name === "SupportIntervention"
    )
      schema.index({ ticketId: 1, createdAt: 1 });
    if (name === "CaseVersion")
      schema.index({ caseId: 1, version: 1 }, { unique: true });
    return registerModel(connection, name, schema);
}
let legacyModels;
function activeModels() {
  const context = collegeContext();
  if (context) return context.models;
  if (tenancyEnabled()) return requireCollegeContext().models;
  return legacyModels ||= createModels();
}
// Compatibility adapter: every access resolves inside AsyncLocalStorage.run().
// No globally selected tenant or swapped Mongoose model exists.
export const models = new Proxy({}, {
  get(_target, name) { return activeModels()[name]; },
  ownKeys() { return Reflect.ownKeys(activeModels()); },
  getOwnPropertyDescriptor(_target, name) {
    const value = activeModels()[name];
    return value ? { configurable: true, enumerable: true, value } : undefined;
  },
});
export async function connect() {
  const context = collegeContext();
  if (context) return context.connection;
  if (tenancyEnabled()) return requireCollegeContext().connection;
  if (!process.env.MONGODB_URI)
    throw new Error(
      "MongoDB is not configured. Run npm run dev, or configure MONGODB_URI in .env.local.",
    );
  if (mongoose.connection.readyState === 1) return mongoose;
  globalThis.__codewildMongo ||= mongoose
    .connect(process.env.MONGODB_URI, {
      ...mongoNetworkOptions(),
      serverSelectionTimeoutMS: 8000,
      // Bound per-instance connections while accommodating a 25-player class burst.
      maxPoolSize: 20,
      minPoolSize: 0,
      maxIdleTimeMS: 60000,
    })
    .catch((e) => {
      globalThis.__codewildMongo = null;
      throw e;
    });
  return globalThis.__codewildMongo;
}
export async function transaction(fn, options) {
  await connect();
  const session = await (collegeContext()?.connection || mongoose).startSession();
  try {
    return await session.withTransaction(() => fn(session), options);
  } finally {
    await session.endSession();
  }
}
