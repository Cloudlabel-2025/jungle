import { alumniFileRules } from "./alumni-file-rules.js";
import { alumniGit, moduleCheckpoints, alumniModulesVersion } from "./alumni-modules.js";
export { alumniModulesVersion };
// Onboarding functional tests stay pinned; module/Git changes have their own release version.
export const alumniVersion = "alumni-onboarding-v1";
export const alumniRoles = [
  "FRONTEND",
  "BACKEND",
  "API",
  "DATABASE",
  "INTEGRATION",
];
const rows = [
  [
    "Register",
    "src/pages/Register.jsx",
    "Provide labelled email, password, name and alumni/student fields. Show pending approval and validation errors without losing entered non-password values.",
  ],
  [
    "Sign in and out",
    "src/pages/SignIn.jsx",
    "Sign in an active approved account; show safe invalid-credentials feedback. Sign out clears the session and returns to this portal's sign-in page.",
  ],
  [
    "Recover access",
    "src/pages/Recover.jsx",
    "Request a reset with identical feedback for known and unknown emails; accept a reset token and new password and show expired/used-token errors.",
  ],
  [
    "Approval status",
    "src/pages/ApprovalStatus.jsx",
    "Show separate unverified, awaiting approval, rejected and inactive states. None may enter protected portal pages.",
  ],
  [
    "Portal shell",
    "src/layout/PortalShell.jsx",
    "Provide keyboard navigation, visible focus, labelled controls and usable layouts at 390px and 1280px. Choose your own CSS, colours and animations; reduced-motion preferences must work.",
  ],
  [
    "Registration service",
    "server/services/registration.js",
    "Normalize email by trim/lowercase; validate name 1–80 characters and password 12–128 characters; public registration allows only alumni/student. Store a salted password hash, never plaintext.",
  ],
  [
    "Session service",
    "server/services/session.js",
    "Only verified, approved, active accounts can sign in. Use random opaque sessions expiring after 24 hours. Logout invalidates the server session; responses never include password hashes or secrets. Export async hashPassword(password) from server/services/session.js for the supplied test fixture's staff account setup.",
  ],
  [
    "Approval service",
    "server/services/approval.js",
    "Only staff/admin may list pending accounts and approve or reject them. Record actor and time; applicants cannot approve themselves or choose a privileged role.",
  ],
  [
    "Recovery service",
    "server/services/recovery.js",
    "Use hashed random reset tokens with a 15-minute expiry and one successful use; reset passwords using the same validation and hashing rules and revoke existing sessions.",
  ],
  [
    "Deactivation service",
    "server/services/deactivation.js",
    "Only staff/admin can deactivate an account. Revoke its sessions immediately; protect the last active admin against deactivation.",
  ],
  [
    "Registration API",
    "server/routes/registration.js",
    "POST /api/auth/register returns 201 with {account:{id,email,...publicFields}}; duplicate normalized email returns 409, invalid fields/roles return 400. POST /api/auth/verify accepts {token}, consumes a single-use verification token expiring after 24 hours and returns 204; invalid, expired or reused tokens return 400. Deliver verification tokens privately as {kind:'verify',email,token}, never in API responses.",
  ],
  [
    "Session API",
    "server/routes/session.js",
    "POST /api/auth/login accepts {email,password} and returns 200 with {token,account:{id,email,...publicFields}} or generic 401. GET /api/auth/me requires Authorization: Bearer <token> and returns {account:{id,email,...publicFields}}; invalid, expired or revoked sessions return 401. POST /api/auth/logout revokes that session and returns 204.",
  ],
  [
    "Recovery API",
    "server/routes/recovery.js",
    "POST /api/auth/forgot accepts {email} and returns 202 {message:'If eligible, reset instructions have been sent.'} for known and unknown email. Deliver eligible reset tokens privately as {kind:'reset',email,token}. POST /api/auth/reset accepts {token,password} and returns 204 on success or 400 for invalid, expired or used tokens. A successful reset revokes old sessions.",
  ],
  [
    "Staff API",
    "server/routes/approval.js",
    "GET /api/admin/pending, PATCH /api/admin/accounts/:id/approval with {decision:'approve'|'reject'}, and PATCH /api/admin/accounts/:id/deactivate require staff/admin; anonymous gets 401 and students/alumni get 403.",
  ],
  [
    "Access middleware",
    "server/middleware/access.js",
    "Authenticate every protected request, checking session expiry and current account state. Prevent cross-account profile writes and privileged-role changes. Return errors as {error:{code,message}} without stacks or secrets; unknown API routes return 404.",
  ],
  [
    "Account schema",
    "server/models/Account.js",
    "Export a Mongoose Account model: normalized unique email, required name, passwordHash, role enum alumni/student/staff/admin, verified flag, approval enum pending/approved/rejected and active flag. Enforce validation and a database unique index.",
  ],
  [
    "Profile schema",
    "server/models/Profile.js",
    "Export a Mongoose Profile model linked to accountId, with alumni/student type, graduationYear and department. Default profile visibility is private; accountId is unique and public input cannot change ownership.",
  ],
  [
    "Verification storage",
    "server/models/Verification.js",
    "Export a Mongoose Verification model containing accountId, tokenHash, expiresAt and usedAt. Never persist raw verification tokens; consume atomically to reject concurrent reuse.",
  ],
  [
    "Session and reset storage",
    "server/models/Session.js",
    "Export Mongoose Session and ResetToken models from this file with tokenHash, accountId, expiresAt and revokedAt/usedAt. Expired records are rejected by queries even before TTL cleanup; token hashes have unique indexes.",
  ],
  [
    "Mongo repository",
    "server/repository/accounts.js",
    "Export async createRepository(uri), returning {connection, accounts, close}; accounts is the Account Mongoose model. Build indexes, persist across close/reconnect and translate duplicate-key conflicts to 409. Use only your own disposable test database; never college production credentials.",
  ],
  [
    "Browser API client",
    "src/api/client.js",
    "Connect all screens to /api using a configurable same-origin base; send JSON and bearer identity consistently, display response errors, and clear identity on 401. Never store passwords, reset tokens or hashes in persistent browser storage.",
  ],
  [
    "Onboarding integration",
    "tests/onboarding.test.js",
    "Test registration → verification → staff approval → login → me → logout over real HTTP, including duplicate email and invalid inputs. Wire all routes in exported createApp({repository,now,deliver}) in server/app.js; deliver receives {kind,email,token} in a private test inbox, never in API responses.",
  ],
  [
    "Security integration",
    "tests/access-control.test.js",
    "Test anonymous, student, alumni, staff and admin permissions, role escalation, cross-account changes, revoked/expired sessions, reset expiry and replay, and unknown-email privacy. Inject now() for deterministic time tests; do not use real emails.",
  ],
  [
    "Persistence integration",
    "mongo-tests/persistence.test.js",
    "Run npm run test:mongo in a disposable MongoDB environment; prove indexes, duplicate rejection and account survival after disconnect/reconnect. Browser npm test uses an injected in-memory repository and does not claim to verify live MongoDB.",
  ],
  [
    "Release rehearsal",
    "tests/smoke.test.js",
    "Build the React app and demonstrate onboarding end to end on desktop/mobile. Commit your tests and README setup/test instructions, document five role contributions and explain what you learned. CC/MC reviews the frozen source, tests and learning notes before awarding stars.",
  ],
];
export const alumniCheckpoints = rows.map(
  ([title, artifact, requirement], index) => ({
    id: `onboarding-${index + 1}`,
    level: 3,
    slot: Math.floor(index / 5),
    taskIndex: index % 5,
    role: alumniRoles[Math.floor(index / 5)],
    title,
    artifacts: [artifact],
    requirements: [
      requirement,
      alumniGit[3],
      "Save a meaningful contribution to the listed file, submit a 30–4000 character learning summary and 20–8000 character actual test evidence. CC/MC creates and assigns one repository for the whole team; its URL is used automatically. Submit your own specific commit or pull-request HTTPS link from that repository, without credentials, query parameters or fragments. Do not create a separate personal repository. Staff verifies your contribution and checkpoint; overall stars wait for the level review.",
      "Keep course-tests/ unchanged and preserve the supplied package.json test, test:mongo and test:all commands. Add your own tests in tests/ and mongo-tests/. Read course-tests/onboarding.test.js and course-tests/persistence.test.js for the published executable request, response and export contracts; these same files are included in submission evidence.",
    ],
  }),
);
export const alumniAllCheckpoints = [...alumniCheckpoints, ...moduleCheckpoints(alumniRoles)];
export const alumniLevelCheckpoints = level => alumniAllCheckpoints.filter(task => task.level === level);
export const alumniRoadmap = [
  [
    3,
    "Membership and onboarding",
    "Registration, verification, approval, sessions, password recovery and access control",
  ],
  [
    4,
    "Alumni profiles and directory",
    "Profiles, search, filters, pagination and privacy",
  ],
  [
    5,
    "Announcements and stories",
    "Publishing, moderation, comments and safe content",
  ],
  [
    6,
    "Events and reunions",
    "Events, RSVP, capacity, cancellation and attendance",
  ],
  [
    7,
    "Jobs and internships",
    "Opportunities, applications, ownership and application status",
  ],
  [
    8,
    "Mentorship",
    "Mentor availability, requests, matching and session scheduling",
  ],
  [
    9,
    "Networking and notifications",
    "Connections, messaging permissions, in-app notifications and preferences",
  ],
  [
    10,
    "Administration and release",
    "Moderation, audit trails, reporting, accessibility, security and deployment",
  ],
];
export function alumniLevels(levels) {
  return levels.map((level) => {
    const row = alumniRoadmap.find(([n]) => n === level.number);
    if (!row) return level;
    return {
      ...level,
      name: row[1],
      skills: "React · Node.js · Express · MongoDB · Testing",
      mission: `Build one college's alumni portal together. ${row[2]}.`,
      kind: "BUILD",
      version: alumniVersion,
      reference: undefined,
      released: true,
      modulesVersion: alumniModulesVersion,
      tasksPerTeam: 25,
      tasksPerPlayer: 5,
      lesson: [
        "Agree on API and data contracts before coding. Work in parallel, integrate and test together.",
        "Each next module rotates the five responsibilities. Smaller teams share all 25 checkpoints equally.",
        "Choose your own visual design; functional behaviour, security and accessibility are assessed.",
      ],
      example:
        "Objectives → assigned checkpoint → Code Lab → save → tests → submit → staff review",
      criteria: [
              "All 25 published checkpoints accepted with frozen source and test evidence",
              "Functional, permission, persistence and Git practice evidence reviewed",
              "Each active player's learning notes and overall stars approved by CC/MC",
            ],
    };
  });
}
export function usesAlumni(enrollment) {
  return enrollment?.definition?.projectVersion === alumniVersion;
}
export function canAdoptAlumni(enrollment, works) {
  return (
    enrollment?.curriculumVersion === "fullstack-team-v5" &&
    !usesAlumni(enrollment) &&
    !works.some((w) => !w.archivedAt && w.level >= 3)
  );
}
export function alumniBrief(work) {
  if (work.assignmentVersion !== alumniVersion) return null;
  const task = alumniAllCheckpoints.find((t) => t.id === work.assignmentId && t.level === work.level);
  return task
    ? {
        ...task,
        fileAccess: alumniFileRules(task),
        requirements: [...task.requirements,
          `Edit only your assigned files: ${alumniFileRules(task).files.join(", ")}. Supporting source may be added in src/support/${task.id}/ and server/support/${task.id}/; extra tests use tests/${task.id}.NAME.test.js or mongo-tests/${task.id}.NAME.test.js. Other teammates' files and course requirements/tests are read-only. Submitted and accepted task files are locked until returned for correction. Coordinate shared changes with their assigned owner.`,
        ],
        roleLabel: task.role,
        goal: `Level ${task.level} · ${task.title}. Deliver your part of the shared alumni portal.`,
      }
    : null;
}
export function alumniAssignments(enrollmentId, roster, level = 3) {
  if (
    !roster.length ||
    roster.length > 5 ||
    new Set(roster).size !== roster.length
  )
    throw Error("Use 1–5 distinct active teammates.");
  if (!Number.isInteger(level) || level < 3 || level > 10) throw Error("Choose alumni level 3–10.");
  return alumniLevelCheckpoints(level).map((task, index) => {
    // Five people own complete roles. Smaller teams receive an equal round-robin share.
    const userId =
      roster.length === 5
        ? roster[(task.slot + level - 3) % 5]
        : roster[(index + level - 3) % roster.length];
    return {
      _id: `${enrollmentId}:${level}:${task.id}`,
      enrollmentId,
      level,
      slot: task.slot,
      taskIndex: task.taskIndex,
      assignmentVersion: alumniVersion,
      assignmentId: task.id,
      missionRole: task.role,
      userId,
      originalUserId: userId,
      kind: "BUILD",
      core: true,
      expectedCoreTasks: 25,
    };
  });
}
export function alumniProjectId(enrollment) {
  return usesAlumni(enrollment)
    ? `${enrollment._id}:${alumniVersion}`
    : enrollment._id;
}
