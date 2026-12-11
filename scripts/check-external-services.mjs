// Read-only Phase 17 inspection. Never send mail, run jobs, create media rooms,
// request OAuth grants, list learner records or modify provider configuration.
import nextEnv from "@next/env";
import { d05Status } from './programme-decision-status.mjs';
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { MongoClient } from "mongodb";
import nodemailer from "nodemailer";
import { recoveryMailStatus } from "../lib/recovery-mail.js";
import { mongoNetworkOptions } from "../lib/mongo-network.js";

nextEnv.loadEnvConfig(process.cwd(), false, { info() {}, error() {} });
const network = process.argv.includes("--network");
const present = (key) => Boolean(process.env[key]);
const keys = ["MONGODB_URI", "MASTER_MONGODB_URI", "TENANT_MONGODB_URI",
  "SESSION_SECRET", "APP_ORIGIN", "CMS_PUBLIC_ORIGIN", "SMTP_HOST", "SMTP_PORT",
  "SMTP_USER", "CMS_EMAIL_FROM", "SMTP_TENANT_ID", "SMTP_CLIENT_ID", "SMTP_CLIENT_SECRET",
  "CRON_SECRET", "LIVEKIT_URL", "LIVEKIT_API_KEY", "LIVEKIT_API_SECRET", "MONITOR_JOB_SECRET",
  "MONITOR_S3_BUCKET", "MONITOR_S3_REGION", "MONITOR_S3_ACCESS_KEY", "MONITOR_S3_SECRET_KEY",
  "GITHUB_CLIENT_ID", "GITHUB_CLIENT_SECRET", "GITHUB_CALLBACK_URL", "BLOB_READ_WRITE_TOKEN",
  "WEEK1_NOTIFICATION_WEBHOOK_URL", "WEEK1_NOTIFICATION_WEBHOOK_TOKEN", "WEEK1_COLLEGE_CONTACTS_JSON"];
// Errors can include credentials or payloads. Only allow bounded diagnostic codes.
function codes(error) {
  const found = new Set();
  function collect(e) {
    if (!e || found.size > 12) return;
    for (const value of [e.name, e.code])
      if (/^[A-Za-z0-9_]{1,70}$/.test(String(value || ""))) found.add(String(value));
    if (e.cause && e.cause !== e) collect(e.cause);
  }
  collect(error);
  for (const server of error.reason?.servers?.values() || []) collect(server.error);
  return [...found];
}
const result = {
  checkedAt: new Date().toISOString(), scope: "local effective production-mode environment; hosted secrets not inspected",
  networkRequested: network, readOnly: true, d05: d05Status,
  configuration: Object.fromEntries(keys.map((key) => [key, present(key) ? "present" : "missing"])),
  flags: { tenancy: process.env.TENANCY_ENABLED || "unset", demo: process.env.DEMO_MODE || "unset",
    recording: process.env.MONITOR_RECORDING_ENABLED === "true",
    sessionSecretMinimumLength: (process.env.SESSION_SECRET || "").length >= 32 },
  probes: {},
};
const mail = recoveryMailStatus();
result.mail = { ready: mail.ready, missing: mail.missing, mode: mail.mode };
result.storage = process.env.BLOB_READ_WRITE_TOKEN ? "configured Blob; privacy/access unverified" : "MongoDB fallback; Blob not required";
try {
  const contacts = JSON.parse(process.env.WEEK1_COLLEGE_CONTACTS_JSON || "{}");
  result.contacts = { validObject: !!contacts && typeof contacts === "object" && !Array.isArray(contacts),
    mappingsPresent: !!contacts && Object.keys(contacts).length > 0, authorizedRecipientsVerified: false };
} catch { result.contacts = { validObject: false, mappingsPresent: false, authorizedRecipientsVerified: false }; }

async function database(label, uri, dbName) {
  if (!uri) return { status: "missing" };
  let client;
  try {
    const parsed = new URL(uri);
    result.probes[label + "Target"] = { local: ["localhost", "127.0.0.1", "[::1]"].includes(parsed.hostname) };
    client = new MongoClient(uri, { ...mongoNetworkOptions(), serverSelectionTimeoutMS: 8000,
      maxPoolSize: 1, ...(dbName ? { dbName } : {}) });
    await client.connect();
    const db = client.db();
    await db.command({ ping: 1 });
    const hello = await db.admin().command({ hello: 1 });
    if (!hello.setName && hello.msg !== "isdbgrid") return { status: "transactions-unavailable" };
    const session = client.startSession();
    try {
      await session.withTransaction(async () => {
        // Native driver, read only: no Mongoose collection/index initialization.
        await db.collection(label === "registry" ? "platformsessions" : "users")
          .findOne({}, { session, projection: { _id: 1 }, maxTimeMS: 5000 });
      });
    } finally { await session.endSession(); }
    return { status: "passed", ping: true, transactionalRead: true };
  } catch (error) { return { status: "failed", codes: codes(error) }; }
  finally { await client?.close(); }
}
function origin(value) {
  try {
    const url = new URL(value);
    if (!/^https?:$/.test(url.protocol) || url.username || url.password || url.search || url.hash || url.pathname !== "/") return null;
    return url.origin;
  } catch { return null; }
}
async function health(value) {
  const base = origin(value);
  if (!base) return { status: "missing-or-invalid-origin" };
  try {
    const response = await fetch(base + "/api/health", { redirect: "manual", signal: AbortSignal.timeout(15000), cache: "no-store" });
    let body; try { body = await response.json(); } catch {}
    return { status: response.ok && body?.status === "ok" ? "passed" : "unverified", http: response.status,
      tenancy: typeof body?.tenancy === "boolean" ? body.tenancy : "unknown",
      noStore: (response.headers.get("cache-control") || "").includes("no-store"),
      meaning: "Health only; not deployed revision, authenticated workflow or provider acceptance" };
  } catch (error) { return { status: "failed", codes: codes(error) }; }
}
async function smtpTransport() {
  if (!present("SMTP_HOST") || !present("SMTP_PORT")) return { status: "missing" };
  const transport = nodemailer.createTransport({ host: process.env.SMTP_HOST, port: Number(process.env.SMTP_PORT),
    secure: Number(process.env.SMTP_PORT) === 465, requireTLS: true,
    tls: { rejectUnauthorized: true, minVersion: "TLSv1.2" }, logger: false, debug: false,
    connectionTimeout: 8000, greetingTimeout: 8000, socketTimeout: 10000 });
  try {
    await transport.verify();
    return { status: "passed", meaning: "SMTP/TLS handshake only; no authentication or email delivery attempted" };
  } catch (error) { return { status: "failed", codes: codes(error) }; }
  finally { transport.close(); }
}
async function mappedTenants() {
  let client;
  try {
    const uri = process.env.MASTER_MONGODB_URI || process.env.MONGODB_URI;
    if (!uri) return { status: "missing-registry" };
    const masterName = process.env.MASTER_DB_NAME || "jungle_platform";
    client = new MongoClient(uri, { ...mongoNetworkOptions(), dbName: masterName,
      maxPoolSize: 1, serverSelectionTimeoutMS: 8000 });
    await client.connect();
    const mappings = await client.db().collection("colleges").find({ status: "ACTIVE" },
      { projection: { _id: 0, dbName: 1, connectionProfile: 1 }, maxTimeMS: 5000 }).limit(101).toArray();
    if (mappings.length > 100) return { status: "requires-batched-inspection", limit: 100 };
    const outcomes = [];
    for (const mapping of mappings) {
      if (!mapping.dbName || ["admin", "local", "config", masterName].includes(mapping.dbName)) {
        outcomes.push({ status: "invalid-or-reserved-mapping" });
        continue;
      }
      const target = mapping.connectionProfile === "LEGACY" ? process.env.MONGODB_URI
        : process.env.TENANT_MONGODB_URI || process.env.MONGODB_URI;
      outcomes.push(await database("mappedTenant", target, mapping.dbName));
    }
    return { status: outcomes.length ? outcomes.every(x => x.status === "passed") ? "passed" : "failed" : "no-active-mappings",
      activeMappings: outcomes.length, passed: outcomes.filter(x => x.status === "passed").length,
      failures: outcomes.filter(x => x.status !== "passed") };
  } catch (error) { return { status: "failed", codes: codes(error) }; }
  finally { await client?.close(); }
}
if (network) {
  const checks = [
    ["applicationDatabase", () => database("application", process.env.MONGODB_URI)],
    ["registryDatabase", () => database("registry", process.env.MASTER_MONGODB_URI || process.env.MONGODB_URI, process.env.MASTER_DB_NAME || "jungle_platform")],
    ["tenantDatabase", () => process.env.TENANT_MONGODB_URI ? database("tenant", process.env.TENANT_MONGODB_URI) : Promise.resolve({ status: "inherits-MONGODB_URI", activeMappingsCheckedSeparately: true })],
    ["applicationHealth", () => health(process.env.APP_ORIGIN)],
    ["publicRecoveryOriginHealth", () => health(process.env.CMS_PUBLIC_ORIGIN)],
    ["smtpTls", smtpTransport],
    ["activeTenantMappings", mappedTenants],
  ];
  const outcomes = await Promise.allSettled(checks.map(async ([key, run]) => { result.probes[key] = await run(); }));
  if (outcomes.some((item) => item.status === "rejected")) throw Error("Inspection harness failed; no provider mutation attempted.");
}
const directory = resolve("tmp");
await mkdir(directory, { recursive: true });
await writeFile(resolve(directory, "phase-seventeen-services.json"), JSON.stringify(result, null, 2) + "\n");
console.log(JSON.stringify(result, null, 2));
