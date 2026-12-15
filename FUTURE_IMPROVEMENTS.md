# WolfGang playtest priorities

The outcome is a table that chooses another round. The browser suite checks whether the software permits that choice. Only a group can tell us whether they want it.

## Now, before a public release

1. **Reliability, one day.** Run the same room on four real phones against an isolated Firestore project with the proposed rules. Switch a host from Wi-Fi to mobile data, lock the screen across a deadline, close a guest tab during a vote and reopen it. Repeat with iOS Safari and Android Chrome. Require one seat per person, one transition per deadline and identical results. Capture the SDK error, phase, time to recover and browser if any step fails. Never log names or secret choices.
2. **First game, two evenings.** Watch three groups of new players start Classic without coaching. Ask each player privately what team they are on, what they should do now and how to win. Record time to first lobby, requests for help, missed actions, and whether a second game starts voluntarily. Proposed acceptance targets are zero lost seats, zero facilitator interventions and at least two of three groups starting again. These are targets, not measured outcomes.
3. **Trust, several days for design and weeks for implementation.** Anyone with room access currently receives the whole document. Before opening the game to strangers, give each seat a server-verified identity, deliver roles and votes privately, enforce valid moves on the server and use server time for deadlines. Test denial of other players’ reads and writes. The existing display controls protect against casual glances only.

## Next, based on the playtests

1. **Recovery, several days.** If phones often disappear permanently, test a host handoff with an explicit group vote and a server lease. Measure abandoned lobbies and rematches. A short disconnect must never eliminate a player or transfer a seat. A new browser needs a private recovery credential, since a name and a public room code prove nothing.
2. **Pacing, one evening per variant.** Compare the current 10-second opening discussion with a longer one at crowded tables. Count how many people speak before voting. Test Blitz separately at five seconds. Keep the shortest interval that produces a real exchange.
3. **Night, one day.** Test whether the optional prediction makes villagers feel involved without giving away roles. Watch for idle players, accidental potion use and whether people understand that predictions do not count as votes.
4. **Performance, one day.** Measure cold start on an older phone over cellular data. The main bundle is about 200 kB compressed. Split Firestore and game routes only if a measured delay warrants the extra request.

## Later

Test a one-night, one-verdict mode if eliminated players report too much waiting. Give it a distinct rule and measure voluntary replay against Classic. Defer points, streaks and additional roles until first-time groups can finish a game unaided.
