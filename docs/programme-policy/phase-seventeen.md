# Phase 17: external-service inspection and activation gaps

**Current decision update:** [D05 is approved](d05-approval.md) using the existing 33-mark rubric. Pending-D05 statements below describe the original inspection. External activation and acceptance remain blocked; this update performs no service check or configuration change.

Authorized on 11 December 2026: "Start Phase 17. Inspect and verify the required external services, and tell me what access or configuration is missing. Preserve existing policies, assignments, progress, deadlines and history. Keep D05 pending."

Status: inspection completed; external activation and end-to-end provider acceptance remain outstanding. This phase did not deploy, change environment values, invoke live processing, send mail/notifications, issue invitations or create media rooms. D05 remains pending the original rubric.

## Verified evidence

The [read-only inspection script](../../scripts/check-external-services.mjs) uses Next's production-mode environment loading, native MongoDB reads, bounded HTTPS requests and an unauthenticated SMTP/TLS handshake. It records presence/absence and diagnostic codes, without recording credentials, recipient identities or database contents. Run `node --use-system-ca scripts/check-external-services.mjs --network` from the repository root. Without `--network`, it only inspects effective local configuration.

Evidence: `tmp/phase-seventeen-services.json` and `tmp/phase-seventeen-services.log`, collected on 11 December 2026. These describe the local effective environment and the explicitly probed endpoints; they are not a copy of hosted environment settings.

| Integration | Observed result | Limit |
| --- | --- | --- |
| Application MongoDB | Ping, replica-set/sharded-topology check and transactional native read passed | No writes, index creation, policy changes or restore tests; does not establish write permission or load capacity |
| CMS registry MongoDB | Ping and transactional native read passed | `MASTER_MONGODB_URI` inherits `MONGODB_URI`; separate URI is optional |
| Active college databases | All **4 active mappings** passed native transactional reads | Only active colleges; no learner content returned; inactive/archived databases not certified |
| New-college default connection | `TENANT_MONGODB_URI` inherits `MONGODB_URI` | Missing separate URI is not itself a blocker; existing registry mappings were retained |
| Public recovery origin | HTTPS `/api/health` returned **200**, `status: ok`, `tenancy: true`, `Cache-Control: no-store` | Does not prove current local revision is deployed or an authenticated workflow works |
| Local application origin | Connection refused | Local HTTP server was not reachable; no development launcher, seeding or database migration was run |
| Microsoft 365 SMTP | TLS handshake passed | No authentication, message, inbox delivery or recovery flow attempted |
| Source GitHub repository | Connected tool read `Cloudlabel-2025/jungle`; default branch `karun`; pull permission reported | Connector reports push/admin/maintain false; these are this connection's permissions, not a statement about the user's other accounts |

The first sandboxed network attempt returned DNS/connection errors. Repeating the same read-only probes with approved network access passed MongoDB, public HTTPS and SMTP/TLS checks. Those initial errors are not evidence that Atlas or Microsoft 365 is down. This also supersedes Phase 16's inability to perform a successful live connectivity check; it does not retroactively certify its live data fingerprints.

## Missing configuration and access

| Priority / applicability | Missing item | Access or configuration needed | Acceptance after configuration |
| --- | --- | --- | --- |
| Account recovery | `SMTP_TENANT_ID`, `SMTP_CLIENT_ID`, `SMTP_CLIENT_SECRET` | Microsoft 365/Entra and Exchange administrator to authorize the existing sender mailbox and supply app credentials privately | Token authorization, authenticated SMTP verification, then one separately authorized test recipient and complete recovery flow |
| Scheduled processing and recovery retries | Local `CRON_SECRET`; external scheduler setup/run evidence | Deployment environment access plus scheduler owner; configure authenticated **GET `/api/pilot/cron`**, at least once per minute during active hours | Inspect scheduler request/response logs on isolated staging first; verify retry/idempotency and tenant failure reporting before any live run |
| Hosted configuration verification | Vercel project/environment/runtime-log access and deployed commit identity | Read access to the actual Vercel project and environment variable names/status, deployment revision and scheduler dashboards | Confirm the intended deployment and origin; compare configured service names without exporting secret values |
| Approved institutional scheduling notices | `WEEK1_NOTIFICATION_WEBHOOK_URL`, provider auth if required, `WEEK1_COLLEGE_CONTACTS_JSON` | Approved provider endpoint, documented idempotency behaviour, CC-approved contact map and approval references | Staging acceptance with synthetic payload; confirm authentication and stable `Idempotency-Key`; real recipients require separate delivery authorization |
| Live monitoring, if enabled | `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`, `MONITOR_JOB_SECRET`; provider webhook/scheduler evidence | LiveKit project access and deployment/scheduler owners | Signed **POST `/api/player-monitor/webhook`**, maintenance **POST `/api/player-monitor/maintenance`** every minute; verify lease expiry, unauthorized-viewer removal and orphan-room cleanup |
| Recording, only if enabled | S3 bucket/region/credentials and optional endpoint; egress/private-bucket/lifecycle evidence | Storage/LiveKit administrator and approved recording configuration | Private storage, authorized replay, deletion/retention and consent checks in staging; leave recording disabled until verified |
| Team repository participation | Per-team repository manager and accepted learner access evidence | Owner/admin of each assigned team repository; this connector cannot manage invitations | Confirm learners accept invitations and can perform their intended Git operations; URL assignment alone does not establish access |

Microsoft's current [SMTP OAuth guidance](https://learn.microsoft.com/en-us/exchange/client-developer/legacy-protocols/how-to-authenticate-an-imap-pop-smtp-application-by-using-oauth) specifies application registration, `SMTP.SendAsApp`, administrator consent, Exchange service-principal registration and mailbox authorization for the client-credentials flow. The existing [administrator request](../microsoft365-recovery-request.txt) contains the approved sender and origin. Do not substitute the ordinary mailbox password or send credentials in chat/Git.

For notification contacts, legacy mode uses `{cohortId: [contacts]}`; tenant mode uses `{collegeId: {cohortId: [contacts]}}`. Each contact requires name, email and an approval reference. No contact map currently exists locally. The server's token header is conditional: a missing webhook token alone is not a universal provider failure, but the approved receiver's authentication contract must be verified before notices carry learner details.

Live monitoring is conditional. Question Quest foreground polling, TeamMessages and Phase 15's human Question Hour/catch-up coordination do not require LiveKit or recording. Follow the existing [monitoring operations guide](../phase-two-monitoring.md); the signed webhook and watchdog must be verified before enabling live viewing.

## Optional settings and environment distinctions

- `BLOB_READ_WRITE_TOKEN` is absent. Private reports/evidence use the existing MongoDB fallback; adding Blob is unnecessary for this flow. This inspection did not upload/download live documents or certify storage restore.
- GitHub OAuth credentials are absent, but the current assignment policy is `url-only-team-repository-v3`. OAuth is optional and does not automatically invite players. Enabling it later needs `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, an exact HTTPS `GITHUB_CALLBACK_URL`, and manager authorization. See [repository setup](../github-team-repository-setup.md).
- Existing `SESSION_SECRET` meets the local length check. It was neither printed nor changed; rotation could invalidate sessions/encrypted integration credentials and is outside this inspection.
- Local `TENANCY_ENABLED=true` and `DEMO_MODE=true` were observed. This does not establish the deployed flags. Verify the intended hosted authentication mode and access restrictions in Vercel; do not change local simulation settings or college mappings as part of inspection.
- `vercel.json` contains no cron registration. The design expects an external scheduler; absence from that file does not prove no scheduler exists elsewhere. No scheduler dashboard/run-log access was available, so hosted schedules remain unverified.
- No `.vercel` project link or Vercel management connector was available in this workspace. Public health is reachable; provider console configuration and deployed revision remain unverified. The repository's homepage field and saved recovery origin differ, so resolve the authoritative project/domain using deployment settings rather than changing links based on metadata.

## Verification and preservation

The isolated regression batch passed **9 tests, 0 failures, 0 skips** across CMS recovery, notification delivery, GitHub repository/OAuth and monitoring (`tmp/phase-seventeen-regressions.log`). These exercise provider adapters and disposable databases; mocked delivery/media operations are not real provider acceptance. No application UI/business logic was changed, so a new production build was not required for this inspection script and documentation.

All direct database inspection used native-driver read-only transactions with no Mongoose model initialization. No live job, cleanup, reset, roster update, mark update, assignment, deadline or history mutation was executed. No provider accounts were created, no live secrets generated/rotated, and no deployment made.

## Next execution order

1. Obtain read access to the authoritative Vercel project/deployment and scheduler configuration; record the current revision and environment names without copying values.
2. Have the Microsoft administrator add the three existing OAuth settings privately. Prepare the staging recipient and recovery verification scope before requesting permission for any actual email.
3. Configure/verify the pilot scheduler in isolated staging; inspect its logs before authorizing live processing. Cron requests can update deadlines/state and retry email, so they were not used as connectivity probes.
4. Resolve notification-provider/contact approval and team-repository participation. These do not require changing programme policy or D05.
5. Activate LiveKit/recording only for the features intended for rollout, with their webhook, watchdog, storage and consent checks complete.

Phase 17 activation remains outstanding until applicable provider acceptance is recorded. Phase 18 UAT tracking may use this gap list, but no workbook edits or UAT passes are inferred. D05 remains the sole pending policy decision.
