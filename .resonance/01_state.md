# Current State

## Phase
Code complete and verified locally. Production deploy needs a manual step.

## Version
v0.2.0. Build, lint, and 28 tests green. Pushed and tagged.

## Shipped in this pass
- Fixed the biggest defect: English players were playing the whole night and day loop in German. Now bilingual all the way through.
- Added a real connection status.
- Played the role-reveal card at the start.
- Required four players to start.
- Self-hosted the fonts.
- Versioned a correct `firestore.rules` file (deploy via the Firebase CLI).
- Removed a disconnected phone number.

## Live vs Blocked
- Verified locally: build, lint, and 28 tests pass. Tag pushed.
- Blocked on going live: the production deploy is a manual step (`vercel --prod` or the Vercel dashboard, per DEPLOYMENT.md). The live URL could not be confirmed.

## Next Steps
1. Run the production deploy (`vercel --prod` or the dashboard).
2. Deploy `firestore.rules` via the Firebase CLI.
3. Confirm the live URL and smoke-test a full game in both languages.

---
**Note**: This file is the agent's persistent memory across sessions.

## 2026-12-22 - 23moments path migration

Prepared on `codex/23moments-nested-wolfgang` from `ff3a5df`. Source lint, 111 Vitest tests, separate root and nested packaging checks, four real Firestore emulator tests (all five modes), and complete four-player Classic games in desktop Chromium and mobile WebKit passed. Both browsers joined the same Firestore room from legacy/nested origins, transferred an active host seat while preserving the original room document, rejected a conflicting seat and malformed file, showed correct role, recovered after network loss/reload, and voted to a shared result. Actual local Apache route/cache/404 and temporary invite redirect checks passed. The studio normal and three-game preview links were verified. WebKit emitted eight loopback emulator Listen interruptions in the final run and recovered. The isolated demo emulator was stopped cleanly.

Production release remains pending. Build artifacts without authentic Firebase configuration are marked `unconfigured` and will fail the strict release contract. Confirm the original project, address applicable existing dependency advisories, retain legacy recovery and active routes, and conduct operator-owned hosted validation. Existing game service, phase transactions and Firestore rules remain intact. See `docs/WOLFGANG_MIGRATION.md`.

## Dependency security pass (2026-12-22)

Removed unused PWA tooling, upgraded Firebase to 13.5.1, and patched the existing Router, Vite, Vitest and TypeScript ESLint dependencies. Full and production-only npm audits now report zero findings (previously 41 and 30). Lint, 111 unit tests, both package builds and 4 real Firestore emulator tests passed. The existing production rules and friends-only trust exception still need the operator release verification.

Final composed Studio integration (Firebase 13.5.1) passed complete four-client Classic games, migrated seats, reconnect/voting and temporary invite redirects on desktop Chromium and mobile WebKit. Local Apache verified app-specific CSP/nosniff/referrer, cache and directory boundaries. Demo emulator stopped cleanly.
