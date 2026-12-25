# Title race

M15: the title now plays a recorded race in the same 3D scene as the game. Open `/` for both worlds or `/stage.html?scene=title&world=mountain&clean` to stay on the mountain.

## What works

- Each world has four four-second shots from one five-runner race. The camera follows the pack from the front, beside a bend and above a jump. The obstacles and paint use the recorded clock. The drivers ease off for stragglers and steer into the paint.
- The cast uses the four supplied clay models plus a second, pink penguin. Both penguins have their own driver and poses. The shared file keeps the original textures and all 6,000 triangles per animal. The old title sheets remain on disk but the title no longer requests them.
- Draw on the taped paper. The ink puffs up locally, jumps onto the road, squashes on landing, waddles and drops back. It stays across camera and world changes until the next drawing. Tap a runner to jump.
- Devices reporting at most four hardware threads or 2 GB of memory get two racers and low scenery quality. Reduced motion holds one pose. Play and the paper are available while the scene loads.
- No new packages, downloads or outside art. Sources: the project's rival fixtures, clay models, recorded penguin stride, clay and doodle adapters, course scenery and simulator. Existing credits are in `CREDITS.md` and `web/CREDITS.md`.

## Record again

From the repository root, with Node 24 and the existing web dependencies:

```text
node web/src/stage/recordRace.mjs
cast.clay 606601
desert.reel 96902
mountain.reel 91841
```

Sizes are bytes. The command fits the meshes and runs MuJoCo offline. It samples poses at 20 Hz, chooses clips around actual contacts, and writes gzip files in `web/src/stage/`. If a required contact disappears, the command names it. Adjust the exhibition drivers or the cut selection before recording again. `record.mjs` is the older portrait and stride tool.

## Checks

The first `node tests/stage.mjs` run failed with `desert: missing or oversized race recording`. With the recordings but no live meshes, `checkPack` timed out. The first touch run checked the visitor in midair. The paper now returns on landing.

Final full stage suite from the repository root, with screenshot capture enabled:

```text
node tests/stage.mjs --shots
desert: 96902 bytes, five on road, 5 lead changes
mountain: 91841 bytes, five on road, 2 lead changes
Cold title: Play in 883 ms, 2613575 encoded bytes (23 requests)
Touch scribble inflated and ran; name and room code OK
390x844 desert: title / results triangles 87922 / 41042
390x844 mountain: title / results triangles 89132 / 38346
844x390 desert: title / results triangles 73650 / 41110
844x390 mountain: title / results triangles 70646 / 38444
1280x720 desert: title / results triangles 73650 / 50698
1280x720 mountain: title / results triangles 68910 / 49754
360x640 desert: title triangles 73650
360x640 mountain: title triangles 69186
640x360 desert: title triangles 73650
640x360 mountain: title triangles 70648
1920x1080 desert: title triangles 73650
1920x1080 mountain: title triangles 68910
1717x1317 desert: title triangles 73650
1717x1317 mountain: title triangles 68910
All camera cuts clear of controls, two runners on weak hardware, tap jumps and still poses OK
1-5 racers, fifth, DNF, reduced motion, Share, all More actions, replay and room vote/next OK
44 px controls, 14 px text, no page scroll or page errors
```

Exit 0. From `web`, `npx tsc --noEmit` exited 0 with no output. The stage suite builds in memory and closes its browser and server. It checks every recorded sample against the road width, observes real Three.js objects in the browser, and checks projected tap boxes against the logo, paper and buttons. The cold count includes both worlds through the first switch, with gzip on code and JSON. No WASM request before touch.

Two visual passes. The first showed the snake behind the camel and a boot blocking the bend. The second shows the new angles and the visitor turned toward the camera. See `agents/title2/shots/`, especially `390-desert-title.jpg`, `390-mountain-bend.jpg`, `390-desert-high.jpg`, `390-desert-last.jpg`, `finger.jpg`, `weak.jpg` and the two `1717` title shots. These are evidence, not game assets.

## What is weak

- Chromium touch emulation and a low core count are not a physical phone test. The local Play time does not predict mobile network speed or guarantee 60 fps.
- Runners can overlap each other or pass behind an obstacle during a hit. The browser checks sample the camera cuts, not every pixel of every frame. The visitor uses a recorded stride and follows the road; it does not simulate new collisions.
- The replay needs WebGL, `createImageBitmap` and gzip `DecompressionStream`. Without the art, the menu still works but the race won't appear.

## Needs from others

No code changes needed outside the brief. Please check smoothness on a physical phone. M15 is already in `docs/FEATURES.md`; its status is for the lead to update.

Before reading the no-Git rule I ran one read-only `git status --short`. It changed no files. No further Git commands ran.
