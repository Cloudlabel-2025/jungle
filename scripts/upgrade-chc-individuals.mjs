import mongoose from "mongoose";
if (
  process.argv.includes("--apply") &&
  !process.argv.includes("--deployment-ready")
)
  throw Error(
    "Deploy the shared-project curriculum code first. Then preview again and apply with --deployment-ready.",
  );
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { mongoNetworkOptions } from "../lib/mongo-network.js";
import { upgradeIndividualFoundations } from "../lib/academy-individual-upgrade.js";
import { teamFoundationVersion as learningVersion } from "../lib/academy-foundation.js";
const apply = process.argv.includes("--apply"),
  restartLevelOne = process.argv.includes("--restart-level-one"),
  planPath = resolve(
    restartLevelOne
      ? ".data/chc-foundation-restart-plan.json"
      : ".data/chc-individual-upgrade-plan.json",
  ),
  clients = [];
try {
  const master = new mongoose.mongo.MongoClient(
    process.env.MASTER_MONGODB_URI || process.env.MONGODB_URI,
    {
      ...mongoNetworkOptions(),
      maxPoolSize: 1,
      serverSelectionTimeoutMS: 10000,
    },
  );
  clients.push(master);
  await master.connect();
  const colleges = await master
    .db(process.env.MASTER_DB_NAME || "jungle_platform")
    .collection("colleges")
    .find(
      { slug: "chc", status: "ACTIVE" },
      {
        projection: {
          _id: 1,
          name: 1,
          slug: 1,
          dbName: 1,
          connectionProfile: 1,
        },
      },
    )
    .toArray();
  if (colleges.length !== 1)
    throw Error("Exactly one active CHC college is required.");
  const college = colleges[0],
    client = new mongoose.mongo.MongoClient(
      college.connectionProfile === "LEGACY"
        ? process.env.MONGODB_URI
        : process.env.TENANT_MONGODB_URI || process.env.MONGODB_URI,
      {
        ...mongoNetworkOptions(),
        maxPoolSize: 2,
        serverSelectionTimeoutMS: 10000,
      },
    );
  clients.push(client);
  await client.connect();
  const db = client.db(college.dbName);
  if (!apply) {
    const enrollments = await db
        .collection("academyenrollments")
        .find({})
        .toArray(),
      plans = [];
    for (const enrollment of enrollments)
      plans.push(
        await upgradeIndividualFoundations(db, {
          teamId: enrollment.teamId,
          restartLevelOne,
        }),
      );
    const plan = {
      collegeId: college._id,
      slug: college.slug,
      dbName: college.dbName,
      createdAt: new Date(),
      plans,
    };
    await mkdir(resolve(".data"), { recursive: true });
    await writeFile(planPath, JSON.stringify(plan, null, 2));
    console.log(
      JSON.stringify(
        { mode: "PREVIEW", college: college.name, plans },
        null,
        2,
      ),
    );
  } else {
    const plan = JSON.parse(await readFile(planPath, "utf8"));
    if (
      plan.collegeId !== college._id ||
      plan.slug !== "chc" ||
      plan.dbName !== college.dbName
    )
      throw Error("The reviewed plan does not match CHC.");
    const results = [];
    for (const item of plan.plans) {
      if (Boolean(item.restartLevelOne) !== restartLevelOne)
        throw Error(
          "The restart setting does not match the reviewed plan. Preview again.",
        );
      if (item.curriculumVersion !== learningVersion)
        throw Error(
          "This plan belongs to an older curriculum. Create a fresh preview before applying.",
        );
      if (item.alreadyUpgraded) {
        results.push(item);
        continue;
      }
      const session = client.startSession();
      let result;
      try {
        await session.withTransaction(
          async () => {
            result = await upgradeIndividualFoundations(
              db,
              {
                teamId: item.teamId,
                apply: true,
                planToken: item.planToken,
                actorId: "owner-authorized-chc-upgrade",
                restartLevelOne,
              },
              session,
            );
          },
          {
            readConcern: { level: "snapshot" },
            writeConcern: { w: "majority" },
          },
        );
        results.push(result);
      } finally {
        await session.endSession();
      }
    }
    console.log(
      JSON.stringify(
        { mode: "APPLIED", college: college.name, results },
        null,
        2,
      ),
    );
  }
} catch (error) {
  console.error(
    /^Mongo/.test(error.name)
      ? `${error.name}: CHC upgrade failed (${error.code || "connection"})`
      : error.message,
  );
  process.exitCode = 1;
} finally {
  await Promise.all(clients.map((client) => client.close()));
}
