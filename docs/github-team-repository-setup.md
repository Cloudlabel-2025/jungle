# Optional GitHub account integration

The current repository assignment flow does **not** require GitHub OAuth:
CC/MC pastes a repository URL and clicks **Assign repository**. The server checks
URL format and authorized team scope. Players receive the assigned URL in their
notifications and select it for the shared project. Repository access and email
ownership are not verified by this URL-only flow.

The underlying optional GitHub connection endpoints remain available for future
account integrations. They are separate from assignment and are not shown in
the team repository form. To configure those optional endpoints, register a
GitHub OAuth app with callback https://YOUR-APP-HOST/api/github/callback and set
GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET and GITHUB_CALLBACK_URL on the server.
SESSION_SECRET protects encrypted credentials. These optional settings are not
needed to assign a repository URL.
