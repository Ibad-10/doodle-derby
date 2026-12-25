# Course craft

All 12 toys are in the course tour. The 11 scene tests, paint check, phone budgets and scoped TypeScript check passed. Two checks outside the course are still red: the project type check and the offline game's transition from hatching to guessing.

## What changed

Each row of the [desert sheet](../../web/tools/photos/toys-craft-desert.jpg) and [mountain sheet](../../web/tools/photos/toys-craft-mountain.jpg) shows three close-ups and the follow camera. The last column uses the middle close-up's clock. The earlier [desert](../../web/tools/photos/toys-after-desert.jpg) and [mountain](../../web/tools/photos/toys-after-mountain.jpg) sheets show the old shapes.

| Brief | What to look for | Picture |
| --- | --- | --- |
| 1. Paint | Four colours. The hook and handle stay up when the tin tips. The paint bulges, trails off, lands in a crown, spreads and sinks. A painted spider drips and returns to purple. | [Bottom row](../../web/tools/photos/toys-craft-desert.jpg), [paint sequence](../../web/tools/photos/toys-craft-details.jpg), [phone](../../web/tools/photos/toys-craft-390.jpg) |
| 2. Cart | Four wheels on two axles. The stripe on each hub turns by signed travel divided by the wheel radius. The deck rocks on its struts. The cloth bows away from the mast. | [Row 2](../../web/tools/photos/toys-craft-desert.jpg), [on a bend](../../web/tools/photos/toys-craft-1280.jpg) |
| 3. Plough | The arm seats in a collar. The telescoping post tracks the hinge instead of staying behind on a bend. The blade clears the shaft. | [Row 5](../../web/tools/photos/toys-craft-mountain.jpg), [landscape](../../web/tools/photos/toys-craft-844.jpg) |
| 4. Other toys | Pots tip on their feet. The rock and snowball roll with the race pose. Water and steam rise from stones. The beetle opens two rounded wings. Boots stamp on coils. Ropes reach the swinging logs and two straps follow the lift bag. Cracked floes slide together and throw spray. | [Desert rows 1, 3-5](../../web/tools/photos/toys-craft-desert.jpg), [mountain rows 1-4 and 6](../../web/tools/photos/toys-craft-mountain.jpg) |
| 5. Overlaps | The raised kerb stops at crossings. Flags, seats and trees stay out of the sweep. On inside bends, neighbouring log ends slant past each other when their physics capsules overlap. | [Six seeded courses](../../web/tools/photos/toys-craft-courses.jpg) |
| 6. Crowd | The front rows have clay bears, rabbits and frogs on individual seats. The vertex shader moves them. Far fans are still flat. Both use the course lighting and haze. | [Bottom right](../../web/tools/photos/toys-craft-details.jpg), [finish](../../web/tools/photos/toys-craft-courses.jpg) |
| 7. Warnings | No X marks. Landing shadows grow as the part drops. Dark and yellow stripes mark danger. Green and white point to launches. | [Boots](../../web/tools/photos/toys-craft-mountain.jpg), [vents and beetle](../../web/tools/photos/toys-craft-desert.jpg) |
| 8. Runners | Four tour runners use the fixture skins. The fifth is the original rabbit. Blender welds the seams before simplifying the skins and rejects open edges. The race skins are unchanged. | [Line-up and close-ups](../../web/tools/photos/toys-craft-details.jpg) |

The [first desert pass](../../web/tools/photos/toys-proof-desert.jpg) had a cactus across the rock. The [first runner pass](../../web/tools/photos/toys-proof-details.jpg) showed holes in the spider and penguin. I moved the camera, repaired the seams and rounded the small parts. I stopped visual polish after the second set of pictures. The final checks also cover two later corrections: skipping off-camera fans and keeping the log tips in bounds on bends.

## Assets and limits

I checked [Kenney Racing Kit](https://kenney.nl/assets/racing-kit) (CC0), [Quaternius Farm Animal Pack](https://quaternius.com/packs/farmanimal.html) (CC0), [Poly Pizza's sail boat](https://poly.pizza/m/BgSZXwmm7k) (CC0) and [Poly Haven Wooden Bucket 01](https://polyhaven.com/a/wooden_bucket_01) (CC0). The vehicles lacked the land yacht's joints, the animals weren't seated, and four of those 5,116-triangle buckets alone would exceed the low budget. No external art was imported. See [credits](../../CREDITS.md).

Blender 5.2.2 ran in the background. From the repository root, with `blender` pointing at that executable:

```text
blender -b --factory-startup --python-exit-code 1 --python art/blender/build.py -- all
course 518744 bytes
runners 118108 bytes
Blender quit

wc -c web/public/assets/toys/*.glb
518744 web/public/assets/toys/course.glb
118108 web/public/assets/toys/runners.glb
636852 total
```

The course fetches one GLB in the background. The old shapes draw until it arrives. Only the tour fetches the second GLB. Both use the existing Three.js loader. No new packages. The overlap check uses the installed `three-mesh-bvh` 0.8.3.

## Checks

The first test run failed with `missing course.glb` and `ERR_MODULE_NOT_FOUND` for the paint helper. The first geometry sweep caught wing/wing, log/log, wheel/wheel, blade/post and blade/scenery intersections. A later check caught a log cut too short on tight bends.

From the repository root:

```text
node tests/paint.mjs
ok Camel 7.0 m clean, 4.4 m painted
ok Penguin 7.1 m clean, 4.4 m painted
ok Spider 7.1 m clean, 3.7 m painted
ok Snake 4.9 m clean, 4.0 m painted
```

From `web/` (output excerpts):

```text
node --test --test-concurrency=1 tools/worlds.test.mjs tools/worlds-craft.test.mjs
636852 bytes
✔ the complete toy library fits in 1.5 MB and has articulated models (125.9595ms)
✔ paint on one racer does not stain a shared material, and washes off (25.0495ms)
✔ loaded toys fit physics including wheels, moving cloth, boots and opened wings (4086.7071ms)
✔ wheel turns by signed travel / radius; parked wheels stay still (1.7783ms)
✔ 12 seconds of moving meshes clear scenery and other mechanisms on 20 seeds per world (20333.2543ms)
✔ follow camera uses deck height, not world zero, and follows the bend (113.1511ms)
✔ every toy follows the physics, fills its part and stays within 10 cm (529.5897ms)
✔ road and run-out clear of land and fans on 40 seeds per world (5842.0036ms)
✔ world positions recover progress on bends and beyond the line (1.9005ms)
✔ only the first crossing breaks the ribbon; a rewind arms it again (1.1226ms)
✔ a stutter is ignored, sustained slow frames step down, recovery cannot oscillate (3.2443ms)
ℹ tests 11
ℹ pass 11
ℹ fail 0
ℹ duration_ms 32481.7136
```

The sweep checks the transformed triangles of each obstacle on seeds 1-20 in both worlds at 20 Hz, including both endpoints. It includes raised edges, flags, seats, roadside scenery, other obstacles and the toy hardware. It checks distances between seats and measures the bent log ends separately. The fit check uses `gap` and the local extents of the loaded contact parts at both detail levels. The glob changes volume, so it checks containment and presence rather than requiring a full cylinder. Spray and mounting hardware are decorative.

Intentional contacts in `joined`:

- The rail carries the hooks, springs, ropes and cabin.
- One numbered assembly shares its joints: a hub fits over its axle, a boot fits its spring, a rope enters its log and a collar seats on the post. The blade and post are tested against each other.
- The beetle's head and wings attach to its body. The two wings still have to clear each other.
- The lift straps enter their anchors. Liquid, spray and the vent or pail can touch within one unit.

The photo tool checks the follow camera at 390 x 844, 844 x 390 and 1280 x 720, using five tour bodies. `proof` samples every 4 m. `craft` and `budget` sample every metre. The first full scan exceeded the low limit at the finish by 410 triangles. `budget` reruns the scan without another photo pass.

```text
PLAYWRIGHT_BROWSERS_PATH="$(cygpath -w "$HOME/AppData/Local/ms-playwright")" node tools/worlds-toys.mjs proof
desert 16479 high: 37544 tris / 40 draws (peak 72 m)
mountain 8997 low: 14450 tris / 24 draws (peak 112 m)

PLAYWRIGHT_BROWSERS_PATH="$(cygpath -w "$HOME/AppData/Local/ms-playwright")" node tools/worlds-toys.mjs craft
Scene: 128027 built, 38357 gzip
desert 71883 low: 20410 tris / 34 draws (peak 105 m)
Tour: New course, seed, step, Ride, Stop and touch targets OK at all three sizes
Reduced motion: low quality, run-out and replay OK
AssertionError [ERR_ASSERTION]: scene budget

PLAYWRIGHT_BROWSERS_PATH="$(cygpath -w "$HOME/AppData/Local/ms-playwright")" node tools/worlds-toys.mjs budget
desert 16479 high: 43902 tris / 45 draws (peak 71 m)
desert 16479 low: 14542 tris / 29 draws (peak 108 m)
desert 29842 high: 44078 tris / 47 draws (peak 24 m)
desert 29842 low: 14758 tris / 30 draws (peak 13 m)
desert 71883 high: 43784 tris / 49 draws (peak 81 m)
desert 71883 low: 15316 tris / 33 draws (peak 65 m)
mountain 20471 high: 32630 tris / 40 draws (peak 57 m)
mountain 20471 low: 12698 tris / 28 draws (peak 108 m)
mountain 125 high: 35428 tris / 41 draws (peak 33 m)
mountain 125 low: 12760 tris / 27 draws (peak 110 m)
mountain 8997 high: 31828 tris / 36 draws (peak 48 m)
mountain 8997 low: 12754 tris / 25 draws (peak 112 m)
```

Final budget exit 0. Chromium also printed the `THREE.Clock` deprecation warning during the tour.

```text
npx tsc --ignoreConfig --noEmit --target ES2022 --module ESNext --moduleResolution bundler --strict --allowJs --skipLibCheck --jsx react-jsx --types vite/client src/worlds.tsx
```

Exit 0, no output. Project-wide check, exit 1 (excerpts):

```text
npx tsc --noEmit
src/guess/GuessGame.tsx(216,9): error TS2322
src/guess/demo.tsx(93,9): error TS2322
Property 'hint' is missing
```

I ran the offline web suite once, redirecting its cache and shots to the allowed tools directory in memory. The script on disk is unchanged.

```bash
PLAYWRIGHT_BROWSERS_PATH="$(cygpath -w "$HOME/AppData/Local/ms-playwright")" node --input-type=module -e 'import {readFileSync} from "node:fs"; import {registerHooks} from "node:module"; registerHooks({load(url, ctx, next) { if (!url.endsWith("/web/check.mjs")) return next(url, ctx); return {format:"module",shortCircuit:true,source:readFileSync(new URL(url),"utf8").replaceAll("node_modules/","tools/worlds-cache/node_modules/")} }}); await import("./check.mjs")'
```

Exit 1 (excerpt):

```text
title
riddle
THREE.WARNING: Multiple instances of Three.js being imported.
draw
hatch
locator.waitFor: Timeout 30000ms exceeded.
  - waiting for getByText(/THE COACH'S GUESS/) to be visible
```

## What is weak

- The camera can start fading a close boot or floe when it gets between the player and the lens. The falling paint still has a stylised pointed tail. The far crowd is flat when seen edge-on.
- Sampling doesn't rule out a collision between frames. The test uses CPU mesh positions, not the small shader movements of the loose sail, feet or spectators. It checks separate assemblies, not every surface inside a joined unit.
- The budget is for the six sampled courses in Chromium. It doesn't prove 60 fps on a physical phone or include the live race's trained bodies. The tour uses simplified fixtures and estimates paint contact.

## Needs from others

- Race: on the `paint` event keep its `colour` index. Each frame call `painted(root, colour, racer.painted / 2.5)` from `course/scene`, including the final zero to restore the original materials. Use the individual racer's z-up root. The tour demonstrates this; the live race is outside the craft files.
- Guess: supply `hint` in `GuessGame.tsx:216` and `demo.tsx:93` to match `Doodle` in the shared protocol. Check the offline test's wait for the coach's guess at `check.mjs:142`. It never reached the race.
