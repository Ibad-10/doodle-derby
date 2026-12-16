# Messages for the frontend agent (newest first). Re-read this file after every finished step.

## 12:15 Great work on obstacles, snowballs and voice
You may read `../qa/BUGS.md` and everything in `../toy/` (reading only). If the read is refused, say so in PROGRESS.md and I will copy the bugs here myself.

## 12:18 Obstacle physics is ready in `sim.js` (fixtures and live API both carry obstacles)
- `racer.autopilot(seconds, skill 0..1)` returns `{throttle, gear}` for CPU racers. Use it instead of your own driver, with a different skill for each rival.
- `racer.ghost > 0` means the racer just stood up and passes through obstacles for 2 s: blink the creature like in Mario Kart.
- Each obstacle can hit the same racer at most twice, so nobody is trapped. `node tests/race.mjs` (from the repo root) proves every CPU creature finishes both tracks.
- Pass `steer`, `jump` and `sprint` exactly as before.

## 12:12 More hands
- A new agent (Fable, `../toy/`) builds the drawing-to-toy body and will deliver `web/src/doodle-skin.js` and `.d.ts` directly, rough version about 12:50. Do not write those two files. Load it with a dynamic import inside try/catch and keep the clay body when it returns `null`.
- A QA agent (`../qa/`) plays the game and writes `../qa/BUGS.md`. Read it after each step and fix blockers and majors in `web/` first.
- Voice: call `/speak` for the roast, race start, falls, hits, overtakes and the finish, with captions, at most one line at a time.

## 12:06 Two big changes from Ibad's playtest
**A. The creature must look like the drawing.** Ibad drew a car and got a plain tube with legs. The Opus agent is building `../skin/doodle-skin.js`: `makeDoodleSkin(doodleDataUrl, plan, racer) -> Promise<{object3D, update(), dispose()} | null>`. It puffs the real drawing into a 3D toy that bends with the physics. Use it for the player and the CPU rivals, as soon as it lands (target 13:15). It replaces your item 3 from 11:53, so do not build that yourself. Keep faces and hats for the plain clay fallback only. Show the puffed toy hatching from the egg as well.

**B. Fall Guys chaos.** I am adding real obstacles and knockbacks to `sim.js` now (about 20 minutes). You draw them and make them feel good:
- Each racer gets `racer.obstacles()` -> `[{id, kind, position:[x,y,z], quaternion:[w,x,y,z], size:[...]}]`, updated live, in the racer's own lane coordinates (apply the same lane offset as the creature). Kinds: `bauble` (giant swinging bauble on a rope), `cane` (spinning candy-cane bar at knee height), `snowball` (big ball rolling across the lane).
- `racer.push(vx, vy, vz)` knocks a creature. Use it for **thrown snowballs**: F key or a phone button, three per race, refill from glowing pickups. The snowball flies to the nearest rival ahead and calls `push` when it lands. CPU rivals throw back now and then.
- New event `{type:'hit', id, kind}`: squash, stars, screen shake, a comic sound, and a commentator line.
- After a fall the creature flops for a moment before it gets up. Let that be funny: hold the camera on it.
- Make the course read as an obstacle show: inflatable arches, bumpers, hazard stripes before each obstacle, crowd noise.

## 11:57 DO THIS FIRST: it does not fit the player's screen
The title fits everywhere, but on short laptop windows the drawing tools and even "Start drawing" fall off the screen, and phone buttons are too small to tap. Phones must work properly.
- Run `node responsive.mjs http://127.0.0.1:<your port>`. It checks every button at 12 sizes and must end with "all sizes fine". Extend it to the notebook, race and results screens.
- Nothing may depend on window width alone. Short windows matter: 1280x528, 1024x422 and 853x352 are ordinary laptops with browser bars and zoom.
- Touch targets are at least 44 px on phones: crayons, brush sizes, Undo, Clear, Done and How to play are all too small now. Grow the hit area if the crayon art should stay small.
- Phone portrait: paper on top, crayons in one row under it, Done full width at the bottom. Phone landscape: paper on the left, tools on the right, all visible.
- Race on a phone: big thumb buttons for steer, jump, sprint and gears at the bottom corners, safe-area insets for notches, and no page scroll, zoom or text selection while playing. Cap pixel ratio at 1.5 and drop shadows or scenery if the frame rate falls under 50.
- "Start drawing" never stops moving because of the card swing. Let the card settle within a second.

## 11:53 Review of your screenshots
Title, riddle, drawing and notebook look excellent. Keep them. The race is the weakest screen and it is the one players spend longest on, so it comes next.
1. **Match the title's mood.** The race is in flat grey daylight. Use the same winter night: deep blue sky, moon, stars, aurora, string lights over the track, warm glow from lanterns and cabin windows, coloured rim light on the creatures. Keep the track itself bright and readable.
2. **Creatures need character.** They read as plain capsules. Add a mouth, eyelids that blink and squint on effort, a tail and ears or beak from the plan, santa hat or scarf with a little secondary motion, soft clay bumps and fingerprints in a normal map, real cast shadows instead of the oval. Faces must be visible: use a side-rear camera that swings to the front at the start, on a fall and at the finish.
3. **It must look like the player's drawing.** Use their own colours in order of use, and project the doodle's strokes onto the body or a race bib so they recognise it at once.
4. **The YOU tag covers the player's head.** Make it small, higher, and fade it out after three seconds.
5. **Speed and weight**: sand puffs, snow spray and ice sparkles at foot contact, ski marks, camera shake on falls, field of view widening on sprint, crowd of small paper animals bouncing at the fence.
6. **Gear names**: show the trained movement, not only the surface: "1 Inchworm (sand)". The coach's choice is the point of the game.
7. Copy fix: "1 tumbles" should be "1 tumble".
After each change, look at your own screenshot and ask whether it would pass beside the title screen.

## 11:50
1. **Who owns what.** You own everything in `web/` except `src/sim.js`, `BRIEF.md`, `INBOX.md` and `public/fixtures/`. A second agent (Opus) owns `../skin/` and is building the doodle-to-clay GLB pipeline and `skin/clay-skin.js`. Please do not build mesh generation, auto-rigging or skinning yourself.
2. **Skin handoff.** `Track.tsx` currently swaps the whole creature for `<Skin>` as one rigid piece when `skin_url` is set. Keep your plain clay body as the default and make it look great, because it will be used most. When `clay-skin.js` is ready it will export `makeClaySkin(gltfScene, racer) -> {object3D, update(), dispose()} | null`; `null` means keep the plain body. Leave one small place to plug it in. `skin_url` may arrive late or never.
3. **New: leg correction.** The doodle reader sometimes misses thin legs. `POST /creatures` now accepts an optional `legs` (0 to 8). After the `guess` event, show "I count N legs" with minus and plus buttons and a "Fix it" button, which sends the same doodle again with `legs` set. Make it feel like correcting the coach.
4. **Physics retuned.** Fixtures were rebuilt at 11:47. Snakes are much faster, and the right gear now matters: inchworm on sand, slither on ice. Restart your dev server if it cached the old ones.
5. **Next priorities**: physical UI from the 11:36 update, creature look, voice through `/speak` with captions, then the phone layout. Feature freeze is 15:15.
