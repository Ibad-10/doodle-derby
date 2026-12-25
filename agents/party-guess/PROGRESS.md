# Guess the Doodle

Open `/guess.html` for solo, `/guess.html?room=5` for four pretend opponents, or `/guess.html#title` for the standalone title. Both matches start immediately. Leave returns to the title.

## What changed

| Complaint | What to look for | Picture |
| --- | --- | --- |
| Too much empty space on the laptop | The paper takes about two thirds of the height. A canyon, drifting clouds and clay spectators fill the edges. | [Three laptop sizes](shots/sizes.jpg) |
| Score and streak sat still | Coins drop at each step. Points fly to the badges and count up. The flame changes colour and sound at 2, 3 and 5. The next miss puts it out. | [Last step, five in a row and a miss](shots/solo.jpg) |
| No letter blanks | The two words have a gap. The hint is green and the typed letter is blue. A solve checks the empty tiles until the answer can flip in. | [Typing with the keyboard space removed](shots/sizes.jpg) |
| No players or solve order | The left column ranks players by score. Ticks and green cards show who solved first and second. Phones use a row of faces and speech bubbles. | [Seats, guesses and places](shots/sizes.jpg) |
| Second demo was triangles | The second demo plays a full match. The bots guess, miss, solve, disconnect and return. | [Five-player match](shots/party.jpg) |
| Credit covered the game | Credits opens from the standalone title and results. No attribution appears during play. | [Title, results and Credits](shots/solo.jpg) |

![Seven viewport sizes](shots/sizes.jpg)
![Five-player match](shots/party.jpg)
![Solo match](shots/solo.jpg)

`GuessGame` uses the existing 200 drawings and passes a `Room` to `GuessStage`. The local referee uses the shared spelling judge, five four-second steps worth 500 to 100, a 50-point robot bonus, up to 80 for near misses and a four-second reveal. Solo can reveal early. Both modes use the same results page. The solo best stays in the browser when storage is available.

## Checks

From the repository root, exit 0:

```text
> node tests/guess.mjs
guess matching and scoring pass
> node tests/guessui.mjs
Solo: ten doodles, hints, privacy, focus, scores, seven layouts, credits and replay passed
Five players: ten doodles, hints, privacy, focus, scores, seven layouts, credits and replay passed
Production transfer including full deck (gzip text, raw fonts and images): 337432 bytes
```

From `web/`, `npx tsc --noEmit` exited 0 with no output.

The browser test builds in memory, uses one headless Chromium and closes it in `finally`. No server or external requests. It plays ten selected real drawings in each mode with a controlled clock. It checks the page for the answer before reveal, submits right and wrong guesses, checks that the input clears and keeps focus, checks points and streaks, and tries reduced motion on replay. Geometry checks cover 390 x 844, 844 x 390, 1280 x 720, 360 x 640, 390 x 480, 1717 x 1317 and 1920 x 1080. The size estimate counts the full 154,968-byte deck rather than just the ten samples.

The original screen failed the eight-blank check with zero tiles. In the first visual pass, early solo solves showed 100 instead of 500 on the stack. The test reproduced it. The reveal now uses the original prize clock. The second pass confirmed the fix and the phone status changes.

## Art and sound

No new packages or external downloads. The original canyon SVG is 3,336 bytes. The three resized clay cutouts from `agents/ui/shots/art` are 9,678, 10,870 and 5,954 bytes. The face shapes and colours come from the UI mock. The screen uses the existing Lilita One and Patrick Hand fonts (SIL OFL 1.1), perfect-freehand (MIT), Google's [Quick, Draw!](https://github.com/googlecreativelab/quickdraw-dataset) data ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)) and synthesized Web Audio cues. No 3D scene runs here.

## Still weak

- The old fixture has ordered points but no timestamps. Ink speed follows stroke length. The offline robot uses a short thought list per subject. Offline near misses use those related words plus spelling, so scores can differ from the room's larger list. The first offbeat miss stands in for the funniest one.
- The offline deck contains answers by design. The tests check the rendered page, not network secrecy. Only the room referee can keep the answer off a real player's device.
- The 390 x 480 check simulates the space left by a keyboard. No physical phone, screen reader or live room was available in this pass. In short landscape the drawing is smaller, and the log scrolls. A still can catch a flying score crossing a card.

## Needs from others

- Main title owner: link Credits to `/guess.html#credits` or render `Credits` with `onBack`. The main title and production entry configuration are outside this brief. Include `guess.html` in the site build if using the standalone URL.
- Room owner: mount `GuessStage` from `web/src/guess/GuessStage.tsx` instead of the party preview. Pass `room`, `you`, the current doodle's guess/reaction `feed`, `now={() => client.now()}`, `onGuess(text)`, `onReact(emoji)` and `onLeave`. Pass `onAgain` for host replay. Clear the feed between drawings. Keep answer filtering, the 40-character limit and scoring on the server.
- Confirm the music rights for the bundled title and race loops. The credits files give no separate music licence, so the page links the tracks without claiming one.
