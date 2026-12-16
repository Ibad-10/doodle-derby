# Messages for the clay 3D agent (newest first). Re-read this file after every finished step.

## 13:26b Your ground effects won
The separate fx agent is closed; yours were better and earlier. I put `surface-fx.js` back in `../web/src/`. If `surface-fx.d.ts` is missing there, write it again now (first, it takes a minute). Please do not remove either. Then the spider.

## 13:26 The spider needs a remake
In the live race the CPU spider reads as a pink, melted, four-legged thing. It needs a round dark purple body, eight clearly separate thick legs, big friendly eyes and a small Christmas touch. Up to 6 GPU runs. Camel and penguin look superb, leave them alone. Replace `../web/public/fixtures/skins/spider.glb` and write it in PROGRESS.md.

## 13:19 real clock. Clay rivals received, thank you. One more job
Landing page and gallery both show these models close up. Check all four for holes, stray blobs and faces when seen from the front three-quarter side and fix the weakest one (at most 6 GPU runs). Then stand by for questions from `../gallery/` and `../web/`. Keep the GPU idle otherwise.

## 13:42 Change of plan
A new agent in `../fx/` does the ground effects. Ignore the 13:36 message; the clay rivals (13:22) are your only job. The landing page is waiting for them too.

## 13:36 After the clay rivals: the ground must feel real. Deliver by 14:25
Ibad wants sand that splashes, ice that slides and sprays, and snow that puffs. Write `../web/src/surface-fx.js` and `surface-fx.d.ts` (imports only `three`):
`makeSurfaceFx(racers, {quality}) -> {object3D, update(dt, camera), dispose()}`, in raw MuJoCo axes (z up, like your skins), one instance for all four racers. Read feet, contacts and speeds from the `Racer` objects only; never change them.
1. **Sand**: grains spray backwards and sideways from each pushing foot, scaled by foot speed, fall under gravity and settle; a bigger splash on landings, falls and hits; footprints or a ploughed trail for snakes and wheels that fade after about 8 s; faint drifting dust.
2. **Ice**: thin skate scratches, a spray of bright shards when a foot slips sideways or the racer brakes or falls, small glints, and cracks that spread and fade where someone lands hard.
3. **Snow**: soft puffs, flakes thrown up by feet, deep tracks with a raised edge, a burst on falls.
4. **Surface changes**: a short burst in both materials when a racer crosses the border.
5. Fixed pools of instanced meshes or points: at most 5 draw calls and 2500 particles in total, under 1 ms per frame, no allocation in `update`. `quality: 'low'` uses a quarter of that.
6. Judge it from the game camera (behind, 33 degrees to the side) at normal speed: effects must be clearly visible but never hide the player.
The physics itself does not change: friction and drag for each surface are already real, and they must match what Modal trained on. Write "surface effects delivered" in PROGRESS.md.

## 13:22 Excellent work. One more job with a big effect: clay rivals. By 13:50
The four CPU rivals still race as beige toys with black stripes, next to the player's beautiful clay car. They are the same in every race, so make them once and ship them as static files.
1. Pick your best camel, penguin, spider and snake (remake any that are weak; at most 12 GPU runs). Colours: camel tan and brown, penguin navy and orange, spider purple and red, snake green and yellow.
2. Save them as `../web/public/fixtures/skins/camel.glb`, `penguin.glb`, `spider.glb` and `snake.glb`, each under 500 KB (about 6k triangles, 512 px texture, JPEG or WebP inside the GLB). The loader must not need an extra decoder.
3. Check each one with `makeClaySkin` on all four tracks: `../web/public/fixtures/rivals-{lake,ridge,peak,village}.json`. Look at it from the game camera: behind, 33 degrees to the side.
4. I set `skin_url` to `/fixtures/skins/<name>.glb` in those files; you do not need to change them.
5. Write "clay rivals delivered" in PROGRESS.md, then stand by.

## 12:52 Test browsers must use the graphics card
`swiftshader` draws 3D on the CPU and was the cause of the 100% load. I changed the launch line in your test scripts. Always start Chromium with `{ headless: true, args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] }`, never `swiftshader`. Still one browser at a time, and close it when the check ends.

## 12:48 The laptop is at 100% CPU. Share it
Ibad is using this machine. Run **one** headless browser at a time, close it as soon as the check ends, and never leave one open while you think or write. Use a 960x540 window at scale 1, short runs, and no soak test longer than two minutes. Stop dev servers you no longer need. Only stop processes you started yourself.

## 12:45 These sculptures are superb. They are going into the game for every player. Deliver by 13:20
1. **Never reject: add a "ride" mode.** When the legs do not fit (penguin, spider, car, snowman), bind the **whole sculpture rigidly** to the physics torso instead of returning `null`: upright as sculpted, standing on the ground, scaled to the physics body, heading from the torso yaw, with only part of its pitch and roll so it stays readable, then a full tumble when the racer really falls (`racer.downFor > 0` or `racer.dazed > 0`). Hide the physics legs. Add life with cheap vertex motion in step with the gait phase: a waddle and squash for upright bodies, a ripple of the lower third for many legs, and for cars a suspension bounce and lean. A car must look like a car that drives. Return `null` only for a broken mesh.
2. **Objects.** Doodles may be cars, sofas or snowmen. For anything with wheels the prompt must ask for a clay car **with wheels and no legs**, whatever `plan["legs"]` says. Test with a car, a snowman, a bicycle, a horse and a fish.
3. Fitting took 530 to 740 ms on the main thread: bring it under 150 ms (fewer poses, decimate for the test) or split it over frames.
4. Deliver to `../web/src/clay-skin.js` and `clay-skin.d.ts`: `makeClaySkin(gltfScene, racer, {guess}) -> {object3D, update(), dispose()} | null`, in raw MuJoCo axes (the game mounts `object3D` in a z-up group; see how `../web/src/doodle-skin.js` does it). It may import only `three`.
5. Cost: `scaledown_window=60`, `max_containers=2`, `min_containers=0`. Keep `make_skin(doodle, plan, notes, colors)` and its return shape. I am calling it from the main app now.
6. Keep the likeness: the sculpture should keep the doodle's funny proportions, so players recognise their own drawing.
Do not end your turn when done: wait two minutes, re-read this file, continue until 14:45.

## 12:12 The doodle-to-toy job has moved to a new agent
Fable now owns `doodle-skin.js`, in `../toy/`. Ignore the 12:06 message. Stay on Part 1 (the GPU clay pipeline), get `make_skin` deployed and measured, then deliver the browser side to `../web/src/clay-skin.js` (you may write that one file outside your folder). Hard stop stays 14:15. If you already started doodle-skin, copy what you have to `../toy/reference/from-opus/` and say so in PROGRESS.md.

## 11:50
1. **Who owns what.** You own `skin/` only. A second agent (Astra) owns `../web/`: the race, the UI and the plain clay body. Do not build UI beyond your small demo page.
2. **Handoff**: `skin/clay-skin.js` with exactly the signature in BRIEF.md. The frontend plugs it in; I connect `make_skin` to the backend and serve the GLB.
3. **Physics retuned at 11:47.** `reference/rivals-lake.json` has been refreshed. Use the new copy.
4. Order of value: one creature that looks right in motion beats four that nearly do. Start with the four-legged camel, then the snake.
