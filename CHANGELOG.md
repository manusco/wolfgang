# Changelog

## 0.4.1 - 2026-12-15

- Start with Classic or compare all five modes before choosing. Restore the original wolf and keep the moon and treetops visible.
- Warn when the browser can only save a seat in this tab or until the next reload.
- Retry simultaneous choices on a fresh room revision, checking the deadline and phase again.
- Recheck the room on return from a suspended tab. Give a slow first connection time to respond.
- Accept mixed-case room links. Supply the browser's fallback icon.
- Load gameplay on demand and start fetching the join form when a player focuses the code field.
- Keep up to 40 public phases and the most recent 20 checks per Seer. Mark shortened records.


## 0.4.0 - 2026-12-15

- Refresh every phone before opening a new room. Use the same browser to recover an existing seat.
- Invite friends by link or room code. Change modes without splitting the group.
- In four-player Classic the wolf chooses a first speaker instead of killing on night one. The Witch joins at six. The Accused starts with a discussion.
- Two tied leaders in Classic get one last defense after at least four votes. The other survivors decide. A second tie spares both.
- Review closed vote totals, keep private Seer notes and make a private guess after elimination.
- Request another game from the results. The host can reopen the same lobby. Players who stayed can review the result there until the next deal.


## 0.3.0 - 2026-12-15

- Return to your seat and host controls in the same browser. A connection error keeps the saved seat.
- Read your role before the timer starts. Check your role during play except in Survival Sprint.
- Choose and confirm night actions, see what happened at dawn and talk before voting.
- Keep a round moving when the host disconnects. A connected player can resolve an expired phase.
- See team results and return the group to the lobby for another game.

Start a fresh room after updating. Everyone should refresh before joining. Older clients use different phase rules.

## 0.2.0 - 2026-07-11

First-principles audit pass. Findings in `docs/AUDIT_FINDINGS.md`. The game engine and multiplayer sync were already solid; this pass fixed the biggest player-facing defect (English players stuck in German), the connection feedback, and the trust and hygiene layer.

### Fixed
- English players played the entire night and day loop in German. `NightPhase`, `DayPhase`, and the game-over text were hardcoded German and bypassed the translation system. They now route through i18n, so switching language flips the whole in-game loop. This was the single biggest defect.
- Fixed the German typo in the day suspicion prompt ("verdächtigst").
- `ConnectionStatus` was built but never shown. It is now mounted, localized, and has a real error and retry state instead of an endless spinner.
- Host actions used raw browser confirm dialogs; they now use the styled `ConfirmDialog`.

### Added
- The role-reveal flip card (built but unused) now plays once at game start, localized, and correctly stays hidden in the hidden-role mode.
- A minimum of four players to start a game (two- and three-player Werewolf is degenerate).
- A versioned `firestore.rules` that scopes writes to a game document, validates the full field set the game actually writes (so phase transitions do not freeze), and closes every other path. It must be deployed with the Firebase CLI (`firebase deploy --only firestore:rules`); see `FIREBASE_RULES.md`.

### Changed
- Self-hosted the fonts (Cinzel, Inter) instead of hotlinking Google Fonts, removing an IP-leak GDPR exposure. Analytics stays off unless explicitly enabled.
- The legal page (`/legal`) carries a truthful Datenschutz describing exactly what Firestore stores (display name, avatar, room code, and game state; no account). Removed the disconnected phone number.

### Removed
- A committed `archive/old_broken_env` (a full stale environment) and inert duplicate files (`*.real`, `*.mock`, `*.backup`), plus the missing `noise.png` reference (now an inline asset).

### Owner action needed (see FUTURE_IMPROVEMENTS.md)
- Deploy the new Firestore rules with the Firebase CLI, and confirm the `VITE_FIREBASE_*` env vars are set in the production host.
