# Code Lab input controls

Assessed CodeMirror editors block ordinary copy/cut/paste, clipboard shortcuts, primary-selection paste, code dragging and synthetic replacement-text requests. Supported writing-assistant opt-outs, spellcheck, autocorrect and capitalization attributes are applied only in assessed editors. These attributes are advisory; the app does not claim to detect an extension or disable desktop software.

Typing, IME composition, native mobile-keyboard and accessibility replacements, indentation, CodeMirror completion, undo/redo and file navigation remain available. Draft loads, server checkpoints and Restore default use an explicit application-load annotation and are not recorded as suspicious edits. Restoring a private draft does not change published team code or another player's work. Completed work remains read-only.

Blocked actions show a notice beside the editor. In the foundation missions, the player's own avatar explains the policy once per browser session when no other conversation is open. No repeated pop-ups occur while typing. The shared project studio stays in its existing unrestricted editing mode; restrictions follow assessed tasks, including older repair tasks.

## CC and MC review

Open the player's task in the Phase 2 learning tools and expand **Submission and staff review history**. **Editor input review** shows the latest 30 sampled records for that task, with actor, server time and action counts. Refresh retrieves new samples.

The browser batches counts and reports them independently of game saves. The server accepts at most one sample per player/task/minute. Requests are authenticated, tenant/team scoped and bounded. Only CC/MC with access to that team can read these records. They contain no code, clipboard text, extension inventory or keystroke history.

Large edits are observed, not blocked, because completion, dictation and search/replace can be legitimate. Signals are client-reported and can be missing or forged on an uncontrolled device. Absence of records does not prove an extension-free browser. Reporting failures never block gameplay, and no signal deducts energy/lives, changes results, invalidates completed work or changes a task's revision.

## Managed college browsers

Deploying Vercel does not configure college computers. The following files are **ExtensionSettings policy values**, not website configuration or automatic installers:

- `config/managed-browser/vow-extension-hosts.json`: restricts extension access to the production game host while preserving normal extension use elsewhere.
- `config/managed-browser/vow-assessment-extensions.json`: a stricter starting point for dedicated assessment profiles; blocks extensions by default as well as restricting host access. College IT must preserve any deliberately approved essential/accessibility extensions in its policy.

For a pilot group in Chrome Enterprise Core, open the Chrome browser app/extension settings and apply the reviewed ExtensionSettings value. Alternatively, use the **Extensions management settings** policy in the Google Chrome Windows administrative template. Merge with existing policy; do not replace the college's unrelated settings. Add custom production domains if used. These examples intentionally do not target every Vercel project or localhost.

On a managed test machine, open `chrome://policy`, reload policies and verify ExtensionSettings is present without errors. Reopen the game and test Grammarly/another writing assistant, clipboard shortcuts, dragging, ordinary typing, IME, undo/redo, saved drafts and Restore default. Verify essential assistive tools separately before expanding the pilot.

Desktop assistants, automation software and alternate unmanaged browsers require the college's device-management/application-control policies. A website cannot enforce these restrictions on personal devices. Fullscreen is an output-view feature, not an assessment lockdown or proof of compliance.

References:

- [Chrome: configure ExtensionSettings](https://support.google.com/chrome/a/answer/9867568)
- [Chrome: Windows extension policies](https://support.google.com/chrome/a/answer/7532015)
- [Chrome: extensions and page DOM access](https://developer.chrome.com/docs/extensions/develop/concepts/content-scripts)
- [CodeMirror transaction annotations](https://codemirror.net/docs/ref/#state.Transaction)
