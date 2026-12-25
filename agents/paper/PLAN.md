# Paper implementation plan

Goal: make the drawing surface the biggest thing under a player's thumb (M9).
Use the existing React board, perfect-freehand and local Playwright. The square
512 drawing stays put. Move a window over it instead of stretching the animal.
The brief and agent rules set the file limits and checks.

Portrait: `[home | clue + clock | sound] / [paper] / [colours | tools | Done]`.
Landscape: `[clue + clock] [paper] [colours + tools + Done]`. Use the guessing
screen's ink #172d4b, paper #fff5db, sun #ffce46, warning #a72b40 and white.
Lilita marks actions, Patrick carries the clue. Keep the centre clean.

1. In `tests/draw.mjs`, capture the old `Art` for fixed touch strokes and the
   six old layouts. Show the old phone fails the paper and target checks.
2. In `web/src/Draw.tsx` and `web/src/draw/`, separate a tap from a drag
   before filling or telling a room. Check a second contact during a stroke,
   cancelled input, a two-finger tap with Fill, resizing and a room timeout.
3. In `web/src/draw.css` and the components, fit the tools, a slide-up drawer
   and illustrated course to both orientations. Keep the training recorder
   in its existing flow. Check the full surface and reduced motion.
4. Inspect the pictures together, fix the biggest issues, then confirm with
   `node tests/draw.mjs` and `npx tsc --noEmit` in `web`. Record the evidence
   and remaining device checks in `PROGRESS.md`. No shared files or commits.
