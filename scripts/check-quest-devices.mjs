// Disposable fixture only. Never imports .env.local or uses live cohort records.
process.env.TENANCY_ENABLED = "false";
import assert from "node:assert/strict";
import { randomUUID, createHash } from "node:crypto";
import { spawn } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import mongoose from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { models } from "../lib/db.js";
import { pilotFixture } from "../tests/academy-fixture.mjs";
import { fixtureConfig } from "../tests/day-one-fixture.mjs";
import { initialDays } from "../lib/week-one-rules.js";
import { SCHEDULED_BASELINE_POLICY } from "../lib/day-one-policy.js";
import { hashPassword } from "../lib/password.js";
import { day } from "../lib/pilot-calendar.js";
import { qaChrome } from "./qa-chrome.mjs";
import {defaultAvatar} from "../lib/avatar.js";

const executable =
  process.argv.slice(2).find(value=>!value.startsWith('--')) || "C:/Program Files/Google/Chrome/Application/chrome.exe";
const evidence = resolve(process.argv.find(value=>value.startsWith('--evidence='))?.slice(11)||".data/phase-sixteen-qa");
await mkdir(evidence, { recursive: true });
const replica = await MongoMemoryReplSet.create({
  binary: { version: "7.0.24" },
  replSet: { count: 1 },
});
let server,
  log = "",
  browserA,
  browserB,
  checks = 0;
const base = "http://localhost:3196",
  password = "Synthetic-device-check-123",
  results = {
    syntheticOnly: true,
    emulatedDevices: true,
    physicalDeviceSignoff: false,
  };
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(page, expression, label, timeout = 35000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    try {
      if (await page.evaluate(expression)) {
        checks++;
        return Date.now() - start;
      }
    } catch {}
    if(page.errors.length){await page.screenshot(resolve(evidence,"runtime-error.png"));throw new Error(`Browser runtime error: ${page.errors[0]}`);}
    await pause(100);
  }
  await page.screenshot(resolve(evidence,"timeout.png"));
  throw new Error(`${label}: ${JSON.stringify(await page.evaluate("({visibility:document.visibilityState,online:navigator.onLine,status:[...document.querySelectorAll('[role=status]')].map(n=>n.innerText),body:document.body.innerText.slice(0,500)})"))}; browser errors ${JSON.stringify(page.errors)}`);
}
const fingerprint = (rows) =>
  createHash("sha256").update(JSON.stringify(rows)).digest("hex");
try {
  Object.assign(process.env, {
    MONGODB_URI: replica.getUri(
      `quest_devices_${randomUUID().replaceAll("-", "")}`,
    ),
    TENANCY_ENABLED: "false",
    SESSION_SECRET: "synthetic-device-sessions-at-least-32-characters",
    DEMO_MODE: "false",
  });
  const fixture = await pilotFixture(1),
    { cc, mc, gamers, cohortId } = fixture;
  const now = new Date(),
    date = day(now, { timeZone: "Asia/Kolkata" }),
    group = {
      id: "device-group",
      name: "Device classroom",
      members: gamers.map((g) => g._id),
      commanderId: mc._id,
    };
  const config = {
    ...fixtureConfig(),
    version: 1,
    baselinePolicy: SCHEDULED_BASELINE_POLICY,
    day: date,
    officialStart: new Date(+now - 2 * 3600000).toISOString(),
    closingCutoff: new Date(+now + 3600000).toISOString(),
  };
  await models.User.updateMany({}, { $set: { rewardVersion: 2 } });
  await models.User.updateMany({role:"GAMER"},{$set:{avatar:defaultAvatar(),avatarVersion:1}});
  const passwordHash = await hashPassword(password);
  for (const user of [cc, mc, ...gamers])
    await models.Credential.create({
      _id: user._id,
      passwordHash,
      mustChangePassword: false,
    });
  await models.WeekOneProgram.updateOne(
    { _id: cohortId },
    { $set: { "data.progressionMode": "SCHEDULED", "data.groups": [group] } },
  );
  const days = initialDays();
  days[0] = {
    ...days[0],
    state: "OPEN",
    content: config,
    openedAt: config.officialStart,
    scheduledEnd: config.closingCutoff,
  };
  await models.WeekOneRelease.create({ _id: cohortId, revision: 1, days });
  await models.DayOneSetup.create({
    _id: cohortId,
    revision: 1,
    released: config,
  });
  for (const gamer of gamers)
    await models.DayOneRecord.create({
      _id: `baseline:${gamer._id}`,
      cohortId,
      userId: gamer._id,
      version: 1,
      data: {
        config,
        submissions: [
          {
            id: `baseline-${gamer._id}`,
            url: "https://example.invalid/baseline",
            at: config.officialStart,
          },
        ],
        questSeal: { revision: `baseline-${gamer._id}` },
        verification: {
          revision: `baseline-${gamer._id}`,
          status: "VERIFIED",
          actorId: cc._id,
        },
        startedAt: config.officialStart,
        deadline: new Date(+now - 3600000).toISOString(),
        ledger: [],
        assessment: { total: 0, max: 33 },
      },
    });
  await models.QuestWeek.create({
    _id: "device-week",
    cohortId,
    week: 1,
    state: "OPEN",
    version: 0,
    data: {
      policy: "scheduled-quest-v1",
      groups: [group],
      reference: { kind: "TEMPORARY_GROUPS" },
      calendar: {
        timeZone: "Asia/Kolkata",
        startMinute: 0,
        weekdays: [0, 1, 2, 3, 4, 5, 6],
        holidays: [],
      },
      from: date,
      to: date,
    },
  });
  await models.QuestQuestion.create({
    _id: "device-question",
    cohortId,
    week: 1,
    gamerId: gamers[0]._id,
    groupId: group.id,
    entryKind: "COMPETITION",
    slot: 1,
    requestId: "device-question-request",
    payloadHash: "fixture",
    createdAt: now,
    version: 0,
    data: {
      text: "PRIVATE_UNSELECTED_DEVICE_QUESTION: Why does this implementation behave differently?",
      judgements: [],
      replies: [],
    },
  });
  const guest = {
    _id: "device-lecturer",
    name: "Device Lecturer",
    email: "lecturer@devices.invalid",
    role: "DISCUSSION_ONLY",
    cohortId,
    rewardVersion: 2,
    permissions: [],
  };
  await models.User.create(guest);
  await models.Credential.create({
    _id: guest._id,
    passwordHash,
    mustChangePassword: false,
  });
  await models.DiscussionGrant.create({
    _id: "device-grant",
    cohortId,
    userId: guest._id,
    week: 1,
    groupId: group.id,
    active: true,
    version: 1,
  });
  const env = {
    ...process.env,
    APP_ORIGIN: base,
    MASTER_MONGODB_URI: process.env.MONGODB_URI,
    TENANT_MONGODB_URI: process.env.MONGODB_URI,
    BLOB_READ_WRITE_TOKEN: "",
    WEEK1_NOTIFICATION_WEBHOOK_URL: "",
    WEEK1_NOTIFICATION_WEBHOOK_TOKEN: "",
    WEEK1_COLLEGE_CONTACTS_JSON: "{}",
    CRON_SECRET: "",
  };
  server = spawn(
    process.execPath,
    [
      "node_modules/next/dist/bin/next",
      "start",
      "--hostname",
      "127.0.0.1",
      "-p",
      "3196",
    ],
    { env, windowsHide: true },
  );
  server.stdout.on("data", (b) => (log += b));
  server.stderr.on("data", (b) => (log += b));
  let ready = false;
  for (let n = 0; n < 100; n++) {
    try {
      if ((await fetch(`${base}/api/health`)).ok) {
        ready = true;
        break;
      }
    } catch {}
    await pause(200);
  }
  assert.ok(ready, "Fixture application did not start.");
  async function request(path, { cookie, body } = {}) {
    const response = await fetch(base + path, {
      method: body ? "POST" : "GET",
      headers: {
        ...(cookie ? { Cookie: cookie } : {}),
        ...(body ? { "Content-Type": "application/json", Origin: base } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const data = await response.json();
    assert.ok(response.ok, `${path}: ${data.error || response.status}`);
    checks++;
    return { response, data };
  }
  async function signIn(user) {
    const { response } = await request("/api/auth/login", {
      body: { email: user.email, password },
    });
    return response.headers
      .getSetCookie()
      .map((v) => v.split(";")[0])
      .join("; ");
  }
  const [cookieA, cookieB, cookieMC, cookieGuest] = await Promise.all([
    signIn(gamers[0]),
    signIn(gamers[1]),
    signIn(mc),
    signIn(guest),
  ]);
  async function authenticate(page, cookie, path) {
    const value = cookie.match(/codewild_session=([^;]+)/)[1];
    await page.command("Network.setCookie", {
      name: "codewild_session",
      value,
      url: base,
      httpOnly: true,
      sameSite: "Lax",
      secure: false,
    });
    await page.navigate(base + path);
  }
  browserA = await qaChrome({
    executable,
    profile: resolve(evidence, `profile-a-${randomUUID()}`),
  });
  browserB = await qaChrome({
    executable,
    profile: resolve(evidence, `profile-b-${randomUUID()}`),
  });
  const a = await browserA.page({ width: 390, height: 844 }),
    b = await browserB.page({ width: 844, height: 390 });
  await Promise.all([
    authenticate(a, cookieA, "/gamer/question-quest"),
    authenticate(b, cookieB, "/gamer/question-quest"),
  ]);
  assert.equal(await a.evaluate("document.visibilityState"),"visible","Phone client must be foreground");
  assert.equal(await b.evaluate("document.visibilityState"),"visible","Landscape client must be foreground");
  await until(
    a,
    `!!document.querySelector('[aria-label="Private Question Quest"]') && !document.querySelector('[aria-label="Private Question Quest"]').closest('.live-private-region').hidden`,
    "Portrait learner Quest",
  );
  await until(
    b,
    `!!document.querySelector('[aria-label="Private Question Quest"]') && !document.querySelector('[aria-label="Private Question Quest"]').closest('.live-private-region').hidden`,
    "Landscape learner Quest",
  );
  assert.equal(
    await a.evaluate(
      "getComputedStyle(document.querySelector('.landscape-required')).display",
    ),
    "none",
  );
  checks++;
  assert.equal(
    await b.evaluate(
      "document.body.innerText.includes('PRIVATE_UNSELECTED_DEVICE_QUESTION')",
    ),
    false,
  );
  checks++;
  for (const page of [a, b])
    await until(page, "!document.querySelector('.game-entry-loader')", "Workspace loader closed");
  await a.screenshot(resolve(evidence, "learner-portrait.png"));
  await b.screenshot(resolve(evidence, "learner-landscape.png"));
  const preservation = async () =>
    fingerprint(
      await Promise.all([
        models.WeekOneProgram.find().sort({ _id: 1 }).lean(),
        models.Team.find().sort({ _id: 1 }).lean(),
        models.DayOneRecord.find().sort({ _id: 1 }).lean(),
      ]),
    );
  const before = await preservation();
  for(const page of [a,b])await page.evaluate(`document.querySelector('[aria-label="Weekly individual standings"]').scrollIntoView({block:'center'})`);
  const start = Date.now();
  await request("/api/question-quest", {
    cookie: cookieMC,
    body: {
      action: "judge",
      week: 1,
      id: "device-question",
      version: 0,
      grade: "STRONG",
      sincere: true,
      reason: "Synthetic on-device human judgement evidence.",
    },
  });
  const latencies = await Promise.all(
    [a, b].map((page) =>
      until(
        page,
        `(()=>{const n=document.querySelector('[aria-label="Weekly individual standings"]');if(!n)return false;const r=n.getBoundingClientRect();return r.height>0&&r.bottom>0&&r.top<innerHeight&&n.innerText.includes('20')})()`,
        "Cross-client standings",
        12000,
      ).then(() => Date.now() - start),
    ),
  );
  results.foregroundVisibilityMs = latencies;
  assert.ok(
    latencies.every((ms) => ms <= 6000),
    `Foreground target exceeded: ${latencies.join(",")}`,
  );
  checks++;
  await a.command("Emulation.setDeviceMetricsOverride", {
    width: 320,
    height: 740,
    mobile: true,
    deviceScaleFactor: 1,
  });
  await pause(200);
  const dimensions = await a.evaluate(
    "({width:innerWidth,scroll:document.documentElement.scrollWidth})",
  );
  assert.ok(
    dimensions.scroll <= dimensions.width + 2,
    `Portrait page overflow ${JSON.stringify(dimensions)}`,
  );
  checks++;
  const headerWidth = await a.evaluate(
    "(()=>{const n=document.querySelector('.player-topbar');return {width:n.clientWidth,scroll:n.scrollWidth}})()",
  );
  assert.ok(headerWidth.scroll <= headerWidth.width + 2, "Narrow player header must fit");
  assert.ok(await a.evaluate("(()=>{const a=document.querySelector('.player-topbar .breadcrumbs').getBoundingClientRect(),b=document.querySelector('.player-topbar .topbar-right').getBoundingClientRect();return b.top>=a.bottom})()"), "Header controls must not overlap player identity");
  checks++;
  await a.screenshot(resolve(evidence, "learner-narrow.png"));
  let browserPosts = 0;
  a.listen((event) => {
    if (
      event.method === "Network.requestWillBeSent" &&
      event.params.request.method === "POST"
    )
      browserPosts++;
  });
  await a.evaluate(
    `document.querySelector('[aria-label="Private Question Quest"] form textarea').focus()`,
  );
  await a.command("Input.insertText", {
    text: "Unsent private draft retained while reconnecting.",
  });
  const questionCount = await models.QuestQuestion.countDocuments();
  await a.command("Network.emulateNetworkConditions", {
    offline: true,
    latency: 0,
    downloadThroughput: 0,
    uploadThroughput: 0,
  });
  await until(
    a,
    `[...document.querySelectorAll('.quest-panel .live-private-region')].every(n=>n.hidden)`,
    "Offline private masking",
  );
  await a.command("Network.emulateNetworkConditions", {
    offline: false,
    latency: 0,
    downloadThroughput: -1,
    uploadThroughput: -1,
  });
  await until(
    a,
    `!!document.querySelector('[aria-label="Private Question Quest"]')&&!document.querySelector('[aria-label="Private Question Quest"]').closest('.live-private-region').hidden`,
    "Reconnect authorization",
  );
  assert.equal(
    await a.evaluate(
      `document.querySelector('[aria-label="Private Question Quest"] form textarea').value`,
    ),
    "Unsent private draft retained while reconnecting.",
  );
  assert.equal(browserPosts, 0);
  assert.equal(await models.QuestQuestion.countDocuments(), questionCount);
  checks += 3;
  const manifest = await (await fetch(base + "/manifest.webmanifest")).json();
  assert.equal(manifest.orientation, "any");
  checks++;
  for (const path of ["/api/question-quest", "/api/group-discussion"]) {
    const { response } = await request(path, { cookie: cookieA });
    assert.match(response.headers.get("cache-control"), /no-store/);
    checks++;
  }
  assert.deepEqual(await a.evaluate("caches.keys()"), []);
  assert.equal(
    await a.evaluate(
      "navigator.serviceWorker.getRegistrations().then(r=>r.length)",
    ),
    0,
  );
  checks += 2;
  const lecturer = await browserA.page({ width: 390, height: 844 });
  await authenticate(lecturer, cookieGuest, "/discussion/dashboard");
  await until(
    lecturer,
    `!!document.querySelector('[aria-label="Assigned group rooms"]')`,
    "Lecturer portrait rooms",
  );
  await until(lecturer,`!!document.querySelector('.chat-compose')&&!document.querySelector('.chat-compose').closest('.live-private-region').hidden`,"Lecturer authorized message view");
  assert.equal(
    await lecturer.evaluate(
      "getComputedStyle(document.querySelector('.landscape-required')).display",
    ),
    "none",
  );
  checks++;
  await lecturer.screenshot(resolve(evidence, "lecturer-portrait.png"));
  await models.DiscussionGrant.updateOne(
    { _id: "device-grant" },
    { $set: { active: false }, $inc: { version: 1 } },
  );
  await until(
    lecturer,
    `!document.querySelector('.chat-compose') || !!document.querySelector('.chat-compose')?.closest('.live-private-region')?.hidden`,
    "Lecturer revocation masking",
    14000,
  );
  await a.command("Page.bringToFront");
  await a.navigate(base+"/gamer/question-quest?return-check=1");
  await until(a,`!!document.querySelector('[aria-label="Private Question Quest"]')&&!document.querySelector('[aria-label="Private Question Quest"]').closest('.live-private-region').hidden`,"Page ready before history check");
  const history=await a.command("Page.getNavigationHistory");
  const previousQuest=history.entries.find(entry=>entry.url===base+"/gamer/question-quest");
  assert.ok(previousQuest,"Original focused view must have a history entry");
  const tab = await browserA.page({
    width: 390,
    height: 844,
    context: a.context,
  });
  await tab.navigate(base + "/gamer/question-quest");
  await until(
    tab,
    `!!document.querySelector('[aria-label="Private Question Quest"]')`,
    "Second tab",
  );
  // Use the application's fetch wrapper via its actual sign-out control so logout broadcasts too.
  const logoutStarted=Date.now();
  await tab.evaluate(
    `document.querySelector('.nav-logout').click()`,
  );
  await until(
    tab,
    `!document.querySelector('[aria-label="Private Question Quest"]')`,
    "Logged-out tab privacy",
    16000,
  );
  await until(
    a,
    `!document.querySelector('[aria-label="Private Question Quest"]')`,
    "Other tab privacy",
    16000,
  );
  results.crossTabLogoutMs=Date.now()-logoutStarted;
  await a.command("Page.bringToFront");
  await a.command("Page.navigateToHistoryEntry",{entryId:previousQuest.id});
  await a.evaluate("new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))");
  await until(a,`location.pathname==='/gamer/question-quest'&&!document.querySelector('[aria-label="Private Question Quest"]')`,"History restore after logout",8000);
  results.backNavigationPrivateCleared=true;
  assert.ok(
    await b.evaluate(
      `!!document.querySelector('[aria-label="Private Question Quest"]')`,
    ),
  );
  checks++;
  assert.equal(await preservation(), before);
  checks++;
  Object.assign(results, {
    passed: true,
    checks,
    offlineDraftRetained: true,
    noAutomaticMutationReplay: true,
    noPrivateOfflineCache: true,
    preservedFixtureProgramme: true,
  });
  await writeFile(
    resolve(evidence, "result.json"),
    JSON.stringify(results, null, 2),
  );
  console.log(JSON.stringify(results));
} catch (error) {
  await writeFile(
    resolve(evidence, "failure.txt"),
    `${error.stack}\n${log.slice(-2000)}`,
  );
  throw error;
} finally {
  await browserA?.close();
  await browserB?.close();
  server?.kill();
  await mongoose.disconnect();
  await replica.stop();
}
