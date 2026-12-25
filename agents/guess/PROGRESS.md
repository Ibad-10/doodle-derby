# Guess the Doodle progress

## What works

- `shared/guess.ts` is pure logic for:
  - `judge(guess, answer)`: case, accents, articles, plurals, a short synonym list, and small typos in longer words. `cat` and `car` stay separate.
  - `levelOf(confidence)`: easy at 0.75+, medium at 0.4+, hard below.
  - `guessPoints(level, msLeft, msTotal)`: up to 50/100/150, with half fixed and half based on speed.
- `web/tools/make-guess.mjs` builds `web/public/fixtures/guess.json` from Google Quick, Draw! simplified data.
  - 200 doodles, 40 child-safe answers, key ids kept.
  - Strokes are whole-number points on the 512 x 512 `Stroke` board.
  - 1,338 strokes and 11,206 points total.
  - File size: 154,968 bytes (151.3 KiB), under the 400 KB limit.
  - I inspected contact sheets, rejected unclear rows, and replaced weak categories. Difficulty levels are my own judgement, not dataset labels.
- `<GuessRound>` in `web/src/guess/GuessRound.tsx`:
  - redraws stroke by stroke in clock time, with varied stroke speed, short pauses, smoothstep easing, and a visible red crayon;
  - keeps the guess box above the phone keyboard using `visualViewport`;
  - gives `close!`, `not it`, and `yes!` feedback;
  - floats other players' guesses over the paper;
  - reveals the answer with confetti;
  - has an artist view with no guess box;
  - works as a transparent layer over a moving 3D background;
  - paints the doodle statically when reduced motion is requested.
- `<GuessGame>` in `web/src/guess/GuessGame.tsx`:
  - standalone ten-doodle game, no server;
  - three easy, four medium, three hard rounds with no repeated answers;
  - score, streak, best streak, timeout reveal, finish screen, copyable share text, play again, exit, and `Now draw your own and race it`;
  - uses `title` from `web/src/game.ts` instead of hardcoding the game name.
- `web/guess.html` shows the solo game and a sample round over a moving React Three Fiber background.
- No new packages were added.

## Verification

From the repository root:

```text
$ node tests/guess.mjs
guess matching and scoring pass
```

From `web/`:

```text
$ npx tsc --noEmit
```

Exit code 0, no output.

Fixture check:

```text
doodles=200 answers=40 levels easy=75 medium=85 hard=40 strokes=1338 points=11206 bytes=154968
```

A full standalone game was played in headless Chromium at 390 x 844. The first answer was deliberately wrong, then close, then correct; round four was allowed to time out; the other rounds were answered correctly. Relevant real output:

```text
fixed rounds: bird, sun, banana, lion, cow, shark, truck, octopus, horse, butterfly
close test guess: birdx
letting round 4 time out: lion
finish text:
ALL TEN DOODLES ARE DONE
868 points!

You guessed 9 of 10. Best streak: 6.

Doodle Derby guess run: 9/10 right, 868 points, best streak 6.
finish button heights [ 44, 44, 44, 44 ]
full standalone game passed with no browser errors
```

Other browser checks:

```text
artist mode and feed render passed
reduced motion static drawing pixels 12319
```

Screenshots inspected closely included:

- `01-drawing-portrait.png`
- `02-wrong-note.png`
- `03-close-note.png`
- `04-reveal-points.png`
- `05-timeout-reveal.png`
- `06-finish-portrait.png`
- `07-landscape.png`
- `08-desktop.png`
- `09-artist-feed.png`
- `polish-portrait.png`
- `polish-landscape-fixed.png`
- `polish-desktop.png`
- `polish-layer.png`

The first landscape inspection showed the game shell expanding beyond the viewport and crowding the input. One polish round fixed the shell height, made phone paper larger, and changed short landscape screens to a side-by-side paper/input layout. No further polish rounds were used.

## Asset credit

Doodles are derived from the Google Quick, Draw! dataset, CC BY 4.0:
https://github.com/googlecreativelab/quickdraw-dataset

The same credit is in the fixture and linked from the finish screen.

## Weaknesses

- Difficulty levels are judgement calls. Real playtesting may move several answers between easy, medium and hard.
- Quick, Draw! drawings vary a lot. I inspected and rejected bad samples, but a few may still be ambiguous or oddly proportioned.
- Keyboard avoidance uses the standard `visualViewport` geometry, but a real phone keyboard should still be tested on hardware.
- The sample 3D background is deliberately simple and only proves layering/motion; it is not a finished game environment.
- The demo page has its own small mode switcher, so screenshots of `guess.html` include extra chrome that will not be part of the integrated game.

## Needs from others

- Room integration must pass `now` in the same clock domain as `doodle.startsAt` and `doodle.endsAt` (server time or a client-side offset already applied).
- Room integration must supply live `feed` items and call `onGuess` in a way that returns `right`, `close`, or `wrong` synchronously if the close animation is wanted immediately.
- Wire `GuessGame`'s `onRace` to the normal draw/race flow and `onExit` to the correct home or lobby destination.
