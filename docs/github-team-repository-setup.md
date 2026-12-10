# Verified GitHub team repositories

## One-time deployment setup

1. In the college-managed GitHub account, open **Settings → Developer settings →
   OAuth Apps → New OAuth App**.
2. Set Homepage URL to this deployment's public origin. Set the authorization
   callback URL to `https://YOUR-APP-HOST/api/github/callback`.
3. Add these server-only environment variables in the deployment settings:
   - `GITHUB_CLIENT_ID`: the OAuth app client ID.
   - `GITHUB_CLIENT_SECRET`: a generated OAuth app client secret.
   - `GITHUB_CALLBACK_URL`: the exact callback URL registered above.
   - `SESSION_SECRET`: the existing stable secret, at least 32 characters.
4. Deploy the changes. Keep secrets out of `NEXT_PUBLIC_*`, browser code and Git.
   A different development deployment needs its own matching OAuth app/callback.

Until these settings are configured, Connect GitHub explains the missing setup
and assignment stays blocked.

## CC/MC flow

Open **Player monitor → Team repositories**, choose a team, and click **Connect
GitHub**. A GitHub sign-in window requests repository access plus read access to
the account's profile and email addresses (`repo`, `read:user`, `user:email`).
GitHub organization approval or SSO authorization may also be required. The
portal uses a verified primary email, or another verified email if necessary;
staff do not type an email or a GitHub password into the portal.

Paste the GitHub repository root and click **Verify & assign**. The server
rechecks the authenticated identity and verified email, confirms the repository
exists and is active, and requires Admin or Maintain permission. The assignment
and team notification become available only after every check succeeds.
Private repositories require the connected account's access. Other providers
cannot be newly assigned through this GitHub verification flow.

Legacy assignments show **Needs verification**. Staff can reverify them without
resetting code, learning notes or historical submissions. Failed checks never
replace the previous assignment or create a team notification. An unverified
legacy URL cannot be selected for new project work or new submissions.

## Player flow

Players receive the verified team URL in Notifications, Objectives and Code Lab.
Click **Select team repository** to link that provided repository to the team's
shared project. No repository URL is typed by players. One selection applies to
the whole team. Players still supply their individual commit/pull-request link
as contribution evidence. CC/MC invites collaborators in GitHub separately.

## Implementation and operation

OAuth uses PKCE (S256), signed ten-minute state, and single-use database attempts
bound to the staff account, college/cohort database and current portal session.
The callback relays an authorization code only to the signed originating portal;
the authenticated portal completes the exchange on the server. This supports
both CMS CC workspaces and college MC portals without changing their sign-in.
The client also checks popup identity, callback origin and state. Access tokens
and PKCE verifiers are encrypted with AES-256-GCM and are excluded from normal
database projections. OAuth authorization codes, access tokens and client
secrets never appear in application JSON responses, notifications or audit events.

Changing SESSION_SECRET invalidates stored credentials; staff must reconnect.
Expired/revoked GitHub access, missing email verification, missing permissions,
timeouts and rate limits block assignment. The code never falls back to a public
repository lookup or a syntactic email check. GitHub is rechecked on every
assignment; selecting an already verified assignment does not grant GitHub access.
