# Brief: Guess the Doodle
Write only `shared/guess.ts`, `web/src/guess/**`, `web/guess.html`, `web/public/fixtures/guess.json`, `web/tools/make-guess.mjs`, `tests/guess.mjs` and `agents/guess/PROGRESS.md`.

1. `shared/guess.ts`, pure and test-first: `judge(guess, answer): 'right' | 'close' | 'wrong'` (ignores case, accents, articles, plurals, small typos in longer words, and knows a short synonym list; "cat" must not match "car"), `levelOf(confidence)`: easy at 0.75 or more, medium at 0.4, hard below, `guessPoints(level, msLeft, msTotal)`: up to 50, 100 or 150, half of it for speed.
2. A set of about 200 doodles from Google's Quick, Draw! simplified data (CC BY 4.0, keep the key ids and the credit). Strokes scaled to 512 x 512 in the `Stroke` form of `shared/protocol.ts`. Choose recognisable words and child-safe ones only; look at contact sheets and drop bad drawings. Give each a level: your own judgement for now, and say so. Keep the file under 400 KB. Answers in this file are fine for solo play; it is not used for scoring in rooms.
3. `<GuessRound doodle now onGuess feed solved mine />`: the doodle redraws itself stroke by stroke in time with the clock it is given, with a guess box that stays above a phone keyboard, "close!" feedback, others' guesses floating by, and the answer reveal with a small celebration. The artist sees their own doodle being guessed instead of a box. It must also work as a layer over a moving 3D background.
4. `<GuessGame onExit onRace />`: the stand-alone mode for one person. Ten doodles, getting harder, a streak, a score, a finish screen with a share text and a "Now draw your own and race it" button. No server needed.
5. `web/guess.html` is a small page that shows both with sample data.

Look: the game's own chunky crayon and papercraft style. Read `web/src/Draw.tsx`, `Crayon.ts` and `style.css`. Make the drawing motion feel hand-made: varied speed, a visible pen, short pauses between strokes.

**Done when:** `node tests/guess.mjs` covers matching and scoring, `npx tsc --noEmit` passes, and a full stand-alone game has been played in a browser at phone size with screenshots you have looked at.
