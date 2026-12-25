# Brief: make the new race playable in the browser
The physics are finished and pass: bends, hills, 12 solid obstacles, jumps, shoves, bots, 320 races on random courses with nobody stuck. Nothing is on screen yet. That is your job.

Write only: `web/src/Race.tsx`, `web/src/Snowplay.tsx`, `web/src/course/*` (not `course/scene/`, and leave `mix.js`), `web/src/sim.js`, `web/src/sim.d.ts`, `web/src/Controls.tsx`, `web/src/controls.css`, `web/race.html` and its entry file, `tests/`, `agents/race2/PROGRESS.md`. Read `agents/RULES.md`, `agents/race/BRIEF.md`, `agents/race/PROGRESS.md`, `lab/track/DESIGN.md`, `agents/worlds/PROGRESS.md`, `agents/ui/STYLE.md` (race part) and `agents/ui/shots/844-race.png`, `lab/phone/FINDINGS.md`. The mode you run in refuses commands that delete files and cannot ask questions: never delete, overwrite instead, and if a step is refused do the rest and note it.

**Within your first 20 minutes have a rough playable `web/race.html`**, then improve it. Write PROGRESS.md as you go.

1. `sim.d.ts` and types for the course files.
2. **`Race.tsx` on the new road**, 1 to 5 racers, with `makeRace`, `followCamera` and the scenery: `Scene` from `web/src/course/scene/index.tsx` (another agent is improving its models now; use its props, do not edit it). Obstacles on screen must stand exactly where the physics has them: the scene is moving to the same `pose(o, t)`; until then draw plain shapes from `PARTS` with `?shapes`. Keep what the current race already gives: clay skins, voices, start countdown, sounds, commentary, results data. The solo game must run the new race.
3. **Hits must feel good:** squash, dust or snow burst, short camera kick, sound, a dizzy moment, quick recovery. Jumps get a stretch, a shadow on the ground and a landing puff. Launch pads get the biggest cheer. Pool everything.
4. **Finish:** the arch stands on the line at `road.length`. The race ends for a racer when its body crosses under it; it runs on, slows and celebrates.
5. **Phone controls:** drag on the left half to steer, Jump and Sprint on the lower right, 64 px or more. Runs by itself, gears change by themselves. Keyboard on a laptop. Position and a progress line at the top. No text over the road.
6. **Courses:** `?course=desert|mountain` and `?seed=7` through `mix(world, seed)`; a "New course" button on `race.html`.
7. **Phones must cope.** Physics budget: five racers under 6 ms a frame on this laptop, measured and written down; if over, skip shoves between far racers and simplify collision shapes far from racers before touching anything visible. Everything drawn: under 100,000 triangles and 110 draws. Drop quality automatically on slow frames; never slow the race clock.

**Done when:** `race.html` and the solo game play from start to podium at 390 x 844, 844 x 390 and 1280 x 720, checked in screenshots and by a robot player in the browser; both courses and 3 random seeds each have a finish; `tests/{course,mix,obstacles,odd,parity,race,mixrace}.mjs` pass (run them side by side, they take under a minute each); `npx tsc --noEmit` passes; frame cost is recorded.
