# WolfGang 0.4.0 implementation plan

1. [x] Reproduce the four-person opening and late deadlock. Test role thresholds, legal selections, missed deadlines and outcomes. Store only additive, bounded fields under nightActions so current rules still work.
2. [x] Make entry a single public invitation with manual fallback. Keep a saved seat first, simplify setup and make changes to the first night visible before the deal.
3. [x] Distinguish day and night with a hand-built twilight landscape, strong type and a single main action. Keep the prompt and receipt readable on a 360 px phone. Let players hide sensitive information.
4. [x] Carry closed ballot totals forward, preserve private Seer checks, and give spectators and finishers a record they can discuss. Show how a round ended and how to play again.
5. [x] Check both languages, mobile screenshots, secret information, recovery, five browser games and the real Firebase SDK against local rules. Run npm test -- --run, npm run lint and npm run build on the clean release tree.
6. [ ] Preserve the current production routing and metadata. Check preview, release to main, then verify the public site, direct invitation, host recovery, Classic, shared verdict and replay. Revert the release if the live path breaks.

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
- [ ] Complete all five browser loops, run clean checks, deploy, verify production and tag.
- [ ] Human follow-up after release. Observe three fresh groups against the playtest targets in the brief. Fun and retention remain unverified until then.

Local verification passed on 15 December 2026. All 93 tests, lint, production build, five mobile browser games, a second Classic pass and the 4, 8 and 20 seat emulator scenarios passed. The browser suite uses a memory adapter. The emulator tests use Firestore rules. See docs/game-quality.md for the screen review.
