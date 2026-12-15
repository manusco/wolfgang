# WolfGang 0.4.0 implementation plan

1. [x] Reproduce the four-person opening and late deadlock. Test role thresholds, legal selections, missed deadlines and outcomes. Store only additive, bounded fields under nightActions so current rules still work.
2. [x] Make entry a single public invitation with manual fallback. Keep a saved seat first, simplify setup and make changes to the first night visible before the deal.
3. [x] Distinguish day and night with a hand-built twilight landscape, strong type and a single main action. Keep the prompt and receipt readable on a 360 px phone. Let players hide sensitive information.
4. [x] Carry closed ballot totals forward, preserve private Seer checks, and give spectators and finishers a record they can discuss. Show how a round ended and how to play again.
5. [x] Check both languages, mobile screenshots, secret information, recovery, five browser games and the real Firebase SDK against local rules. Run npm test -- --run, npm run lint and npm run build on the clean release tree.
6. [x] Preserve the current production routing and metadata. Check preview, release to main, then verify the public site, direct invitation, host recovery, Classic, shared verdict and replay. Revert the release if the live path breaks.

## Second pass

Apply docs/game-quality.md to the working build. Test one bounded Classic defense for a two-way lead tie with at least four ballots, jury-only choices and no repeated runoff. Add private spectator predictions, a voluntary replay signal, an in-room mode switch, distinctive role illustrations and clear final-vote attribution. Keep these out of hidden action timing. Check narrow, large and interrupted games separately.

## Release ledger

- [x] Verify Resonance, use page audit and game skills, commission Sol medium validation and three perspectives. See docs/prd/00_launch.md.
- [x] Identify strengths, compare genre leaders, define 12 criteria for a replayable game. See docs/gameplay-research.md and docs/game-quality.md.
- [x] Address entry, saved seats, host recovery, rules, role reveal, night, selection, discussion, last defense, spectators, results and replay.
- [x] Exercise four independent Firebase clients, duplicate votes, host absence, 8 and 20 player bursts, split pack and Hunter paths.
- [x] Review each ending for host, guest, winner, loser, eliminated player and missing host. Explain who can restart. Preserve the previous result through the lobby.
- [x] Reduce repetitive centered copy. Check type hierarchy, wrapping and contrast on small screens in both languages.
- [x] Prevent a stale host view from changing the next deal. Verify same-room mode changes.
- [x] Complete all five browser loops, run clean checks, deploy, verify production and tag.
- [ ] Human follow-up after release. Observe three fresh groups against the playtest targets in the brief. Fun and retention remain unverified until then.

Local verification passed on 15 December 2026. All 93 tests, lint, production build, five mobile browser games, a second Classic pass and the 4, 8 and 20 seat emulator scenarios passed. The browser suite uses a memory adapter. The emulator tests use Firestore rules. See docs/game-quality.md for the screen review.

## Production verification

Main and v0.4.0 point to 617724a. Vercel preview and production succeeded. Home, create, join, legal and game routes served the expected stylesheet. Three live four-browser Classic runs reached the shared result and lobby. The first logged an HTTP 404 and 400, the second a Firestore commit 400. The final run waited for every vote receipt and finished without unexpected console errors. This does not isolate the earlier causes.

- [x] Investigate transient HTTP responses during overlapping live writes. Keep the vote burst test alongside the sequential receipt test.
- [ ] Validate background recovery on physical iOS and Android phones, screen reader navigation, dim screens and slow networks. The automated checks used desktop Chromium mobile emulation.
- [x] Review long-running room history limits. The journal currently grows for the duration of a deal. Check bundle cost on older phones.

## 0.4.1 reliability pass

- [x] Reproduce overlapping writes with sanitized request traces, compare serial votes and distinguish lost choices from SDK retries. Investigate the 404 independently.
- [x] Test cross-device timing, expired actions, backgrounding, accessibility, constrained networks and long deals. Measure startup cost.
- [ ] Run regression, emulator and browser checks. Deploy through preview and verify on production. Preserve open physical device and human validation items.

- [x] Replace the dropdown with a recommended first round and an optional side-by-side comparison of rules, in both languages.
- [x] Restore the original wolf artwork and verify the full moon and trees on wide and narrow screens.
- [x] Verify no GitHub Actions workflows in the deployment tree. Use local checks and Vercel only. Reserve GitHub Actions for FTP transfers.

### Findings and evidence

In a synthetic production room running 0.4.0, four clients read revision 11 of the same Firestore document. One vote committed. Three received HTTP 400 with FAILED_PRECONDITION and the message "the stored version does not match the required base version". Those clients succeeded on revisions 12, 13 and 14. The last response arrived 1,495 ms after the first. The same host disconnect with serial votes produced four HTTP 200 responses. The instrumented burst explains how the 400 occurs. The original run did not retain the response body.

Version 0.4.1 keeps the transaction guards, staggers the first retry and rechecks eligibility and time. A stale write still receives a 400. A successful retry must use a later revision and produce a visible receipt. See dev-scripts/live-room.mjs. Use --live --burst or --live --serial only for an authorized production check. Each run creates one test room.

The original 404 lacks a URL. No subsequent instrumented room run reproduced it. Lowercase game paths and the default browser favicon both independently returned 404 on 0.4.0. The release handles both. Do not attribute the original event without a matching trace.

Local checks covered a 60-round stalled deal, 20 simultaneous night actions, 19 simultaneous votes, long names, host loss, delayed snapshots, suspended tabs, browser storage denial and quota errors. The public journal now keeps 40 phases and private checks keep 20 entries per Seer. The phone checks use Chromium emulation. Native screen reader audio, OS background suspension and voluntary replay remain human checks.

The original transparent wolf is from public/logo-small.PNG. The previous village image used cover with a height cap that cropped the top. The new sizing and phone-specific moon position were reviewed against the reported aspect ratio. Classic is preselected and explained. Comparing modes takes one tap. The lobby still requires explicit confirmation to change the mode.
