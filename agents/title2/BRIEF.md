# Brief: the title shows a real race on the real track
Starts after `agents/race2` is merged. Write only: `web/src/stage/**`, `tests/stage.mjs`, `agents/title2/**`. Read `agents/RULES.md`, `agents/stage/PROGRESS.md`, `agents/race2/PROGRESS.md`. Never delete files: overwrite.

The owner likes "Draw something!" but says the animals run beside the track as flat pictures. They want them on the track.

1. Behind the title, five clay animals race along the actual course, through the actual obstacles: tripping, launched, painted, overtaking. Play back a **recorded** race (poses from the real physics, saved to a small file for each world, at most 250 KB), so no physics engine is loaded before the first tap. Must be easy to record again when obstacles change: one command.
2. The camera is a TV camera: in front of the pack, low beside a bend, high over a jump, changing every few seconds. The logo, buttons and paper never cover the leader.
3. The visitor's scribble inflates, jumps off the paper **onto the road**, lands with a bump and joins the pack in the 3D scene with the same light and shadow, waddling, then falls behind or gets hit by something funny. It stays until they draw again. Tapping any runner makes it jump.
4. On phones the paper sits low and the track fills the upper half. Works from 360x640 to 1920x1080 and on the owner's 1717x1317 window. Nothing may be oversized there.
5. Play is ready in 1.5 s on a quiet computer and at most 3 MB is loaded before the first tap; weak phones get two runners and low quality; reduced motion gets a still.

**Done when:** `node tests/stage.mjs` and `npx tsc --noEmit` pass, with new checks that every runner is on the road and none hides under a button, and shots are in `agents/title2/shots/`.
