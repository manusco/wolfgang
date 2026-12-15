# Play session recovery

A returning player must keep their seat and host rights. Every phase must explain the goal and next action. Finished groups need a way to play again or leave.

- [x] Reproduce identity, session clearing and phase transition failures with local tests.
- [x] Audit entry, lobby, help, legal and shared UI. See the baseline in [Sol validation](sol-validation.md).
- [x] Test role, night, day, ghost, host and results flows. Distinguish scripted game paths from injected edge states.
- [x] Run the independent Sol review, three-person council, unit tests, lint, production build and mobile browser suite.
- [ ] Verify server behavior on real phones and observe uncoached groups. See [playtest priorities](../FUTURE_IMPROVEMENTS.md).

## Council decisions

The new player wanted the table to talk before seeing targets. The game designer pointed out that immediate voting could close the day before any conversation. The returning host wanted the timer and host controls to respect the same boundary. Day now names the first speaker and opens voting automatically after ten seconds, or five in Blitz. Reloads use the existing deadline.

For a missing device, the host put visible recovery ahead of pacing. The table sees who is missing and when the optional override becomes available. The override requires confirmation and leaves the absent role assigned. The council disagreed on allowing a redeal based only on ready players. One responding phone could decide for everyone, so the current implementation keeps the host in charge of the lobby and rematch. Any seated device can advance an expired phase.

The app keeps private choices silent. A sound or vibration tied to a special action could identify a role to other people at the table.

## Framework verification

The public release at cc268b83da6defab9adaf216d329fb1d6f33aaa3 installed Resonance 2.5.47. The previous sync log reported 2.5.0 but pointed to the 2.4.3 tag. The legacy runtime had a pre-existing Windows fix and remains untouched. Project AGENTS instructions and existing memory were preserved during installation.

The consumer check passed with Git Bash from D:/Programme/Git/bin. It verified 2,187 owned files, compiler dry run, skills, eval integrity and both shell syntaxes. There are 73 skills. The updater wrote 2,031 files and retired three. Its complete local journal is in .resonance/updates/ae1c6e89833747d8bb7f942f2b3910a7 with 289 fallback copies. An additional 76 legacy originals, including generated launchers, earlier skill files and line-ending variants, are archived under .resonance/updates/legacy-1215.

For rollback, preserve any newer edits first. Run the pinned 2.5.47 resonance_update.py with --target . --rollback .resonance/updates/ae1c6e89833747d8bb7f942f2b3910a7, then restore the mirrored paths under legacy-1215 to the project root. The historic adoption manifest was created during this migration. Keep the local archives until the upgrade has been accepted.
