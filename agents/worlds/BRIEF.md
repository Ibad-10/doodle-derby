# Brief: the desert and the snow mountain (how they look)
Write only: `web/src/course/scene/**`, `web/public/assets/worlds/**`, `web/tools/`, `web/worlds.html` with its entry file, `agents/worlds/PROGRESS.md`, `CREDITS.md`.

The target look is `lab/track/concept-desert-wide.png` and `concept-snow-wide.png`; the owner liked them. Match or beat them in the running game, at 60 frames a second on an ordinary phone. `lab/track/DESIGN.md` and `ASSETS.md` hold the design and free models; `lab/NOTES_FROM_LEAD.md` says what to reuse from Boris Bikes (MIT, read it at `D:/Projects/boris-bikes`, keep its licence text with any copied code).

**Changes to that design, decided by the lead:** one wide open road with no lane lines, as in Fall Guys. The road is `road(COURSES.desert)` and `road(COURSES.mountain)` in `web/src/course/course.js`: use its points, heights and surfaces for everything. Do not edit that file.

Export `<Scene road time racers quality />` for react-three-fiber:
1. **Road and land:** a rounded road ribbon with soft raised edges and flags, surface changes you can see coming (sand to cracked mud, snow to scratched blue ice), dunes and canyon walls, snowy slopes and pines, far mountains, clouds. Vary colour, size and angle so copies do not match. Large quiet areas near the road so the warnings read well.
2. **Light:** one sun with soft shadows near the player, warm desert dust haze and cold snow haze with a glow towards the sun, dark contact under every object. A light colour finish on high quality only.
3. **Every obstacle kind** in `course.d.ts` as a proper chunky clay model, one file each, with clear warning marks on the ground. Another agent is writing `pose(o, t)`, which gives the place of each moving part; until then, move them with a stand-in in your own folder and keep the swap to one line. Make them funny and readable: boulders with a face, a snowball that has picked up skis and a hat, a tired beetle.
4. **Life:** dust or powder from feet, footprints, drifting snow, tumbleweed, a lizard on a rock, a crowd of drawn paper animals at the start and finish, a finish worth photographing.
5. **Quality:** three levels, using the idea in Boris Bikes `src/pace.js`. Total budget for the whole frame is 100,000 triangles and 110 draw calls, of which five animals need about 55,000 and 55. Merge and instance. Each world adds at most 1.5 MB of downloads.
6. `web/worlds.html`: look around each course, step along the road, switch quality, and show frame time, triangles and draw calls.

**Done when:** both worlds have been photographed every 10 m along the road from the race camera (portrait 390 x 844 and 1280 x 720), you have looked at every picture and repaired the worst faults, the budgets are met with measured numbers, and `npx tsc --noEmit` passes. List each asset in `CREDITS.md`.
