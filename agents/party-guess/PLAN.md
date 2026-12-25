# Party guessing implementation plan

**Goal:** Play ten doodles alone or in a five-seat preview, using the same screen as a room.

**Architecture:** `GuessGame` owns a local referee. Only a public `Room`, current feed and callbacks reach `GuessStage`. The canvas follows the room clock; a CSS grid follows the visible viewport.

**Tech stack:** React, TypeScript, perfect-freehand, Web Audio, Playwright and Vite. Execute inline.

**Spec:** [Brief](BRIEF.md), [game rules](../../docs/GUESS.md), [style](../ui/STYLE.md). Covers M5, M9, M10 and M14 without editing the shared backlog.

## Global constraints

Only brief paths. No packages, services, live 3D or repository operations. Under 600 KB, 14 px text, 44 px controls. One browser, two visual rounds.

## Review focus

Check private answers, repeated submissions, missed steps, multiword hints and keyboard height.

### 1. Play

- [x] Write `tests/guessui.mjs` first. Run against the old demo to catch missing tiles. Use real fixtures and a controlled clock for both matches.
- [x] In `web/src/guess/`, keep matching in `shared/guess`, add five-step scoring, robot bonus, near misses, bot events, four-second reveal and replay without repeats. Check transitions and score totals.

### 2. Show

- [x] Build `GuessStage.tsx` around `[places | taped paper | guesses]` with blanks and entry below. Stack the badges over the sheet on phones. Reuse the mock's navy ink, gold key, cream backing, mint solves, Lilita and Patrick Hand.
- [x] Adapt `GuessRound.tsx` for timed ink. Add the canyon, clay cutouts, live score feedback and reduced motion. Test all six sizes plus 390 x 480.
- [x] Wire `guess.html`, `demo.tsx`, `Credits.tsx` and `credits.css`. Check links from the standalone title and results.

### 3. Verify

- [x] Inspect sheets, fix the worst issues together, confirm once. Run `node tests/guess.mjs`, `node tests/guessui.mjs` and `npx tsc --noEmit` in web for the type check. Record evidence and integration needs in `PROGRESS.md`.
