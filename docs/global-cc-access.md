# Global Centre Command access

CMS now exposes a single administrative role: Centre Command (CC). Every existing and newly created CC can create colleges, inspect their records and open the full CC workspace for any active college and cohort. MCs and players retain their college and team restrictions.

## Using the CMS

Sign in at `/platform` and choose a college. Its dashboard opens in the same CMS portal and tab. CMS Administration appears first in the shared sidebar, followed by College Tools when a college is selected. Those tools include attendance, expedition controls, player management, result validation, Phase 2 release, support and downloads. The header switches college or cohort while preserving the current tool where applicable; there is no separate tenant-workspace launch step.

College and cohort IDs are in each workspace URL and API request. Opening two colleges in separate tabs does not change the other tab's selection. College databases remain separate. Inactive colleges remain inspectable privately in CMS; their college portals and game workspaces remain inaccessible.

Create and manage CC accounts under **CMS → CC accounts**. College creation no longer requires another CC password. Disabling a CC or changing its password revokes its global sessions. Existing central CMS accounts have the same CC role and access; internal MongoDB collection and API names are retained for compatibility.

## Existing CC migration

The migration copies each college CC's existing password hash into one central account and links the old staff record. No plaintext password is needed. Existing actor IDs and historical records are preserved. New cross-college memberships have no independent login credentials. Matching emails are never silently merged.

Run the preview against the database environment that will serve the deployment:

```powershell
npm run cc:migrate
```

Review every account. `READY` can migrate; `LINKED` is already migrated. Fix `EMAIL_CONFLICT`, `INVALID_EMAIL` and `NO_CREDENTIAL` before applying. For an email conflict, confirm a distinct address for the actual account owner and supply an overrides file:

```json
{
  "college-id:staff-user-id": "unique-cc@example.com"
}
```

```powershell
npm run cc:migrate -- --emails=cc-emails.json
npm run cc:migrate -- --apply --emails=cc-emails.json
```

Without conflicts:

```powershell
npm run cc:migrate -- --apply
```

The commands load `.env.local` if present. Use the production MongoDB variables when migrating production, and keep override files out of Git. Preview does not copy or modify accounts. Apply checks the complete report before copying accounts, is resumable after a connection failure, and safely skips linked accounts on repeat runs. Preserve your normal database backup before an account migration.

Deploy the application with the existing tenancy, MongoDB and session configuration. No new environment variable is required. Run migration before making CMS the sign-in entry for existing CCs. A legacy college CC sign-in can also link that verified account and redirect to CMS, provided its email is globally unique. Already issued college CC sessions must sign in again. Forced password setup remains enforced where it was previously required. Existing central CMS passwords keep working.

No live migration is performed by builds or deployment hooks. New CCs created through CMS are global immediately. Legacy provisioning scripts that still create college-local CCs should be followed by this migration.

## Verification

```powershell
node scripts/check-day-one.mjs --test-concurrency=1 --test-file=global-cc.test.mjs --test-file=college-management.test.mjs --test-file=platform-dashboard.test.mjs
$env:CODEWILD_BUILD_CHECK='1'
npm run build
node scripts/check-global-cc-http.mjs
```

The last command starts a production Next server against disposable MongoDB databases. It checks real page/API rewrites, college isolation, game controls, PDF downloads, audit records, MC/player restrictions, legacy CC sign-in and account/college deactivation. It does not connect to the application database in `.env.local`.
