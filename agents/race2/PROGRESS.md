# Progress: the playable race

Done. `web/race.html` and the solo game play the new race from the countdown to the podium or results.

**Read first: until the scenery reads the real `pose(o, t)`, the obstacles you see are not where the physics has them.** That is the toys agent's work (`scene/hazards.ts` still imports the stand-in `scene/pose.ts`). In this copy a player can be hit by something that is drawn elsewhere, in the solo game too. `?shapes` draws the true obstacles as plain shapes. Do not release before that merge.

## What works

- **Try it:** `race.html?course=desert|mountain&seed=7&racers=1..5`. Without a seed it is the hand-made course. "New course" picks a random one. `&shapes` shows the true obstacles, `&stats` puts frame numbers on the canvas for the robot. `?course=` and `?seed=` also work in the solo game, which otherwise takes a random course in the world that suits the animal's training (desert for sand, grass, mud and jelly; mountain for snow and ice).
- **Race:** 1 to 5 racers, clay skins, countdown, commentary, music, sounds and results data as before. Runs by itself, gears change by themselves. Snowballs are kept (sandballs in the desert): three, refilled on new ground, only at somebody up to 14 m ahead.
- **Hits:** squash, a burst in the colour of the ground, a short camera knock, a sound, dizzy stars. Jumps stretch, leave a shadow on the road and land with a puff. A launch pad gets gold, bells and the crowd. All pooled: five draw calls. Reduced motion switches off squash, bursts, knocks, camera swings and hops.
- **Finish:** the line is `road.length`. The animal runs on, slows and hops; the camera ducks under the arch and turns to its face. The result comes 4 s later. The course closes after 120 s.
- **Controls:** drag on the left half, Jump and Sprint at least 72 px. The steering pad lights up on the free side before a collision; Sprint says "Tap!" when a tap gives a boost. Arrows, Space, Shift, F and R on a keyboard. Place and progress line on top; the commentator's line sits in the sky.
- **Slow phones:** picture dots, scenery level and shadows step down by themselves and climb back; the choice is remembered in `localStorage` (`race-picture`). If the race's own work takes over 40% of the time, computer racers far from the player run on without physics (`race.reach`: everybody, 16 m, 8 m, only me). The clock is never slowed.

New files: `course/heat.ts` (rules of one heat), `feel.ts`, `bursts.ts`, `quality.ts`, `Runner.tsx`, `Shapes.tsx`, type files, `src/tryout.tsx` (entry of `race.html`), `tests/heat.mjs`, `tests/cost.mjs`, `tests/drive.mjs`. `Snowplay.tsx` is unchanged: the title parade, podium and garden still use it.

## Faults found and fixed in the physics

- Animals saved before mud existed have no drag for it. The physics blew up at the mud and put them back at the start, for ever. This hit the recorded demo animal, and would hit old saved creatures.
- After any blow-up MuJoCo puts a body at the origin by itself; it now stands up where it was.
- `road.find` lost anybody more than 4 m past the line, so finished animals flickered between two places.

## Tests

From the repository root. `tests/race.mjs` prints exactly the same lines as before my changes to `sim.js`.

```text
node tests/course.mjs      ok mountain 88 m, steepest 8.5 degrees, tightest bend 10.2 m
node tests/mix.mjs         ok 600 different courses
node tests/obstacles.mjs   exit 0
node tests/odd.mjs         exit 0
node tests/parity.mjs      exit 0
node tests/race.mjs        mountain: careful finishes 28.2 to 52.6 s, mean 40.5 s, 18 of 20 between 30 and 60 s
node tests/mixrace.mjs             desert 0 + 20 : 160 races 0 bad; fastest 32 middle 42 slowest 63 s
node tests/mixrace.mjs mountain    mountain 0 + 20 : 160 races 0 bad; fastest 31 middle 53 slowest 68 s
node tests/heat.mjs        exit 0 (clock, throws, places, time limit, courses, old animals, quality)
cd web && npx tsc --noEmit exit 0, no output
```

After those runs I changed one line in `quality.ts`; `heat.mjs`, `tsc` and two browser races ran again after it.

**Cost of five racers in Node** (`node tests/cost.mjs`), limit 6 ms a frame:

```text
ok   desert      mean 1.30 ms  middle 1.14  p95 2.65  worst 15.23
ok   mountain    mean 1.34 ms  middle 1.17  p95 2.87  worst 7.60
ok   desert 7    mean 1.38 ms  middle 1.16  p95 2.95  worst 15.65
ok   mountain 7  mean 1.18 ms  middle 1.03  p95 2.63  worst 10.03
```

**Robot player in Chromium** (`node tests/drive.mjs 390 "course=desert&seed=3"`; all runs: `bash agents/race2/tools/matrix.sh`). 17 of 17 reached the podium or results, with no page errors: both hand-made courses at all three sizes, three seeds in each world (one size each), one racer, reduced motion, and the solo game at all three sizes. Full lines are in `logs/matrix.txt`. In those runs:

| | |
|---|---|
| Physics, bots, hints and effects, five racers | mean 2.3 to 4.8 ms, p95 4.3 to 10.5 ms (other work was running on the laptop) |
| Frame | middle 16.7 ms in every run, p95 16.7 to 66.7 ms |
| Most drawn | 94,098 triangles, 51 draws (58 with `?shapes`) |
| Clock behind real time | at most 5 ms, one physics step |

Since then animals more than 20 m away cast no shadow, which saves a second drawing of each.

**Processor slowed 4 times** (`390s`): middle frame 50 ms in the desert and 83 ms on the mountain, worst 800 ms. Before the work limit the mountain was at 267 ms.

**Size:** the race and physics chunks are 594 kB of code, 171 kB gzipped, already loaded in the background while drawing. I did not measure the old size. No new packages, models, textures or sounds.

## What is weak

- **No real phone was used.** A processor four times slower than this laptop gives only 12 to 20 pictures a second. The race stays fair and on time, but it is not smooth.
- Changing the scenery level rebuilds the whole scene, which can freeze a slow phone for a moment.
- Triangles are close to the limit of 100,000. The new crowd and obstacles have little room.
- On random courses with strong bends the canyon walls can stand on the road (seen on desert seed 7 at the finish). This is in the scenery and in the toys brief.
- A tree or tent beside the road can hide a runner at the very edge.
- The robot follows the pad's hints. Nobody has judged yet whether steering feels right, or listened to the sounds.
- Rooms: the rules take any index as "me", but `Race.tsx` still assumes racer 0 and has no network.

## Needs from others

- **Toys:** use the real `pose(o, t)` (see the top). `Race.tsx` already passes `cheer`, a number that counts up at hits, launches and finishes.
- **`Results.tsx`:** it says "You left mud in the sand gear. Try switching earlier." Gears are automatic now, so that advice is wrong.
- **`main.tsx`:** the help still says to hold W to run. `<SoloTouch>` is empty now and can go.
- **`lines.json`:** lines about baubles, cocoa and gears no longer fit. A fifth-place line is missing in `podiumLine`, which would fail for five racers in the solo results.
- **Riddles:** they describe other ground (a beach, then a frozen pond) than the canyon or mountain that follows.
- **Leaderboard:** courses are random, so times on one board no longer compare.
- **`doodle-skin.js`:** the legs of the recorded lizard float apart from its body, on the podium too.
- **`web/check.mjs`, `web/responsive.mjs`:** they wait for `.surface`, gear keys and the old throw button, which are gone. I did not run them. `tests/drive.mjs 390 solo` covers the same path.

## Notes

I ran three read-only git commands (status, log, branch) before I had read the rule against git. Nothing was changed. One command containing a needless `rm` was refused; I ran it again without it. No files were deleted.

**Leave `shots/` (32 MB of pictures) and `logs/` out of the commit.** `logs/prof/` holds a processor profile and the raw logs may hold error traces, both with local paths. I tried to empty the profile and was refused, so it is still there. The scripts in `tools/` are for review only.
