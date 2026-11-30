# Phase 1: animation, Kiko and sound

This merges the first animation/Kiko plan with the sound and quiet-companion refinements. Implemented in the existing five-level flight journey, using its current tasks, artwork, results and retry flow. No migration or database changes are required.

## Shared experience

- Kiko stays in a small dock on the map and inside mission dialogs, including on mobile. Players open Goal, Hint or the existing first-discovery target guidance themselves. He never automatically opens a task, moves focus or scrolls the map.
- Existing welcome content and in-level instructional artwork remain. The old automatic tutorial overlay is replaced by the quiet dock; stored tutorial history is preserved.
- Confirmed rewards celebrate; confirmed life/energy reductions show a concerned pose and a supportive message. A successful retry receives specific reassurance. Life loss takes precedence over energy loss; minor reactions do not repeatedly speak. Automatic dialogue has a 45-second cooldown, except life loss and an explicitly requested retry. Typing closes dialogue.
- Stars, XP, trophies, level-up and promotion share one 1.7-second animation over the game background. Demotion uses the concerned pose. These animations disappear automatically, contain no close controls and capture no input or focus. Existing Phase 2 celebrations continue separately.
- Only authenticated snapshot differences produce reward/loss reactions. The first snapshot, account changes, stale responses, reloads and reconnect baselines do not replay historical events. Split receipt/snapshot changes within 280 ms combine. Staff reviews are labelled as result updates.
- Presentation does not write game state or change timers, answers, scoring, energy costs, saved drafts or submissions. Failed sandbox experiments do not spend energy.

## Each level

1. **First discovery:** moving helicopter rotor sound, responsive clue choices, verified-claim stamps, on-demand contextual Kiko guidance.
2. **Explore:** comic page entrances, radio signal motion, investigation checkpoint stamps and responsive mission cards.
3. **Tell your STORY:** live socket/packet pulses and short signal tones follow the actual Browser → API → Server → Database → Response → Screen experiment; the existing simulation still determines where a broken route stops.
4. **Light the FIRE:** dossier lift, clue entrances, test-result stamps and travelling/blocked request tokens. The existing case layout and FIRE notebook stay intact.
5. **Prove your skills:** route pieces settle into place, selected cards respond, knowledge/passport checkpoints stamp and the remaining-mission prompt enters. No animation exposes correctness before submission.

## Sound and accessibility

The header speaker enables/mutes sound. Its adjacent settings control offers volume, actions/helicopter, Kiko and optional quiet ambient tones. Preferences are scoped to college/cohort/account. Sound starts only after a user gesture; it is muted by default. Visual feedback also works with sound disabled.

All sounds are generated locally with Web Audio in `lib/game-audio.js`: short UI tones, Kiko chirps, ascending reward notes, descending loss tones, filtered/modulated helicopter noise and optional original ambient harmonics. There are no downloaded samples, music tracks, network audio requests, credentials or additional packages. See `docs/phase-one-audio-license.md`.

Helicopter sound follows real map movement and fades out when movement stops. Background tabs stop sounds; returning does not replay cues. Account changes/unmount release audio resources. Reduced motion disables decorative movement; animations do not add per-frame React state or server requests. The companion watches dialog mount/unmount changes rather than continuously rescanning the page while text is typed.

## Release checks

Run `node --test tests/flight-experience.test.mjs` and the isolated production build. Deployment requires only the normal application deploy. Browser/device checks should include sound unlocking, mobile dock placement, dialog keyboard navigation, reduced motion and a real authenticated reward/retry. No production player progress should be reset to test the presentation.

Validation for this change: 71 focused checks passed (audio/event policies, flight movement, journey progression, tutorial targets, retry timing and reward/league regressions). The production build passed. Interactive browser preview verification remains outstanding: the available browsers timed out connecting to the isolated local preview server.
