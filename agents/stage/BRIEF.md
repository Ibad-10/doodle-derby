# Brief: a landing page that is fun, and a results screen that is a show
Read `agents/RULES.md`, `docs/FEATURES.md`, `agents/ui/STYLE.md`, `agents/ui/REVIEW.md` and its shots, `agents/worlds/PROGRESS.md`, `agents/camp/PROGRESS.md`, `lab/phone/FINDINGS.md`.

Write only: `web/src/party/Title.tsx`, `web/src/party/Finish.tsx`, `web/src/party/Share.tsx`, new files in `web/src/stage/`, `web/src/Results.tsx`, `web/src/Podium.tsx`, `web/src/Parade.tsx`, `web/src/parade.css`, the title and results parts of `web/src/main.tsx` and `web/src/party/party.css`, `web/stage.html`, `tests/stage.mjs`, `agents/stage/PROGRESS.md`. Others are changing the race, `course/scene/`, `rooms/` and `guess/`; import from them, never edit them. The safe mode you run in refuses commands that delete files and cannot ask questions: overwrite instead and carry on.

What the owner said after playing: the results board is "very cluttered"; the landing page is "really empty", they do not want the old one back, they want "something more animating, something more fun". Less Christmas, less text, more movement. The final race video behind the title comes once obstacles and tracks are done, so make the scene take the real course and obstacles through one import that can be swapped.

## 1. Landing page: a little world where something is always happening
- Fills the screen with the new desert, changing to the snow mountain (`Scene` from `web/src/course/scene`), not a card on an empty hill.
- **The trick of the game, on a loop, in about 8 seconds:** a pencil scribbles a wonky animal on a sheet of paper, the drawing wriggles off the page, pops into its clay double and runs off down the course. Then another animal. Use the game's four clay animals and their real drawings, with their real recorded walks where possible.
- **Visitors can play before pressing Play:** the paper says "Draw something!". Any scribble comes alive the same way using `doodle-skin.js` (no server, no cost), and joins the runners. This is the thing people will film. It must work with a finger.
- Small surprises: animals react when tapped (jump, sneeze, look at you), one trips, a boulder with a face peeks in, the letters of the title wobble when bumped. Never a long still moment.
- One huge Play button, then Create room, Join, Guess the Doodle. Name is asked for only when making or joining a room. Everything readable over the moving scene.
- Title and buttons usable within 1.5 s; the scene arrives after without anything jumping. At most 3 MB before the first tap. Phones get the scene too, in low quality; still picture for reduced motion.

## 2. Results: a show, then one choice
- **Beat 1, the podium, full screen, in the race's own world:** clay animals big (the winner at least a third of the screen height), jumping, sulking, falling off the step. One big line: "You came 3rd!". Time small. Confetti only for the top three.
- **Beat 2:** each animal's drawing swings in beside it with its place and player badge. No table, no yellow note on screen.
- **One main button: "Race again".** One smaller: Share. Everything else in a single "More" menu: new riddle, coach's tips, coach's notebook, my creatures, home. **Keep every feature that exists today**, only move it. The coach's advice becomes one short line in a speech bubble, tap for the rest.
- 1 to 5 racers, long names, the player anywhere in the order, did not finish. At 390 x 844 the whole thing fits without scrolling.

Rough version of both first, then look at pictures closely, at most two improvement rounds. `web/stage.html` shows both with a state picker.

**Done when:** screenshots looked at in both worlds at 390 x 844, 844 x 390 and 1280 x 720; `tests/stage.mjs` draws a scribble on the title with a finger and sees it run, opens every item in More, and checks sizes of buttons (44 px) and text (14 px or more); `npx tsc --noEmit` passes; bytes before first tap and triangles recorded (under 100,000).
