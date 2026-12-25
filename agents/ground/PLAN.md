# Ground implementation plan

Goal: make the two courses and the mountain machines read clearly in motion on a phone. See [the brief](BRIEF.md), features M1, M12 and M13. Use the existing Three.js clay batches, Blender and Pillow. Physics stays unchanged.

- [x] Extend `web/tools/worlds-toys.mjs` with fixed camera sheets and capture `ground-before`. Check the four model licences and four surfaces.
- [x] In `web/tools/worlds-ground.test.mjs`, check the 600,000 byte cap, relief across the lane, boot attachment and plough motion. Exercise the real rig. Include transformed plants in both old clearance tests.
- [x] Pack grey and normal maps under `web/public/assets/ground`. Use the first render to start loading, leave paint intact on failure, and skip normals on low. Shape the deck and seams in `road.ts`, then align `trails.ts` with the relief.
- [x] Replace cones with ridges in `land.ts`, instance painted roadside models by distance, and fit the new `winter.py` parts to `rig.ts`. Check for clipping on bends, through the full stroke and on rewind. Keep reduced motion still.
- [x] Inspect the same views twice at most. Run the worlds tests, both browser tools and `npx tsc --noEmit`. Check fewer than 45,000 triangles / 55 draws high and 20,000 / 35 low. Record results, credits and limits in `PROGRESS.md`.
