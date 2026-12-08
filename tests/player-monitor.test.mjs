import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { createServer } from "node:http";
import { presenceState, monitorRoom } from "../lib/player-monitor-rules.js";
import { monitorToken, monitorReplayUrl } from "../lib/player-monitor-media.js";
import { models, connect } from "../lib/db.js";
import { pilotFixture } from "./pilot-fixture.mjs";
import {
  monitorRoster,
  monitorPulse,
  monitorAction,
  monitorRecordings,
  monitorMaintenance,
  monitorWebhook,
} from "../lib/player-monitor.js";

test("presence distinguishes recent interaction, idle tabs and stale heartbeats", () => {
  const now = Date.now(),
    p = { heartbeatAt: new Date(now), activeAt: new Date(now), visible: true };
  assert.equal(presenceState(p, now), "ACTIVE");
  assert.equal(presenceState({ ...p, visible: false }, now), "IDLE");
  assert.equal(
    presenceState({ ...p, activeAt: new Date(now - 91000) }, now),
    "IDLE",
  );
  assert.equal(presenceState(p, now + 46000), "OFFLINE");
  assert.equal(presenceState(null, now), "OFFLINE");
  assert.notEqual(
    monitorRoom("college-a", "session"),
    monitorRoom("college-b", "session"),
  );
});
test("LiveKit tokens grant read-only viewing or screen-only publication, no camera/audio/data", async () => {
  const previous = { ...process.env };
  try {
    process.env.LIVEKIT_URL = "wss://test.invalid";
    process.env.LIVEKIT_API_KEY = "test-key";
    process.env.LIVEKIT_API_SECRET = "test-secret-at-least-32-characters-long";
    for (const publisher of [true, false]) {
      const result = await monitorToken(
        "one-room",
        "one-person",
        "Test",
        publisher,
      );
      const claims = JSON.parse(
        Buffer.from(result.token.split(".")[1], "base64url"),
      );
      assert.equal(claims.video.room, "one-room");
      assert.equal(claims.video.canPublish, publisher);
      assert.equal(claims.video.canSubscribe, !publisher);
      assert.equal(claims.video.canPublishData, false);
      assert.equal(claims.video.canUpdateOwnMetadata, false);
      assert.equal(claims.exp - claims.nbf, 20);
      assert.equal(claims.video.roomAdmin, undefined);
      assert.equal(claims.video.roomRecord, undefined);
      if (publisher)
        assert.deepEqual(claims.video.canPublishSources, ["screen_share"]);
    }
    process.env.MONITOR_S3_REGION = "ap-south-1";
    process.env.MONITOR_S3_BUCKET = "private-test-bucket";
    process.env.MONITOR_S3_ACCESS_KEY = "test-access";
    process.env.MONITOR_S3_SECRET_KEY = "test-secret";
    const url = new URL(
      await monitorReplayUrl("vow-monitor/test/recording.mp4"),
    );
    assert.equal(url.searchParams.get("X-Amz-Expires"), "60");
    assert.ok(url.pathname.endsWith("/vow-monitor/test/recording.mp4"));
  } finally {
    for (const key of Object.keys(process.env))
      if (!(key in previous)) delete process.env[key];
    Object.assign(process.env, previous);
  }
});

test(
  "scoped monitoring and 15-player pulses preserve game progress and never expose private work",
  { skip: !process.env.TEST_MONGODB_URI },
  async () => {
    const uri = new URL(process.env.TEST_MONGODB_URI);
    uri.pathname = `player_monitor_${Date.now()}`;
    process.env.MONGODB_URI = uri.toString();
    try {
      await connect();
      const { cc, mc, otherMC, gamers } = await pilotFixture(3);
      await models.AcademyWork.insertMany(
        gamers.map((g, i) => ({
          _id: `monitor-work-${i}`,
          enrollmentId: `academy:${g.teamId}`,
          cohortId: "alpha",
          teamId: g.teamId,
          userId: g._id,
          originalUserId: g._id,
          level: 1,
          core: true,
          taskIndex: 0,
          missionRole: i % 2 ? "BACKEND" : "FRONTEND",
          state: i === 0 ? "ACCEPTED" : "WORKING",
          projectFiles: { "secret.js": "private draft" },
          evidence: { explanation: "private answer" },
          review: { reason: "private feedback" },
        })),
      );
      const snapshot = async () => ({
        users: await models.User.find().lean(),
        works: await models.AcademyWork.find().lean(),
        enrollment: await models.AcademyEnrollment.find().lean(),
        project: await models.AcademyProject.find().lean(),
      });
      const before = await snapshot();
      await Promise.all(
        gamers.map((g, i) =>
          monitorPulse(g, {
            visible: true,
            active: true,
            page: "CODE_LAB",
            workId: `monitor-work-${i}`,
            help: i === 1 ? "NEED_HELP" : "NONE",
          }),
        ),
      );
      const roster = await monitorRoster(cc);
      assert.equal(roster.players.length, 15);
      assert.ok(roster.players.every((p) => p.status === "ACTIVE"));
      assert.equal((await monitorRoster(mc)).players.length, 15);
      assert.equal((await monitorRoster(otherMC)).players.length, 0);
      const crew = await monitorRoster(gamers[0]);
      assert.equal(crew.players.length, 5);
      assert.equal(crew.players[1].help, "NEED_HELP");
      assert.ok(crew.players.every((p) => p.teamId === gamers[0].teamId));
      const payload = JSON.stringify(crew);
      for (const secret of [
        "private draft",
        "private answer",
        "private feedback",
        "projectFiles",
        "evidence",
        "requestedBy",
        "session",
        "egressId",
      ])
        assert.equal(payload.includes(secret), false, secret);
      assert.deepEqual(await snapshot(), before);
      await assert.rejects(
        () => monitorPulse(gamers[0], { workId: "monitor-work-1" }),
        { status: 409 },
      );
      await assert.rejects(() => monitorRecordings(gamers[0], gamers[0]._id), {
        status: 403,
      });
      await assert.rejects(() => monitorRecordings(otherMC, gamers[0]._id), {
        status: 403,
      });
      const now = new Date();
      await models.MonitorSession.create({
        _id: "monitor-session",
        cohortId: "alpha",
        teamId: gamers[0].teamId,
        userId: gamers[0]._id,
        room: "test-room",
        state: "REQUESTED",
        createdAt: now,
        expiresAt: new Date(Date.now() + 120000),
      });
      await assert.rejects(
        () =>
          monitorAction(gamers[1], {
            action: "share",
            sessionId: "monitor-session",
            consent: true,
          }),
        { status: 403 },
      );
      await assert.rejects(
        () =>
          monitorAction(gamers[0], {
            action: "share",
            sessionId: "monitor-session",
            consent: false,
          }),
        { status: 400 },
      );
      await assert.rejects(
        () =>
          monitorAction(mc, { action: "join", sessionId: "monitor-session" }),
        { status: 409 },
      );
      await models.User.updateOne(
        { _id: gamers[0]._id },
        { $set: { teamId: gamers[5].teamId } },
      );
      await assert.rejects(
        () =>
          monitorAction(gamers[0], {
            action: "share",
            sessionId: "monitor-session",
            consent: true,
          }),
        { status: 410 },
      );
      await models.User.updateOne(
        { _id: gamers[0]._id },
        { $set: { teamId: gamers[1].teamId } },
      );
      assert.equal(
        (
          await monitorAction(gamers[0], {
            action: "decline",
            sessionId: "monitor-session",
          })
        ).ended,
        true,
      );
      assert.equal(
        (await models.MonitorSession.findById("monitor-session").lean()).state,
        "ENDED",
      );
      assert.equal(
        (
          await models.MonitorAudit.find({
            sessionId: "monitor-session",
          }).lean()
        ).length,
        1,
      );
      assert.deepEqual(await monitorMaintenance(), {
        ended: 0,
        deleted: 0,
        failed: 0,
      });

      // Exercise the real SDK's protocol against a local SFU/storage boundary.
      // These responses model provider operations; they are not claimed as real video.
      const calls = [],
        previous = { ...process.env };
      const server = createServer(async (req, res) => {
        let text = "";
        for await (const chunk of req) text += chunk;
        const body = text ? JSON.parse(text) : {};
        calls.push({ url: req.url, method: req.method, body });
        let result = {};
        if (req.url.endsWith("/CreateRoom"))
          result = { name: body.name, sid: "RM_test" };
        if (req.url.endsWith("/GetParticipant"))
          result = {
            identity: body.identity,
            tracks: [
              { sid: "TR_screen", source: "SCREEN_SHARE", type: "VIDEO" },
            ],
          };
        if (req.url.endsWith("/StartTrackCompositeEgress"))
          result = {
            egressId: "EG_test",
            roomName: body.roomName,
            status: "EGRESS_ACTIVE",
          };
        if (req.url.endsWith("/ListEgress"))
          result = {
            items: [{ egressId: "EG_test", status: "EGRESS_COMPLETE" }],
          };
        res.setHeader("Content-Type", "application/json");
        res.end(JSON.stringify(result));
      });
      await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
      try {
        const host = `http://127.0.0.1:${server.address().port}`;
        Object.assign(process.env, {
          LIVEKIT_URL: host,
          LIVEKIT_API_KEY: "test-key",
          LIVEKIT_API_SECRET: "test-secret-at-least-32-characters-long",
          MONITOR_RECORDING_ENABLED: "true",
          MONITOR_S3_BUCKET: "private-test-bucket",
          MONITOR_S3_REGION: "ap-south-1",
          MONITOR_S3_ACCESS_KEY: "test-access",
          MONITOR_S3_SECRET_KEY: "test-secret",
          MONITOR_S3_ENDPOINT: host,
          MONITOR_S3_FORCE_PATH_STYLE: "true",
        });
        const player = gamers[2];
        await assert.rejects(() => monitorAction(mc, { action: "start" }), {
          status: 403,
        });
        await assert.rejects(
          () =>
            monitorAction(player, { action: "start", userId: gamers[0]._id }),
          { status: 403 },
        );
        await assert.rejects(() => monitorAction(player, { action: "start" }), { status: 403 });
        await assert.rejects(() => monitorAction(player, { action: "request", userId: player._id }), { status: 403 });
        await monitorPulse(player, { visible: true, active: true, page: "CODE_LAB" });
        await assert.rejects(
          () => monitorAction(otherMC, { action: "request", userId: player._id }),
          { status: 403 },
        );
        const requests = await Promise.all(
          [mc, cc].map((actor) =>
            monitorAction(actor, { action: "request", userId: player._id }),
          ),
        );
        assert.equal(
          new Set(requests.map((r) => r.sessionId)).size,
          1,
          "concurrent staff requests create only one session for the selected player",
        );
        const request = requests[0];
        assert.equal(
          (await monitorAction(mc, { action: "request", userId: player._id }))
            .sessionId,
          request.sessionId,
          "staff reuse the same pending request",
        );
        const publisher = await monitorAction(player, {
          action: "share",
          sessionId: request.sessionId,
          consent: true,
          recording: true,
        });
        assert.ok(publisher.token);
        await assert.rejects(
          () =>
            monitorAction(player, {
              action: "share",
              sessionId: request.sessionId,
              consent: true,
            }),
          { status: 409 },
        );
        await monitorAction(player, {
          action: "published",
          sessionId: request.sessionId,
        });
        await assert.rejects(
          () => monitorAction(player, { action: "decline", sessionId: request.sessionId }),
          { status: 409 },
        );
        assert.equal((await models.MonitorSession.findById(request.sessionId)).state, "SHARING",
          "a stale approval or decline in another tab must not end the live stream");
        await assert.rejects(() => monitorAction(player, { action: "start" }), {
          status: 403,
        });
        const recordingCall = calls.find((c) =>
          c.url.endsWith("/StartTrackCompositeEgress"),
        );
        assert.equal(recordingCall.body.videoTrackId, "TR_screen");
        assert.equal(recordingCall.body.audioTrackId, undefined);
        assert.ok(
          recordingCall.body.fileOutputs[0].s3.bucket === "private-test-bucket",
        );
        const viewer = await monitorAction(mc, {
          action: "join",
          sessionId: request.sessionId,
        });
        assert.equal(
          (
            await monitorAction(mc, {
              action: "viewer-pulse",
              sessionId: request.sessionId,
              viewerId: viewer.viewerId,
            })
          ).valid,
          true,
        );
        const session = await models.MonitorSession.findById(
          request.sessionId,
        ).lean();
        await monitorWebhook({
          event: "participant_joined",
          room: { name: session.room },
          participant: { identity: "uninvited", kind: 0 },
        });
        assert.ok(
          calls.some(
            (c) =>
              c.url.endsWith("/RemoveParticipant") &&
              c.body.identity === "uninvited",
          ),
        );
        const count = calls.length;
        await monitorWebhook({
          event: "participant_joined",
          room: { name: session.room },
          participant: { identity: "egress-recorder", kind: 2 },
        });
        assert.equal(
          calls.length,
          count,
          "server-created recorder is not removed",
        );
        await models.Team.updateOne(
          { _id: player.teamId },
          { $set: { commanderId: otherMC._id } },
        );
        await monitorPulse(player, { visible: true, active: true });
        assert.equal(
          await models.MonitorViewer.countDocuments({ _id: viewer.viewerId }),
          0,
        );
        assert.ok(
          calls.some(
            (c) =>
              c.url.endsWith("/RemoveParticipant") &&
              c.body.identity.startsWith("viewer:"),
          ),
        );
        await assert.rejects(() => monitorRecordings(mc, player._id), {
          status: 403,
        });
        const recordings = await monitorRecordings(cc, player._id);
        assert.equal(recordings.recordings[0].state, "READY");
        const replay = await monitorRecordings(
          cc,
          player._id,
          recordings.recordings[0].id,
        );
        assert.equal(replay.expiresIn, 60);
        assert.ok(replay.url.includes("X-Amz-Signature="));
        await monitorAction(player, {
          action: "stop",
          sessionId: request.sessionId,
        });
        assert.ok(calls.some((c) => c.url.endsWith("/DeleteRoom")));
        const declined = await monitorAction(cc, { action: "request", userId: player._id });
        assert.equal((await monitorPulse(player, { visible: true, active: true })).session.id, declined.sessionId);
        await monitorAction(player, { action: "decline", sessionId: declined.sessionId });
        assert.equal((await models.MonitorSession.findById(declined.sessionId)).state, "ENDED");
        assert.equal((await monitorPulse(player, { visible: true, active: true })).session, null);
        await models.MonitorRecording.updateOne(
          { _id: recordings.recordings[0].id },
          { $set: { expiresAt: new Date(0) } },
        );
        await assert.rejects(
          () => monitorRecordings(cc, player._id, recordings.recordings[0].id),
          { status: 404 },
        );
        const maintenance = await monitorMaintenance();
        assert.equal(maintenance.deleted, 1);
        assert.equal(maintenance.failed, 0);
        assert.ok(
          calls.some(
            (c) => c.method === "DELETE" && c.url.includes("vow-monitor/"),
          ),
        );
        assert.equal(
          (
            await models.MonitorRecording.findById(
              recordings.recordings[0].id,
            ).lean()
          ).objectKey,
          undefined,
        );
      } finally {
        for (const key of Object.keys(process.env))
          if (!(key in previous)) delete process.env[key];
        Object.assign(process.env, previous);
        server.closeAllConnections();
        await new Promise((resolve) => server.close(resolve));
      }
    } finally {
      await mongoose.disconnect();
    }
  },
);
