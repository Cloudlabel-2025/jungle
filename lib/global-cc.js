import { createHash, randomUUID } from "node:crypto";
import {
  platformModels,
  requirePlatformAdmin,
  authenticatePlatform,
} from "./platform-auth.js";
import {
  contextForCollege,
  registryModels,
  collegeError,
} from "./college-registry.js";
import { checkPassword } from "./password.js";
const fail = (text, status = 409) => {
  throw collegeError(text, status);
};

// Copies a proven legacy identity once. Matching email addresses are never merged.
export async function linkLegacyCC(context, user, { email } = {}) {
  if (user.role !== "CENTRE_COMMAND" || user.globalCCSeat)
    fail("An existing CC account is required.", 403);
  const { PlatformAdmin } = await platformModels();
  await PlatformAdmin.init();
  let admin = user.globalCCId
    ? await PlatformAdmin.findById(user.globalCCId).lean()
    : await PlatformAdmin.findOne({
        "legacySource.collegeId": context.college._id,
        "legacySource.userId": user._id,
      }).lean();
  if (!admin) {
    const credential = await context.models.Credential.findById(
      user._id,
    ).lean();
    if (!credential?.passwordHash)
      fail("This CC needs a password before migration.");
    const address = (email || user.email || "").trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address))
      fail("This CC needs a valid CMS email.");
    if (await PlatformAdmin.exists({ email: address }))
      fail(
        `CC email ${address} is already used in CMS. Resolve this identity in the CC migration report.`,
      );
    const id = `cc_${createHash("sha256")
      .update(JSON.stringify([context.college._id, user._id]))
      .digest("hex")
      .slice(0, 32)}`;
    try {
      admin = (
        await PlatformAdmin.create({
          _id: id,
          name: user.name,
          email: address,
          passwordHash: credential.passwordHash,
          active: user.active !== false,
          mustChangePassword: credential.mustChangePassword !== false,
          legacySource: { collegeId: context.college._id, userId: user._id },
        })
      ).toObject();
    } catch (error) {
      if (error.code === 11000) {
        admin = await PlatformAdmin.findById(id).lean();
        if (!admin)
          fail("This CC identity conflicts with another CMS account.");
      } else throw error;
    }
    const { PlatformAudit } = await registryModels();
    await PlatformAudit.create({
      _id: randomUUID(),
      actor: id,
      collegeId: context.college._id,
      action: "CC_GLOBAL_ACCESS_MIGRATED",
      detail: { userId: user._id, state: "COMPLETED" },
    });
  }
  await context.models.User.updateOne(
    { _id: user._id, role: "CENTRE_COMMAND" },
    { $set: { globalCCId: admin._id } },
  );
  return admin;
}
export async function authenticateLegacyCC(context, user, password) {
  const { PlatformAdmin } = await platformModels();
  const linked = user.globalCCId
    ? await PlatformAdmin.findById(user.globalCCId).lean()
    : await PlatformAdmin.findOne({
        "legacySource.collegeId": context.college._id,
        "legacySource.userId": user._id,
      }).lean();
  if (linked) {
    const admin = await authenticatePlatform(linked.email, password);
    if (user.globalCCId !== admin._id)
      await context.models.User.updateOne({_id:user._id,role:"CENTRE_COMMAND"},{$set:{globalCCId:admin._id}});
    return admin;
  }
  const credential = await context.models.Credential.findById(user._id).lean();
  if (
    user.active === false ||
    !credential ||
    credential.lockedUntil > new Date()
  )
    fail("Invalid credentials or account temporarily locked.", 401);
  if (!(await checkPassword(password, credential.passwordHash))) {
    const attempt = await context.models.Credential.findOneAndUpdate(
      { _id: user._id },
      { $inc: { failures: 1 } },
      { new: true },
    );
    if (attempt.failures >= 5)
      await context.models.Credential.updateOne(
        { _id: user._id },
        {
          $set: { failures: 0, lockedUntil: new Date(Date.now() + 15 * 60000) },
        },
      );
    fail("Invalid credentials or account temporarily locked.", 401);
  }
  const admin = await linkLegacyCC(context, user);
  return authenticatePlatform(admin.email, password);
}
export async function globalCCWorkspace(adminId, collegeId, cohortId) {
  const admin = await requirePlatformAdmin(adminId);
  const context = await contextForCollege(
    { _id: collegeId },
    { administrative: true },
  );
  if (context.college.status !== "ACTIVE")
    fail(
      "Restore this college to active before opening its CC workspace.",
      403,
    );
  const cohort = await context.models.Cohort.findById(cohortId).lean();
  if (!cohort) fail("Cohort not found in this college.", 404);
  // A membership has no credentials. Per-cohort IDs keep simultaneous tabs independent.
  const source =
    admin.legacySource?.collegeId === collegeId
      ? await context.models.User.findOne({
          _id: admin.legacySource.userId,
          role: "CENTRE_COMMAND",
          globalCCId: admin._id,
          cohortId,
        }).lean()
      : null;
  const id =
    source?._id ||
    `cmscc:${createHash("sha256")
      .update(JSON.stringify([admin._id, collegeId, cohortId]))
      .digest("hex")
      .slice(0, 32)}`;
  let membership=source||await context.models.User.findById(id).lean();
  const expectedEmail=`${id.slice(6)}@cms-memberships.invalid`;
  const current=membership&&membership.name===admin.name&&membership.role==="CENTRE_COMMAND"&&membership.cohortId===cohortId&&membership.active!==false&&membership.globalCCId===admin._id&&membership.permissions===undefined&&(source||(membership.globalCCSeat===true&&membership.email===expectedEmail));
  if(!current)membership = await context.models.User.findOneAndUpdate(
    { _id: id },
    {
      $set: {
        name: admin.name,
        role: "CENTRE_COMMAND",
        cohortId,
        active: true,
        globalCCId: admin._id,
        ...(!source
          ? {
              globalCCSeat: true,
              email: `${id.slice(6)}@cms-memberships.invalid`,
            }
          : {}),
      },
      $unset: { permissions: 1 },
      $setOnInsert: { rewardVersion: 2 },
    },
    { upsert: true, new: true, runValidators: true },
  ).lean();
  return {
    ...context,
    globalCC: {
      adminId: admin._id,
      adminName: admin.name,
      adminEmail: admin.email,
      collegeId,
      cohortId,
      cohortName: cohort.name,
    },
    globalCCUser: { ...membership, globalCC: true, mustChangePassword: false },
  };
}
export async function globalCCWorkspaceOptions(adminId, collegeId) {
  await requirePlatformAdmin(adminId);
  const context = await contextForCollege(
    { _id: collegeId },
    { administrative: true, includeInactive: true },
  );
  return {
    college:{id:context.college._id,name:context.college.name,status:context.college.status},
    cohorts: (
      await context.models.Cohort.find()
        .select("_id name")
        .sort({ _id: 1 })
        .lean()
    ).map((c) => ({ id: c._id, name: c.name })),
  };
}
export async function globalCCMigration({
  apply = false,
  emailOverrides = {},
} = {}) {
  if (!emailOverrides || typeof emailOverrides !== "object" || Array.isArray(emailOverrides) || Object.values(emailOverrides).some(value => typeof value !== "string"))
    fail("CC email overrides must map college:user IDs to email strings.",400);
  const { College } = await registryModels(),
    { PlatformAdmin } = await platformModels();
  const report = [];
  for (const college of await College.find({
    status: { $in: ["ACTIVE", "SUSPENDED", "MAINTENANCE", "ARCHIVED","INACTIVE"] },
  })
    .select("_id name")
    .lean()) {
    const context = await contextForCollege(
      { _id: college._id },
      { administrative: true,includeInactive:true },
    );
    for (const user of await context.models.User.find({
      role: "CENTRE_COMMAND",
      globalCCSeat: { $ne: true },
    }).lean()) {
      const key = `${college._id}:${user._id}`,
        email = (emailOverrides[key] || user.email || "").trim().toLowerCase();
      const existing = user.globalCCId
        ? await PlatformAdmin.findById(user.globalCCId).lean()
        : await PlatformAdmin.findOne({
            "legacySource.collegeId": college._id,
            "legacySource.userId": user._id,
          }).lean();
      const conflict = !existing && (await PlatformAdmin.exists({ email }));
      const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
      const credential = !existing && await context.models.Credential.findById(user._id).lean();
      report.push({
        key,
        collegeId: college._id,
        userId: user._id,
        college: college.name,
        name: user.name,
        email,
        active: user.active !== false,
        status: existing ? "LINKED" : !validEmail ? "INVALID_EMAIL" : !credential?.passwordHash ? "NO_CREDENTIAL" : conflict ? "EMAIL_CONFLICT" : "READY",
      });
    }
  }
  const duplicates = report.filter(
    (row) =>
      row.status === "READY" &&
      report.filter((r) => r.email === row.email && r.status === "READY")
        .length > 1,
  );
  duplicates.forEach((row) => (row.status = "EMAIL_CONFLICT"));
  if (apply && report.some((row) => !["READY", "LINKED"].includes(row.status)))
    fail(
      "Resolve the CC email or credential problems shown in the dry-run report before applying migration.",
    );
  if (apply)
    for (const row of report.filter((r) => ["READY", "LINKED"].includes(r.status))) {
      const context = await contextForCollege(
        { _id: row.collegeId },
      { administrative: true,includeInactive:true },
      );
      const user = await context.models.User.findById(row.userId).lean();
      await linkLegacyCC(context, user, { email: row.email });
      if (row.status === "READY") row.status = "MIGRATED";
    }
  return { apply, accounts: report };
}
