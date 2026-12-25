# Title race implementation plan

Goal: M15. Keep the taped drawing and Play button, but put the animals in the race.

- [x] Check both recordings in `tests/stage.mjs`: five racers on the course, changes of lead, falls, launches and paint. Reject files over 250,000 bytes.
- [x] Run the real simulator and clay fitter offline in `web/src/stage/recordRace.mjs`. Keep four short TV cuts per world, the original clock for the obstacles, and one shared set of textured meshes.
- [x] Play the poses in the course scene. Frame the whole pack in the clear area above the paper on phones, beside the menu on wide displays. Keep Lilita, Patrick, navy ink, warm paper, gold Play and the two world colours.
- [x] Bind the visitor to the existing stride, jump from paper to road and keep running across cuts. Use projected tap targets, two runners on weak hardware and a still for reduced motion.
- [x] Check the production build in one browser, including resize, replay loop, touch, download budget and results. Inspect shots, fix the worst issue, run `node tests/stage.mjs` from the root and `npx tsc --noEmit` in web, then report in `PROGRESS.md`.
