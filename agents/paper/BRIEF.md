# Brief: a drawing screen that is a joy on a phone
Read `agents/RULES.md`, `docs/FEATURES.md`, `agents/ui/PROGRESS.md` (the approved new look) and look at the guessing screen (`web/src/guess/`), which already has that look. Work only on: `web/src/Draw.tsx`, `web/src/draw.css`, new files in `web/src/draw/`, `tests/draw.mjs`, `agents/paper/**`. `Draw` and `Riddle` are used by the solo game (`main.tsx`) and by rooms (`party/Party.tsx`, prop `clock`): keep their props and the `Art` they return exactly. Never delete files: overwrite. No git.

The owner tried it on a phone: "it's really compact and it's difficult to draw". The paper is 354 px square there, about 42% of the height, and 20 tools are partly or fully off the side.

1. **Paper first.** On a phone held upright it is as wide as the screen and at least 60% of the height; sideways it takes the full height. On a computer it is big too, never a small card in empty space.
2. **Tools by the thumb:** pen, fill, eraser, undo and colours always visible, at least 48 px. Everything else that exists today stays, in a drawer that slides up. Remove no feature, voice recording included.
3. **Fingers:** pinch to zoom and two fingers to move, palm ignored while a pen or finger draws, smooth lines, small gaps closed so that fill does not leak, undo by two-finger tap. Drawing never scrolls or zooms the page. No lost strokes when the browser bar slides away or the phone turns.
4. **Riddle:** one short line and pictures of the ground, not 65 words. Desert or snow behind it to match the course. No Christmas anywhere, no Santa.
5. **Feel:** pencil scratch sound, the paper lands with a bump, tools squash when pressed, the clock becomes urgent in the last ten seconds without stealing space. On Done the drawing lifts off the paper towards the next screen. Reduced motion respected.
6. Nothing smaller than 14 px.

**Done when:** `tests/draw.mjs` checks with real touch events at 360x640, 390x844, 844x390, 768x1024, 1280x720 and 1717x1317: paper size, every tool reachable and at least 44 px, pinch, two-finger undo, fill without leaks, turn of the phone keeps the drawing, and the same `Art` as before for the same strokes. `npx tsc --noEmit` passes. Before and after pictures in `agents/paper/shots/`; two visual rounds at most. Finish with `agents/paper/PROGRESS.md`: what works, real test output, what is weak.
