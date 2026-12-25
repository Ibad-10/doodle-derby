# Progress: Guess the Doodle as its own game in rooms

The server, the data and the client side are done and tested on a local Worker. **One "Done when" point is open: `npx tsc --noEmit` in `web/` still fails**, in a file this brief may not touch (see Needs from others). Nothing was deployed or tried on a real phone, and there is no screen for this mode yet.

## What works
- **Mode `guess`**, 1 to 5 people, no bots: ten doodles, five steps of 4 s, 500 down to 100 points, 50 extra for being faster than the robot, up to 80 for a near miss, 4 s of reveal, an end screen with places and three awards. `start` plays again; `next` goes to the lobby.
- **Joining and leaving.** Somebody new plays from the next doodle; until then `Player.ready` is false. Who drops keeps the place for a minute and the points for the whole match.
- **No reading ahead.** Later strokes, the answer, near misses and later thoughts are not sent before their time. When the robot is right, its text is empty until the end, like a player's.
- **Hints** in both modes: the first letter at 60%, one more at 80%, never more than a third. So "sun" shows one letter and "camel" also only one.
- **`shared/near.ts`**, 39 KB: 100 answers, 3,651 related words, 26 groups. Another word for the same thing ("bunny") counts as right.
- **`rooms/src/doodles.json`**, 381 KB: 100 kinds, 6 drawings each. 240 easy, 210 medium, 150 hard. The robot is right by the end in 420 of 600.
- **No drawing twice** in a room until all 600 are used.
- **Client**: `start(mode)`, `ready(clay)`, `doodleStep()` (step, prize, when it began and ends), `funniest()`, type `EndAward`.

## Tests
In `rooms/`. `npm test` runs three parts one after the other, about a minute and a half in all; no part takes much over a minute. Last run:

```
npm run check                      passes
npx tsc --noEmit   (in web/)       FAILS: 2 errors, both in src/party/fake.ts, "Property 'mode' is missing"
npm run test:rules                 tests 45, pass 45, fail 0, duration_ms 5106
npm run test:match                 tests 2, pass 2, fail 0, duration_ms 19986
npm run test:derby                 tests 6, pass 6, fail 0, duration_ms 65970
node tests/near.mjs                closeness passes: 100 answers, 3651 related words   (also part of test:rules)
```

| Asked for | Test |
|---|---|
| Scoring by step, robot bonus, closest points | `the prize falls from 500 to 100...`, `the robot thinks out loud...`, `closest guess...` |
| No leaks | `whole matches with 1 to 5 people...` compares every message with what may be known at that moment; `5 robots play a whole match...` does it on the Worker |
| Joining and leaving | `joining halfway means...`, `who scored and left...` |
| 1 and 5 players, 5 robots on a local Worker | `test/match.live.test.mjs` |

- All 35 old tests pass, with their checks unchanged. I changed one short time in `live.test.mjs` (`tail` 1500 to 2500 ms). With the old value a bot in the first place needed 4.5 s and the race ended after 4.5 s, so `one player and four bots` failed 1 time in 6. After the change it passed 8 times in 8.
- Running both live files side by side was quicker (70 s) but made tests fail on this laptop, which had about 1 GB free. That is why they run one after the other.
- The live test found a real leak: when the clock moved on by a millisecond inside one event, a whole drawing went out at its start. Fixed, with a test of its own.
- A separate reader reviewed the code. Of 4 points, 2 were fixed (people who scored and left were missing from the results; a clearer error in the drawing tool). Two were left: a guess that happens to name a later doodle is passed on, because nobody can know it is one and hiding it would give it away; the other cannot happen, because a doodle is shorter than the minute a place is kept.

## Choices to check
- **Derby filling (item 5) will seldom be seen.** Bots' doodles count towards the 4, because the old tests ask for four doodles from the row. Ready-made ones therefore only come when several people hand in an empty paper. To see them more often, raise `DOODLES` in `game.ts`, or let them replace the bots' doodles; both mean changing two old tests. They never hold the race up.
- In the derby, ready-made drawings send all strokes at once and pay 50 to 150, like the players' own.
- The robot speaks 2.8 s into a step, after its strokes are drawn.
- "Funniest" and "wildest" mean the real word furthest from the answer. Nonsense never wins.
- "So close!" (spelling) goes only to the one who typed it. Guesses that would give the answer away reach nobody else.

## Weak spots
- **Rhythm.** The simplified data has the order of the strokes but not their speed. The screen has to invent that. The five steps have about the same amount of ink, so long strokes are cut in the middle.
- Levels, thoughts and related words are my own judgement. Nobody has played with them.
- I chose from the ten best-scoring candidates of each kind on contact sheets. Some drawings are still hard to read, such as a few snakes, frogs and hedgehogs.
- The robot often starts with "a letter C?" or "a stick?", because many drawings do start like that.
- No block list for rude words. Wrong guesses are shown to the others.
- After my last small change to `make-doodles.mjs` (the clearer error) I only checked that it still parses. The rebuild was refused here. `doodles.json` was made just before that.

## Needs from others
**Lead**
- `web/src/party/fake.ts`: add `mode: 'derby'` to the two rooms (lines 34 and 101). Then the type check in `web/` should pass.
- `shared/protocol.ts`: add `'eye' | 'robot' | 'wildest'` to `Award.kind`, and `funniest?: { player: string; text: string }` to `Doodle`. The room already sends them.
- `shared/protocol.ts`, comment on `hint`: camel is 'c____'; two letters would be more than a third.
- When `shared/guess.ts` is merged, turn `rooms/src/guess.ts` into the one line at its top and run `npm test`.
- Decide on the derby filling above.

**Screens**
- Draw new strokes when they arrive, in about 2.5 s. When a stroke starts exactly where the last one ended, it is the same pen line.
- `robot` with `right: true` and an empty text means "the robot has it".
- Show `credit` with every ready-made drawing.
- The room does not echo a hidden guess, so show what was typed from the phone itself.
- Never import `shared/near.ts` in `web/`. A test checks it.

## Credits
Drawings: Quick, Draw! dataset by Google, CC BY 4.0, simplified and recognized ones only. Keys are in `rooms/tools/doodles.txt`. No new packages; the contact sheets use `sharp`, which comes with `wrangler`.

## Slips
At the start I ran read-only `git status`, `git log` and `git branch` in the same step as reading the rule against it. Nothing was changed. Downloads and contact sheets (about 50 MB) are still in the system's temp folder, `doodle-derby-doodles`.
