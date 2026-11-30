import mongoose from "mongoose";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { mongoNetworkOptions } from "../lib/mongo-network.js";
import { upgradeAcademyFoundations } from "../lib/academy-upgrade.js";
const apply = process.argv.includes("--apply"),
  planPath = resolve(".data/chc-foundation-upgrade-plan.json"),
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
        await upgradeAcademyFoundations(db, { teamId: enrollment.teamId }),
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
      if (item.alreadyUpgraded) {
        results.push(item);
        continue;
      }
      const session = client.startSession();
      let result;
      try {
        await session.withTransaction(
          async () => {
            result = await upgradeAcademyFoundations(
              db,
              {
                teamId: item.teamId,
                apply: true,
                planToken: item.planToken,
                actorId: "owner-authorized-chc-upgrade",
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
