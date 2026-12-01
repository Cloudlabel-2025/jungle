import {
  AccessToken,
  RoomServiceClient,
  EgressClient,
  EncodedFileOutput,
  EncodedFileType,
  S3Upload,
  TrackSource,
  EgressStatus,
} from "livekit-server-sdk";
import {
  S3Client,
  GetObjectCommand,
  DeleteObjectCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { monitorConfiguration } from "./player-monitor-rules.js";

function config() {
  if (!monitorConfiguration().live)
    throw Object.assign(Error("LiveKit Cloud is not configured yet."), {
      status: 503,
    });
  return [
    process.env.LIVEKIT_URL.replace(/^ws/, "http"),
    process.env.LIVEKIT_API_KEY,
    process.env.LIVEKIT_API_SECRET,
  ];
}
const roomService = () =>
  new RoomServiceClient(...config(), { requestTimeout: 8 });
const egress = () => new EgressClient(...config(), { requestTimeout: 8 });
function storage() {
  return new S3Client({
    region: process.env.MONITOR_S3_REGION,
    endpoint: process.env.MONITOR_S3_ENDPOINT || undefined,
    forcePathStyle: process.env.MONITOR_S3_FORCE_PATH_STYLE === "true",
    credentials: {
      accessKeyId: process.env.MONITOR_S3_ACCESS_KEY,
      secretAccessKey: process.env.MONITOR_S3_SECRET_KEY,
    },
  });
}
export async function monitorToken(room, identity, name, publisher) {
  config();
  const token = new AccessToken(
    process.env.LIVEKIT_API_KEY,
    process.env.LIVEKIT_API_SECRET,
    { identity, name, ttl: 20 },
  );
  token.addGrant({
    roomJoin: true,
    room,
    canPublish: publisher,
    canSubscribe: !publisher,
    canPublishData: false,
    canUpdateOwnMetadata: false,
    ...(publisher ? { canPublishSources: [TrackSource.SCREEN_SHARE] } : {}),
  });
  return { url: process.env.LIVEKIT_URL, token: await token.toJwt() };
}
export async function createMonitorRoom(room) {
  await roomService().createRoom({
    name: room,
    emptyTimeout: 30,
    departureTimeout: 15,
    maxParticipants: 6,
  });
}
export async function removeMonitorViewer(room, identity) {
  await roomService()
    .removeParticipant(room, identity)
    .catch((error) => {
      if (
        error.code !== "not_found" &&
        error.status !== 404 &&
        !/not.?found/i.test(error.message)
      )
        throw error;
    });
}
export async function stopMonitorRoom(room) {
  if (!monitorConfiguration().live) return;
  await roomService()
    .deleteRoom(room)
    .catch((error) => {
      if (
        error.code !== "not_found" &&
        error.status !== 404 &&
        !/not.?found/i.test(error.message)
      )
        throw error;
    });
}
export async function monitorScreenTrack(room, identity) {
  const p = await roomService().getParticipant(room, identity);
  return p.tracks.find((t) => t.source === TrackSource.SCREEN_SHARE)?.sid;
}
export async function recordMonitorScreen(room, videoTrackId, objectKey) {
  if (!monitorConfiguration().recording)
    throw Object.assign(Error("Private recording storage is not configured."), {
      status: 503,
    });
  const upload = new S3Upload({
    bucket: process.env.MONITOR_S3_BUCKET,
    region: process.env.MONITOR_S3_REGION,
    accessKey: process.env.MONITOR_S3_ACCESS_KEY,
    secret: process.env.MONITOR_S3_SECRET_KEY,
    endpoint: process.env.MONITOR_S3_ENDPOINT || "",
    forcePathStyle: process.env.MONITOR_S3_FORCE_PATH_STYLE === "true",
  });
  const file = new EncodedFileOutput({
    fileType: EncodedFileType.MP4,
    filepath: objectKey,
    output: { case: "s3", value: upload },
  });
  const info = await egress().startTrackCompositeEgress(
    room,
    { file },
    { videoTrackId },
  );
  return info.egressId;
}
export async function monitorRecordingState(egressId) {
  if (!egressId) return "FAILED";
  try {
    const row = (await egress().listEgress({ egressId }))[0];
    if (!row) return "UNAVAILABLE";
    return monitorEgressStatus(row.status);
  } catch {
    return "UNAVAILABLE";
  }
}
export function monitorEgressStatus(status) {
  if (status === EgressStatus.EGRESS_COMPLETE) return "READY";
  if (
    [
      EgressStatus.EGRESS_FAILED,
      EgressStatus.EGRESS_ABORTED,
      EgressStatus.EGRESS_LIMIT_REACHED,
    ].includes(status)
  )
    return "FAILED";
  return "PROCESSING";
}
export async function monitorReplayUrl(key) {
  return getSignedUrl(
    storage(),
    new GetObjectCommand({ Bucket: process.env.MONITOR_S3_BUCKET, Key: key }),
    { expiresIn: 60 },
  );
}
export async function deleteMonitorRecording(key) {
  await storage().send(
    new DeleteObjectCommand({
      Bucket: process.env.MONITOR_S3_BUCKET,
      Key: key,
    }),
  );
}
