# What makes a game worth playing twice?

A design test for WolfGang, December 2026. These are working hypotheses. A feature earns its place by changing what a person can do, understand, feel or say.

## Twelve tests for a social deduction game

| Quality | Ask at the table | WolfGang design decision | Evidence to collect |
| --- | --- | --- | --- |
| A promise you can explain | Can a friend invite me in one sentence? | Everyone gets a phone. Someone at this table is lying. One person starts a room. | Can a guest join without seeing the host’s screen? |
| A meaningful first move | Does something I do matter before I can lose? | Four-player Classic starts with a wolf choosing a speaker, a Seer check and two private guesses. | Did each person understand their choice? Did all four speak before voting? |
| Legible cause and effect | Can I tell what changed and why? | Show the outcome at the next phase and keep completed vote counts in a public record. Separate the jury tally from the first vote. | After a tie, can players correctly say why somebody stayed? |
| Agency under uncertainty | Could I make a different choice for a reason? | The wolf can frame a rival or choose themselves. A Seer can withhold a clue or risk a public claim. | Listen for two different plausible interpretations of one event. |
| Social friction worth having | Are we debating evidence or fighting the interface? | Give a named player a question. Remove ballots at the start of discussion. Give two tied finalists a short defense. | How often is the first question about a suspicion rather than a button? |
| Fairness and counterplay | Can an apparently losing side still make a clever play? | End an impossible two-person hunt. Give a tied suspect a chance to change someone’s mind. Keep speaker identity ambiguous. | Record results by count and side. Do not equate equal win rates with fun. |
| Pacing and anticipation | Is there something to look forward to during a wait? | Forecast privately, give the next action on confirmation, close completed daytime ballots and let a connected phone advance an expired phase. | Count idle seconds, timeout decisions and waits for disconnected seats separately. |
| Surprise with boundaries | Did a twist follow rules I could have known? | Explain who acts, which votes count, tie rules, mode exceptions and what happens at zero. Never invent a culprit for a timeout. | Ask what players expected just before the reveal. |
| A place for every person | Can the quiet player, first casualty and nonhost still participate? | Rotate speaking cues, let ghosts predict an outcome without affecting votes, let guests signal another game. | Track participation by person, particularly after elimination. |
| A readable physical ritual | Does the game tell us when to look up, look down and protect the screen? | Private cards, shared speaker cue, distinct night and daylight palettes, quiet inputs, named confirmation. | Test in a loud room, at low brightness and using a screen reader. |
| A satisfying ending | Can I retell the decisive moment? | Keep the decisive vote, role reveal and full public sequence together. Let the group compare stories before leaving. | Can two people independently recount the turning point? |
| A fresh second attempt | Can I try a different idea without paying the setup cost again? | Preserve seats. Let the host choose a different mode in the same room and show everyone the revised rules. | Does a second game start voluntarily? Did anyone have to enter their name twice? |

## Where repeated play breaks

**The dominant speaker.** A named opener redistributes the first turn, but ten seconds may not protect a quiet player. Test a table where one person interrupts and another has never played. If the quieter person keeps missing their chance, lengthen the floor before adding another screen.

**The solved bluff.** If the wolf could only choose a villager, a speaker would have proof of innocence. Letting the wolf choose themselves gives a bluff and a counter-bluff. A missed pick has to look different from a deliberate one. Keep the public explanation free of private checks.

**The tied table.** A 2 to 2 vote may be the most exciting moment of a game. Simply discarding it loses both accusations. In Classic with at least four valid votes, exactly two leaders get a defense. The other living players decide. Both finalists would be forced to vote for each other, so asking them to tap again would add effort without agency. A second tie spares both. A broad split skips the runoff. If this routinely rewards silence or feels slow, keep the first tally and use it to start tomorrow’s conversation instead.

**The person who already lost.** Telling them to stay quiet for ten minutes is costly. A private guess gives a small stake without giving away a teammate or changing the result. If ghosts still leave, test a shorter no-elimination mode with the same group. Do not assume a guess is equivalent to being alive.

**The host with a low battery.** Disconnecting cannot safely mean quitting. Preserve the seat on its original device. Test a missing host separately in lobby, preparation, timed play and results. The fallback for timed play does not solve permanent loss of the host device. No silent promotion based on a network timeout.

**The large table.** A 20-person ballot is a different physical problem from four choices. Keep confirmation in reach, long names legible and the clock visible. Test paired wolves who disagree, a late Hunter decision, two simultaneous reconnects and a user joining with an old link.

**The trust boundary.** Public totals should never identify individual voters in the display. They can still be inferred in small groups. Shared Firestore documents contain hidden state. The private UI helps friends avoid accidental disclosure and does not provide server-enforced secrecy.

## A practical comparison

Use two new four-person groups and one experienced group of six to eight. Counterbalance which version goes first where possible. Give the same invitation and no live coaching. Observe who speaks, missed actions, waits, recovery and voluntary rematches. Ask separately which moment they would tell a friend about, which action they regretted, and what they thought would happen. A memorable mistake with understandable consequences is useful. A mistaken tap or a forgotten rule is a design cost. Three groups can reveal failure modes but cannot establish a retention rate.

## Screen review and release decisions

| Screen or state | Main job | Design decision and check |
| --- | --- | --- |
| Home, invitation and return | Find the right table | Put saved seats and the four-letter code on the entry path. Invalid codes and expired rooms explain what to check. Test direct links and hard reloads. |
| Create and join | Take a distinct seat | Show the name, avatar and relevant mode before entry. Check duplicate attempts, missing rooms and an unknown device. |
| Lobby and mode editor | Agree on the next game | Show the code and constraints. Only apply a change against the roster shown. Wait for the host snapshot before enabling another edit. |
| Rules and legal | Answer a specific question without trapping the reader | Keep rules expandable and legal information separately reachable. Check return navigation. |
| Deal, private role, waiting | Learn the goal in private before time starts | Center the identity. Left-align the goal and highlight the ability. Keep the special opening in supporting text. Show readiness and missing names. Test backgrounding and dismissal. |
| Night, selection, receipt | Make one discreet decision | Blue phase marker, named confirmation and visible receipt. Keep the Seer clue behind the private card. Check a self-nominating wolf and multiple wolves who disagree. |
| Dawn and discussion | Give someone a concrete reason to talk | Show the consequence and first speaker. Give listeners a question of their own. Keep the countdown visible. |
| Ballot, defense and jury | Resolve disagreement fairly | Put the names ahead of optional tie detail in visual priority. Separate nominees from the jury. Report abstention separately from a tied jury. |
| Hunter, spectator and record | Explain who still acts | Give the Hunter a bounded reply. A spectator prediction has no effect on a ballot. Show totals only after closure. |
| Win, loss, eliminated teammate | Understand the outcome and retell it | Show personal result, winning side, cause, decisive action and all roles. Reserve the trophy for winners. Check both teams as host and guest. |
| Replay and missing host | Keep one table together | Anyone can request or withdraw. Only the host reopens the lobby. Requests do not reserve or release seats. If the host cannot return, a guest can open a different room. |
| Lobby after replay | Preserve a conversation in progress | Provide the previous verdict in the same open view, without active replay controls. Navigation away, refresh or the next deal clears this local view. |
| Offline, leave and return | Recover the original seat | Distinguish an unavailable room from an interrupted connection. Joining from another browser cannot prove identity. Test host recovery and competing timeout handlers. |

The three reviewer perspectives agreed to keep the shared restart under host control. A guest request carries social information. It must not move everybody's screen. A network timeout cannot distinguish a departed host from a phone switching networks.

Evidence includes narrow Chromium captures, English and German flows, role and state tests, and local Firebase contention simulations. Screenshots do not establish comprehension, formal accessibility compliance or real-world network reliability.
