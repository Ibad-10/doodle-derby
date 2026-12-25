# Training camp

## What works

Workshop shows the drawing on a toy treadmill instead of the job list. Cheer makes it bounce and sends up hearts. The snow and desert sets follow the course. Reduced motion uses still poses and cuts to the line. The coach's log is still available from results and recovery.

The first live poll with a leg count lets the game puff up the drawing. A temporary rig follows the same joint order as `server/sim.py`. Each result adds that player's falls and runs. A sculpture event starts the existing clay loader for `/skins/{id}.glb`. The final body replaces the preview as soon as it can wear the same skin. The walk uses the longest run and gives way immediately when the team is ready.

The offline game fits the player's art to its practice racer and runs its gait locally. It doesn't replay the recorded lizard's poses on that drawing. A training failure or limit offers a ready-made racer. A dropped connection can resume polling the same ID. Missing rivals use local backups.

## Checks

From the root, `node tests/camp.mjs --shots` exited 0:

```text
Rigs, courses, late clips, short and long waits, bad poses and immediate exit OK
Limit, failed training, ready-made fallback, flop, cheer, late clay, run, walk and missing rivals OK
Compact mode, reduced motion and start line OK
Recorded solo: drawing -> puffed doodle -> controls -> race, no page errors
```

Vite also logged `THREE.Clock: This module has been deprecated. Please use THREE.Timer instead.` during race entry. The test uses local fixtures and intercepted responses, not paid services. The browser and server closed. Without `--shots` the same command skips the screenshot grid.

I inspected the snake, penguin, camel and spider at 390 x 844, 844 x 390 and 1280 x 720 in Chromium, plus the solo drawing, Cheer, failure, compact layout and start line. The second pass moved the treadmill clear of the spectator and kept the preview on screen while the final rig binds.

From `web/`, `npx tsc --noEmit` exited 0 with no output.

From the root, `python -B -m pytest -q -p no:cacheprovider tests` initially stopped at `ModuleNotFoundError: No module named 'cma'`. Using the existing cached Python environment with MuJoCo 4.1 and cma, the same command reported `44 passed, 20 warnings in 44.59s`. Warnings covered plotting, the test client and Pillow.

```sh
set -o pipefail
node tests/parity.mjs | awk '!/^ok/{print} END {print NR " parity checks"}'
node tests/race.mjs | awk '!/^ok/{print} END {print NR " race checks"}'
node tests/heading.mjs | awk '/^FAIL/{print} END {print NR " heading checks"}'
```

Parity and race exited 0. Heading exited 1. It exercises the existing simulator and fixtures, not camp.

```text
8 parity checks
71 race checks
FAIL lake     Snake    sand   inchworm  turned away 0 tilt 58 falls 0
FAIL ridge    Snake    sand   inchworm  turned away 8 tilt 57 falls 0
FAIL village  Snake    sand   inchworm  turned away 4 tilt 58 falls 0
FAIL garden   Snake    grass  inchworm  turned away 7 tilt 74 falls 0
FAIL garden   Snake    mud    inchworm  turned away 0 tilt 53 falls 0
FAIL party    Camel    sand   ripple    turned away 10 tilt 48 falls 0
FAIL party    Snake    sand   inchworm  turned away 0 tilt 60 falls 0
60 heading checks
```

## Size and sources

The six camp source files total 38,273 bytes (14,590 bytes gzipped together, not a production bundle measurement). The preview HTML and entry add 1,946 bytes for development only. The 17 local screenshots in `web/src/camp/` total 4,480,231 bytes and are not imported by the game.

No new packages or downloaded assets. The deck, flag, snowy scenery and lettering come from `lab/training/`. The desert is drawn in code. The game already supplies Three.js (MIT), the fonts, Kenney's sounds (CC0), and the practice drawings based on Quick, Draw! (CC BY 4.0). See `web/CREDITS.md` and `lab/training/README.md`.

## What is weak

The first poll gives the leg count but not the proportions. The preview can change shape when the race body arrives. Sparse sketches can show gaps between the puffed body and legs during a fall. Fast team responses can cut the walk short. The target is live 60 fps; I didn't measure a physical phone or call the real training service.

The old `web/check.mjs` expects the removed notebook, leg correction, job totals and manual Race button. I used the new solo browser test instead. The waiting screen no longer exposes voice recording or leg correction.

## Needs from others

- For rooms, mount `Camp` from `web/src/camp/Camp.tsx` with `compact`, the local player's `id`, `art`, `events`, optional `creature`, `courseId` (`desert` or `mountain`) and `ready`. Place the guess UI above it. The room owns the race clock. Preview at `/camp.html?compact&legs=8&course=desert&wait=20`.
- For exact proportions from the first pose, include the rig in an early response. The current endpoint returns it only when training ends.
- Update the shared browser smoke test for automatic race entry. The heading check also flags the party camel, in addition to the known snake cases.
