# Toys, crowd and finish

Open `/worlds.html`. Pick either world, press **New course** and read the seed beside the frame counts. Ride or scrub past the chequered line. The tour runs 6 m beyond the arch. The road continues for 14 m.

## What works

- The scene reads `PARTS` and `pose(o, time)` through `course.js`, including the road slope and the rotation of each part. No separate animation clock for the toys. Repeated parts share draws. The beetle walks on six feet and opens its wings over a launch surface.
- Stripes and arrows show the path or landing area. Teal with white arrows means launch. White crosses mark low hazards near the estimated arrival time, starting 2.5 seconds out. That estimate uses the first racer's recent pace. Dust and snow come from fixed pools.
- Four kinds of paper animals watch the racers from the verge and two rows of stands. They turn, bob, wave flags and jump. Increment the optional numeric `Scene` prop `cheer` on a hit. The first racer at `r.length` triggers the big cheer, breaks the tape and fires the confetti. The board fades as the camera passes underneath. Reduced motion skips the burst and jumps.
- Trees, rocks, cliffs and fans use the road curve and clearance checks, including the run-out. The viewer still offers the two original courses. No new packages or downloaded art. The original models and painted textures are listed in `CREDITS.md`. The road uses a folded 1024 x 1024 texture and the crowd uses 1024 x 256. The scene bundle measured 57,414 bytes, 18,829 gzip, excluding React, Fiber and Three.

## Pictures and scores

Each row shows one kind alone: close at rest and in motion, then the same two moments from the race camera. For continuous movements, the first picture shows the starting pose or a turn. The original and new clocks differ.

- Desert: [before](../../web/tools/photos/toys-before-desert.jpg), [after](../../web/tools/photos/toys-after-desert.jpg)
- Mountain: [before](../../web/tools/photos/toys-before-mountain.jpg), [after](../../web/tools/photos/toys-after-mountain.jpg)
- [Six seeds, approach and crossing](../../web/tools/photos/toys-after-courses.jpg)
- Viewer: [portrait](../../web/tools/photos/toys-after-390.jpg), [landscape](../../web/tools/photos/toys-after-844.jpg), [desktop](../../web/tools/photos/toys-after-1280.jpg)

My scores from the pictures, not player votes. Each cell is **before / after** on a scale of 1 (unclear or missing) to 5 (obvious or strong). A clear hit means the picture points to the part the physics actually uses.

| Toy | Recognisable | What hits | Safe path | Funny | Finish | What changed |
|---|---|---|---|---|---|---|
| Pots | 4/5 | 3/5 | 3/4 | 3/4 | 4/5 | Wide eyes look toward the fall. Each pot has its own stripe. |
| Cart | 3/4 | 2/4 | 2/4 | 2/4 | 3/4 | Two striped sails cross in opposite directions. |
| Boulder | 5/5 | 4/5 | 3/4 | 5/5 | 4/5 | The rocky rim and face now fit the rolling sphere. |
| Geyser | 2/3 | 2/4 | 2/4 | 2/3 | 2/4 | Three painted vents show where the jets rise. |
| Beetle | 2/3 | 1/4 | 2/4 | 4/4 | 4/4 | The gate is gone. Spotted wings fold onto a walking back. |
| Buckets | 4/5 | 1/5 | 2/4 | 3/4 | 3/4 | Four pails alternate in pairs. The falling water is the hazard. |
| Boots | 5/4 | 2/5 | 2/5 | 3/4 | 4/4 | Four smaller boots stamp their own marked squares. |
| Logs | 4/5 | 2/5 | 2/4 | 2/4 | 2/4 | Three ropes and end-grain faces show the pendulum swing. |
| Lift | 5/5 | 4/5 | 3/4 | 3/4 | 4/5 | Separate cabin and swinging luggage. Stripes pick out the bag. |
| Zipper | 2/3 | 2/4 | 3/5 | 2/3 | 3/4 | Ice jaws leave a visible opening down the middle. |
| Plough | 5/3 | 1/5 | 2/4 | 3/4 | 4/4 | Two striped blades sweep from posts, replacing the truck. |
| Snowball | 5/4 | 2/5 | 2/3 | 4/4 | 3/4 | The scarf and earmuffs roll with the snow instead of skis sticking out. |

I would drop the zipper first if a playtest calls for a cut. The gap is easy to read, but the long blue jaws look like sliding blocks. I kept all twelve. The beetle still looks like a pad when its wings close. The boots lose some height and the plough loses its cab to match what can hit you.

## Checks

Commands ran in `web/`. The first three new logic checks failed against the old scene. The first fit check on the rebuild caught protruding pot eyes and jet arrows. I moved those details inward. The first pictures showed a house hiding the lift and idle water covering two buckets. I moved houses out of obstacle sites and hid the parked water. I inspected the final sheets and stopped after the second pass.

```text
node tools/worlds-toys.mjs before
before []

node --test --test-name-pattern='toy|clear|crossing' tools/worlds.test.mjs | head -55
tests 3
pass 0
fail 3

node tools/worlds-toys.mjs draft
desert 16479 high: 34656 tris / 36 draws (peak 48 m)
Tour: New course, seed, step, Ride, Stop and touch targets OK at all three sizes
```

Those are excerpts. The before shots used the original scene. To check the current work:

```text
npx tsc --noEmit
```

Exit 0, no output.

```text
node --test tools/worlds.test.mjs
✔ follow camera uses deck height, not world zero, and follows the bend (79.2157ms)
✔ every toy follows the physics, fills its part and stays within 10 cm (423.3065ms)
✔ road and run-out clear of land and fans on 40 seeds per world (4182.1946ms)
✔ world positions recover progress on bends and beyond the line (1.3108ms)
✔ only the first crossing breaks the ribbon; a rewind arms it again (0.8108ms)
✔ a stutter is ignored, sustained slow frames step down, recovery cannot oscillate (1.2598ms)
ℹ tests 6
ℹ suites 0
ℹ pass 6
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 4985.7952
```

The fit test checks the part transforms at six times on both quality levels, the extent on each axis and the distance of every contact-model vertex from the physics skin. The placement test samples scenery vertices against the road every half metre on seeds 1 through 40 per world. It casts rays at the verge beneath spectator positions. These are samples, not a proof for every possible seed.

The browser counted each metre through 5 m past the line at 390 x 844, 844 x 390 and 1280 x 720. Counts include five tour animals, effects and shadow passes. Triangle and draw maxima can occur in different frames. Output without Vite startup lines:

```text
node tools/worlds-toys.mjs after
Scene: 57414 built, 18829 gzip
desert 16479 high: 36112 tris / 40 draws (peak 48 m)
desert 16479 low: 15370 tris / 31 draws (peak 59 m)
desert 29842 high: 36484 tris / 39 draws (peak 16 m)
desert 29842 low: 15794 tris / 30 draws (peak 48 m)
desert 71883 high: 35178 tris / 41 draws (peak 63 m)
desert 71883 low: 14562 tris / 32 draws (peak 16 m)
mountain 20471 high: 32008 tris / 40 draws (peak 37 m)
mountain 20471 low: 11782 tris / 30 draws (peak 16 m)
mountain 125 high: 31358 tris / 41 draws (peak 48 m)
mountain 125 low: 12284 tris / 31 draws (peak 33 m)
mountain 8997 high: 29702 tris / 37 draws (peak 72 m)
mountain 8997 low: 11330 tris / 30 draws (peak 48 m)
Tour: New course, seed, step, Ride, Stop and touch targets OK at all three sizes
Reduced motion: low quality, run-out and replay OK
```

Exit 0. The viewer also logged `THREE.Clock: This module has been deprecated. Please use THREE.Timer instead.`

The full offline web check ran once with its cache and screenshots redirected into the permitted tools directory, without editing `check.mjs`:

```bash
PLAYWRIGHT_BROWSERS_PATH="$(cygpath -w "$HOME/AppData/Local/ms-playwright")" node --input-type=module -e 'import {readFileSync} from "node:fs"; import {registerHooks} from "node:module"; registerHooks({load(url, ctx, next) { if (!url.endsWith("/web/check.mjs")) return next(url, ctx); return {format:"module",shortCircuit:true,source:readFileSync(new URL(url),"utf8").replaceAll("node_modules/","tools/worlds-cache/node_modules/")} }}); await import("./check.mjs")'
```

Exit 1, excerpt:

```text
title
riddle
draw
hatch
guess
jobs
gears
locator.waitFor: Timeout 30000ms exceeded.
Call log:
  - waiting for locator('.surface') to be visible
```

## What is weak

The tour uses scale animals, not trained racers. I checked Chromium at phone sizes, not sustained 60 fps on a physical phone. The white crosses are estimates, not promises of clearance. Sudden speed changes and hazards that travel along the road can make them less useful. Tall props can leave the narrow frame. Paper fans are thin when seen edge-on. I did not test two-second recognition with people.

## Needs from others

- Race: `check.mjs:153` still times out after Race, as in the earlier worlds handoff. The race screen does not yet import this scene. Check that transition separately.
- Integration: mount `Scene` with the shared road and race clock. Put the followed racer first for the arrival estimate and increment `cheer` on hits. The tour does not adjudicate collisions or race results.
- Owner: try both worlds with five real racers on a phone and decide which toys to keep.
