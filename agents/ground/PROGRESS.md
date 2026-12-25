# Ground and scenery

The 14 worlds tests, both browser tools and the project TypeScript check passed. The separate offline game check stopped at the coach's guess, before the race.

## Matched pictures

| Course | Starting scene | First pass | Final |
| --- | --- | --- | --- |
| Desert | [Before](shots/ground-before-desert.jpg) | [Draft](shots/ground-draft-desert.jpg) | [After](shots/ground-after-desert.jpg) |
| Mountain | [Before](shots/ground-before-mountain.jpg) | [Draft](shots/ground-draft-mountain.jpg) | [After](shots/ground-after-mountain.jpg) |

The top views use the player camera at 390 x 844, 844 x 390 and 1280 x 720. The close-ups use the same straight test track, camera positions and clock in all three sets.

- The first frame uses paint. After drawing it, the road requests one 512 px WebP with both grey detail maps packed in the red and green channels. Medium and high add two 512 px normal maps. If a map fails, the paint stays. The shader samples in metres at two scales and changes the tint over larger patches.
- The running surface dips in the ruts and rises under small drifts. The height check covers the deck vertices, including bends and run-out. The larger banks sit outside the running line. No physics files changed.
- The mountain sheet shows blue snow shadows, glints, the rippled transition, bubbles and a reflection that changes with the viewing angle. The desert sheet shows sand ripples, passing grains, cracked mud and paw tracks. Ice stretches the marks into narrow skids. The last 100 marks last up to five seconds and clear on rewind.
- Near plants and rocks use painted instances. Far instances use simpler meshes. Behind them are asymmetric dunes, banded walls or snow hills, then a folded ridge in haze. I checked sunlight and shade, contact shadows, colour, edges and repetition in that order. The second pass cooled the mountain rocks, brightened the thrown snow and added a highlight to the ice.
- The bottom two mountain rows show the boot down and raised, then the plough sweeping and returning. The leg attaches to the spring above the contact foot. The blade keeps the original hinge, with a striped motor and beacon on top. The curl appears during the low working stroke. Reduced motion stops the flash, curl, drifting grains and flakes.

## Sources and downloads

The [credits](../../CREDITS.md) include the changes and licences. I checked the four Sketchfab pages for [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

- YadroGames (Erroratten in the files): [Cactus | Pack](https://sketchfab.com/3d-models/cactus-pack-588596f1601d48e6ad4cb24b31c3f33c) and [Desert | Rock | (FIXED) Pack](https://sketchfab.com/3d-models/desert-rock-fixed-pack-00c4468f1bca48509d7d2bd66b564cbc). Blender welds, simplifies and repaints cactus 2 and rock 10, adds a flower, spines and a rock band, and exports two levels without the original textures.
- Considered but not shipped: [Stylized Cactus](https://sketchfab.com/3d-models/stylized-cactus-d515ed6d19184b80830a6feba04863a8) by rubenve and [Low Poly Pine](https://sketchfab.com/3d-models/low-poly-pine-107e3eab9dcb4e29a282c6709178752f) by Afloat Above the World. The first had 7,341 triangles. The second needed heavy snow on each tier. The barrel cactus, cluster and snow pine use original ring profiles.
- [CC0](https://creativecommons.org/publicdomain/zero/1.0/): Poly Haven [Aerial Beach 01](https://polyhaven.com/a/aerial_beach_01), [Sandstone Cracks](https://polyhaven.com/a/sandstone_cracks), [Snow 02](https://polyhaven.com/a/snow_02) and ambientCG [Ice003](https://ambientcg.com/view?id=Ice003). Only processed maps ship. No new packages.

| New downloads, bytes | Desert | Mountain |
| --- | ---: | ---: |
| Packed grey detail | 117,182 | 75,002 |
| Main normal | 95,342 | 104,386 |
| Mud or ice normal | 125,210 | 9,778 |
| Shared `verge.glb` | 186,884 | 186,884 |
| High total | 524,618 | 376,050 |
| Low total | 304,066 | 261,886 |

The totals charge the shared file to each world. They exclude the unchanged craft downloads (`course.glb` 518,744 bytes and tour-only `runners.glb` 118,108 bytes). The final in-memory scene library build measured 139,695 bytes, 42,389 gzip, excluding Three, React and Fiber.

From the root, with `PARTS` pointing to the read-only source folder and `blender` pointing to Blender 5.2.2 (output excerpts):

```text
python art/blender/surfaces.py "$PARTS"
sand.webp 95342
mud.webp 125210
desert.webp 117182
snow.webp 104386
ice.webp 9778
mountain.webp 75002

blender -b --factory-startup --python-exit-code 1 --python art/blender/build.py -- ground "$PARTS"
verge 186884 bytes
Blender quit
```

## Checks

Run from `web/`. The first tests caught missing maps, missing deck geometry, no cuff and no roadside instances. Chromium rejected a reserved shader variable. The first sweep caught a cart axle and wheel on desert seed 2 and the lift bag on mountain seed 20 touching the new banks. Wider bank gaps cleared them. The first budget run reached 45,880 triangles on high and 36 draws on low. The final scene trims kerb sections by distance, draws the floor with the horizon and shares the low sand grain and dust draw.

```text
node --test --test-concurrency=1 tools/worlds*.test.mjs
823736 bytes
✔ the complete toy library fits in 1.5 MB and has articulated models (120.9336ms)
✔ paint on one racer does not stain a shared material, and washes off (13.9984ms)
✔ loaded toys fit physics including wheels, moving cloth, boots and opened wings (1733.5371ms)
✔ wheel turns by signed travel / radius; parked wheels stay still (0.9763ms)
✔ 12 seconds of moving meshes clear scenery and other mechanisms on 20 seeds per world (13546.6766ms)
desert maps 337734 bytes
mountain maps 189166 bytes
✔ each world has 512px packed detail and two normal maps inside 600 KB (23.972ms)
✔ raised drifts and ruts stay within 4 cm on bends and run-out at both levels (152.103ms)
✔ boot cuff follows the foot and spring; snow only curls on the working stroke (147.7771ms)
✔ follow camera uses deck height, not world zero, and follows the bend (67.2845ms)
✔ every toy follows the physics, fills its part and stays within 10 cm (423.9811ms)
✔ road and run-out clear of land and fans on 40 seeds per world (2796.3105ms)
✔ world positions recover progress on bends and beyond the line (2.197ms)
✔ only the first crossing breaks the ribbon; a rewind arms it again (0.5911ms)
✔ a stutter is ignored, sustained slow frames step down, recovery cannot oscillate (1.2741ms)
ℹ tests 14
ℹ suites 0
ℹ pass 14
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 19875.8976
```

The overlap check now transforms the plant and rock instances into road coordinates before testing. The cuff, motor, beacon and powder belong to their own moving assembly. The blade and post still have to clear each other. The fit test checks the foot and blade against the original physics.

Browser commands in Git Bash, one at a time. `ground-before` ran before editing the scene. The draft and final used the same camera recipe. All three sheet commands exited 0 on the successful captures.

```bash
export PLAYWRIGHT_BROWSERS_PATH="$(cygpath -w "$HOME/AppData/Local/ms-playwright")"
export WORLDS_PHOTOS=tools/worlds-cache/photos
node tools/worlds-toys.mjs ground-before
node tools/worlds-toys.mjs ground-draft
node tools/worlds-toys.mjs craft
node tools/worlds-toys.mjs ground-after
node tools/worlds.mjs
```

`craft` and `worlds.mjs` output, excluding Vite startup and the `THREE.Clock` deprecation warning:

```text
Scene: 139710 built, 42397 gzip
desert 16479 high: 43304 tris / 46 draws (peak 71 m)
desert 16479 low: 14780 tris / 30 draws (peak 63 m)
desert 29842 high: 42886 tris / 46 draws (peak 24 m)
desert 29842 low: 13988 tris / 27 draws (peak 13 m)
desert 71883 high: 42524 tris / 49 draws (peak 81 m)
desert 71883 low: 15980 tris / 34 draws (peak 81 m)
mountain 20471 high: 37462 tris / 40 draws (peak 59 m)
mountain 20471 low: 12410 tris / 30 draws (peak 108 m)
mountain 125 high: 37264 tris / 40 draws (peak 28 m)
mountain 125 low: 12828 tris / 28 draws (peak 33 m)
mountain 8997 high: 36344 tris / 43 draws (peak 54 m)
mountain 8997 low: 12568 tris / 26 draws (peak 108 m)
Tour: New course, seed, step, Ride, Stop and touch targets OK at all three sizes
Reduced motion: low quality, run-out and replay OK
Both worlds: 96356 source bytes, 139710 built, 42397 gzip
desert 390x844: 102 samples, max 34146 triangles / 36 draws
mountain 390x844: 90 samples, max 36474 triangles / 38 draws
desert 844x390: 5 samples, max 26602 triangles / 34 draws
mountain 844x390: 5 samples, max 21334 triangles / 30 draws
desert 1280x720: 102 samples, max 37698 triangles / 42 draws
mountain 1280x720: 90 samples, max 40260 triangles / 40 draws
desert portrait ride: median 16.7 ms, p90 16.7 ms
mountain portrait ride: median 16.7 ms, p90 16.7 ms
```

The offline check redirected its cache and pictures in memory to keep the test inside the brief's folders. The first run exposed a loader issue when Vite loaded two copies of Three. I matched the other GLTF imports and used `isMesh` instead of comparing constructors. The two-core reproduction found 0 meshes before the fix and 22 after. The browser measurements above precede this loader fix. `npx tsc --noEmit` exited 0 with no output after it.

```bash
node --input-type=module -e 'import {readFileSync} from "node:fs"; import {registerHooks} from "node:module"; registerHooks({load(url, ctx, next) { if (!url.endsWith("/web/check.mjs")) return next(url, ctx); return {format:"module",shortCircuit:true,source:readFileSync(new URL(url),"utf8").replaceAll("node_modules/","tools/worlds-cache/node_modules/")} }}); await import("./check.mjs")'
```

Exit 1, excerpt:

```text
title
riddle
draw
hatch
locator.waitFor: Timeout 30000ms exceeded.
  - waiting for getByText(/THE COACH'S GUESS/) to be visible
```

## What is weak

- The near pines still have pointed tops and regular rows of snow. The powder curl reads as separate clumps from behind. A final optional Blender rebuild was declined, so the source matches the last successful export. I stopped at two visual passes.
- Ice depth comes from the shading and painted bubbles. The slide marks use the road surface, not measured foot slip. The far haze can wash out the finish arch.
- These are desktop Chromium runs with phone viewports and five tour bodies, not a physical phone or every possible seed. The tightest low sample used 34 of the 35 draws. The overlap sweep samples at 20 Hz, not continuously.

## Needs from others

The offline flow still times out at `web/check.mjs:142`, as in the craft handoff. The workshop owner should check the transition after hatching. The race owner should verify the frame rate with five live animals on a phone. No physics or shared files changed.
