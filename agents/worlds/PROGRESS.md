# Worlds

## What works

Open `/worlds.html` on the web dev server. Choose Sun Beetle Canyon or Last
Lift. Drag to look around, reset the view, scrub by distance, step 10 m or
press Ride. The readout shows frame time, triangles and draws. Quality can
be low, medium, high or automatic.

`web/src/course/scene/index.tsx` exports `Scene` by name and as the default.
Mount it directly inside the race Canvas, beside the z-up animal group.
Use `shadows={{ type: PCFShadowMap }}`. Pass a stable `road(COURSES[id])`,
time in seconds (number or ref), racers with `{ s, side }` or world
`{ x, y }` in simulation metres, and `quality` (`0`, `1`, `2`, `low`,
`medium`, `high` or `auto`). Update the camera and racers before the scene's
frame callback. The viewer alone adds the five scale models.

Both roads use the shared curve, surface boundaries and heights. The scene
includes all 12 obstacle kinds, warnings, contact shading, near sun shadows,
foot trails, weather, spectators and a finish arch. Reduced motion stops
the viewer clock until Ride and disables decorative motion in the race.
No new packages or external assets. The original art inventory and the
Boris Bikes MIT licence for the frame pacing adaptation are in `CREDITS.md`.

## Photos and budgets

I checked all 42 race-camera shots in each of two passes. Desert: 0 through
100 m in steps of 10. Mountain: 0 through 80 m in steps of 10, plus the 88 m
finish. Both at 390 x 844 and 1280 x 720. I also checked the viewer at
844 x 390. Full shots and contact sheets are in `web/tools/photos/`:
[desert phone](../../web/tools/photos/desert390.jpg),
[desert wide](../../web/tools/photos/desert1280.jpg),
[mountain phone](../../web/tools/photos/mountain390.jpg),
[mountain wide](../../web/tools/photos/mountain1280.jpg).
These are review files, not game downloads.

The first pass exceeded the scene budget (60,708 triangles). I reduced
hidden scenery, simplified the bevels, clouds and trees, and kept the
models' silhouettes. I also reduced the haze over the cliffs, added contact
shading at the roadside, separated the kerb colours and moved the medal
back so it fits in the finish shot.

The final high-quality pass sampled every metre at both photo sizes.
Three's counters include shadow draws, the five viewer models and effects.
Peak counts were 38,696 triangles and 38 draws. Even adding the entire
55,000 / 55 allowance for the real racers without subtracting the stand-ins
gives 93,696 / 93 against 100,000 / 110. The shared scene bundle is 40,032
bytes before compression, excluding the game's existing React, Fiber and
Three dependencies. Neither course requests additional files.

## Checks

Commands run in `web/` unless noted. Initial logic checks failed before
implementation. The first implemented run caught a signed-zero comparison
in the camera test; I corrected the assertion and ran only that case again.
Output excerpts from the repository root:

```text
node --test web/tools/worlds.test.mjs
✔ all moving parts are repeatable, finite and keep their identity across a cycle (28.5122ms)
✔ a stutter is ignored, sustained slow frames step down, recovery cannot oscillate (1.1004ms)
ℹ pass 2
ℹ fail 1

node --test --test-name-pattern='follow camera' web/tools/worlds.test.mjs
✔ follow camera uses deck height, not world zero, and follows the bend (46.3132ms)
ℹ pass 1
ℹ fail 0
```

`npx tsc --noEmit` exited 0 with no output after fixing two array types.

```text
node tools/worlds.mjs
Both worlds: 48767 source bytes, 40032 built, 13390 gzip
desert 390x844: 102 samples, max 38132 triangles / 37 draws
mountain 390x844: 90 samples, max 29118 triangles / 33 draws
desert 844x390: 5 samples, max 37416 triangles / 34 draws
mountain 844x390: 5 samples, max 25444 triangles / 30 draws
desert 1280x720: 102 samples, max 38696 triangles / 38 draws
mountain 1280x720: 90 samples, max 28842 triangles / 34 draws
desert portrait ride: median 16.7 ms, p90 16.8 ms
mountain portrait ride: median 16.7 ms, p90 16.7 ms
```

The existing offline web suite ran once. This command redirects only the
cache and screenshots into `tools/` and uses the installed Playwright browser.
It does not edit `check.mjs`.

```bash
PLAYWRIGHT_BROWSERS_PATH="$(cygpath -w "$HOME/AppData/Local/ms-playwright")" node --input-type=module -e 'import {readFileSync} from "node:fs"; import {registerHooks} from "node:module"; registerHooks({load(url, ctx, next) { if (!url.endsWith("/web/check.mjs")) return next(url, ctx); return {format:"module",shortCircuit:true,source:readFileSync(new URL(url),"utf8").replaceAll("node_modules/","tools/node_modules/")} }}); await import("./check.mjs")'
```

Output excerpt (exit 1):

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

Both browsers and their local servers closed after the respective checks.

## What is weak

The 120-frame ride samples used desktop Chromium at phone size, not a
physical phone running five trained animals. The viewer uses the settled
high-follow camera in the design, not live fall recovery. Footprints
alternate by distance rather than tracking individual toes. The outer
racers and some passing obstacles leave the narrow portrait frame. The
viewer controls can cover the tops of tall models in landscape.

## Needs from others

- Race: replace the `./pose` import in `scene/hazards.ts` with the shared
  pose function when available. The stand-in returns parts in stable order
  as `{ s, side, z, roll, tilt }` (road metres, radians). Check the model
  origins and warning zones against the final collision shapes.
- Race: check the timeout at `web/check.mjs:153` after pressing Race. The
  existing race page does not yet import this scene. The cause is unknown.
- Integration: check the merged race on an ordinary phone before claiming
  sustained 60 fps with the real racers.
