# Phase 2 player monitoring

CC: open a college and cohort in CMS, then **College tools → Player monitor**.
MC: **Player monitor** in the side navigation. MCs only see assigned teams.
Use **Review work** to open that player's level and saved task in the existing assessment workspace.

Players have a **Crew** button on the Phase 2 map and in Code Lab. It shows current task, responsibility, completion, stars, recent activity and voluntary help status for their own active team. **View team build** opens the published project in a browser sandbox. No private drafts, answers or staff feedback are included in Crew status. Presence is advisory, never attendance or an energy penalty. Heartbeats run every ten seconds, stop updating activity in hidden/idle tabs and become offline after 45 seconds without contact.

## LiveKit Cloud setup

1. Create a LiveKit Cloud project. Set `LIVEKIT_URL` (`wss://…livekit.cloud`), `LIVEKIT_API_KEY` and `LIVEKIT_API_SECRET` in `.env.local` for local development and in Vercel's server environment for deployments. Live viewing works in both environments; deployment alone does not configure it. Do not use `NEXT_PUBLIC_` prefixes or commit credentials.
2. In LiveKit Cloud, configure a signed webhook at `https://<deployment>/api/player-monitor/webhook`, using the same API key. Subscribe to participant joined, room finished and egress ended events. The handler verifies the exact request body's signature before resolving a college. It rejects stale sessions and unauthorized participants at the media server.
3. Generate a separate long random `MONITOR_JOB_SECRET`. Configure an external HTTPS scheduler to **POST** `https://<deployment>/api/player-monitor/maintenance` every minute with `Authorization: Bearer <MONITOR_JOB_SECRET>`. This is required to reap orphaned rooms when all browsers close and retry failed media revocations. Vercel Hobby does not supply a once-per-minute cron; this feature does not add an unsupported Vercel schedule. Check for a 200 response and `failed: 0`.
4. Restart `npm run dev` after changing `.env.local`; redeploy after changing Vercel variables. Test with a disposable player and the responsible MC before enabling for a class. Use localhost locally or HTTPS on a deployment for browser capture support.

Players choose **Start live gameplay** once per sharing session and select their game tab in the browser's capture dialog. CC/MC can then open **Live view** directly, without sending a staff request. The button is shown for connected players (Active or Idle) and hidden for Offline players; **Review work** remains available offline. Being online does not start a video stream by itself. The setup notice explains missing provider configuration without duplicating the same warning after a click. Viewing is read-only, with fullscreen support. No webcam, microphone, audio or remote keyboard control is granted. The player sees viewer names and can stop at any time. Browser permission is required for every new capture; sharing cannot silently restart after refresh. Unsupported devices can keep playing.

Screen sharing displays whatever is visible in the chosen capture surface, including unsaved code. Players should choose the game tab. Browsers retain control over the capture chooser; the application cannot force the user to select only one tab.

Tokens last 20 seconds and are restricted to one room. Publisher tokens only permit the screen-share source. Viewer tokens cannot publish data or media. Expiring a token alone does not disconnect an existing SFU connection: viewer leases, player heartbeats, signed webhooks and the maintenance job perform actual media-server removal. Membership/permission changes are checked on these requests; normally within ten seconds while connected, with the minute watchdog covering closed clients. A media-service outage can delay physical disconnection until the provider recovers; new access fails closed. Do not enable live viewing without both the webhook and maintenance job.

## Legacy recorded replay

Replay has been removed from the staff interface. New gameplay streams use live viewing only and do not request recording. The storage settings below apply to existing recordings and their cleanup; leave their retention controls in place until those recordings expire.

Set `MONITOR_RECORDING_ENABLED=true`, `MONITOR_S3_BUCKET`, `MONITOR_S3_REGION`, `MONITOR_S3_ACCESS_KEY`, `MONITOR_S3_SECRET_KEY`. The bucket must be private with public access blocked. For an S3-compatible provider, also set its HTTPS `MONITOR_S3_ENDPOINT` and, if needed, `MONITOR_S3_FORCE_PATH_STYLE=true`. LiveKit egress must be enabled in the Cloud account; media and storage usage incur that provider's charges.

The storage identity needs `s3:PutObject`, `s3:GetObject`, `s3:DeleteObject` for `arn:aws:s3:::<bucket>/vow-monitor/*`, plus the provider's required multipart-upload permissions on that prefix. Configure CORS for GET/HEAD from the production app origin, and support byte-range requests for seeking. Use encryption at rest. Keep credentials server-only.

Configure a bucket lifecycle rule expiring `vow-monitor/` objects after the same number of days as `MONITOR_RECORDING_RETENTION_DAYS` (default seven; supported range one to thirty). Include incomplete multipart upload cleanup. For versioned buckets, expire noncurrent object versions as well. The maintenance job also deletes expired objects and only then marks their metadata deleted; metadata has no TTL that could orphan the object. Bucket lifecycle is the independent safeguard if the scheduler is down.

Recording requires the player's separate, unchecked-by-default consent when sharing begins. It records only the published screen track. It stops when sharing ends. After LiveKit finishes the MP4 upload, staff use **Replay** for seek, pause, playback speed and the native fullscreen control. Access is reauthorized against the current college/team scope. Playback uses a private signed GET URL lasting 60 seconds; **Refresh playback** renews it and preserves the playback position if a later seek needs a fresh URL. No public recording URL is stored in the roster. Expired recordings cannot be opened. There is no video for sessions before this rollout or sessions where recording was declined. Existing code submission history remains in Project reviews.

## Deployment and validation

No curriculum reset or game-data migration is required. The new monitoring collections are created lazily. Do not restart CHC or erase any task data for this feature. Existing levels, drafts, accepted work, attendance, rewards and assessment histories are not modified by monitoring operations.

Check one staff/player pair: Start live gameplay → choose game tab → staff Live view → stop; cancel the browser chooser and confirm play continues; verify Offline rows hide Live view while Review work remains available; change the MC's assigned team and confirm the viewer disconnects; refresh the player and confirm sharing stops without changing saved code. Repeat with fifteen roster clients. Actual Cloud latency and browser capture compatibility must be checked after configuring the real project; automated tests use synthetic users and a local provider boundary, not production players.
