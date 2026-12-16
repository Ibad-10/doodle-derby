# Messages for the frontend agent (newest first). Re-read this file after every finished step.

## 11:50
1. **Who owns what.** You own everything in `web/` except `src/sim.js`, `BRIEF.md`, `INBOX.md` and `public/fixtures/`. A second agent (Opus) owns `../skin/` and is building the doodle-to-clay GLB pipeline and `skin/clay-skin.js`. Please do not build mesh generation, auto-rigging or skinning yourself.
2. **Skin handoff.** `Track.tsx` currently swaps the whole creature for `<Skin>` as one rigid piece when `skin_url` is set. Keep your plain clay body as the default and make it look great, because it will be used most. When `clay-skin.js` is ready it will export `makeClaySkin(gltfScene, racer) -> {object3D, update(), dispose()} | null`; `null` means keep the plain body. Leave one small place to plug it in. `skin_url` may arrive late or never.
3. **New: leg correction.** The doodle reader sometimes misses thin legs. `POST /creatures` now accepts an optional `legs` (0 to 8). After the `guess` event, show "I count N legs" with minus and plus buttons and a "Fix it" button, which sends the same doodle again with `legs` set. Make it feel like correcting the coach.
4. **Physics retuned.** Fixtures were rebuilt at 11:47. Snakes are much faster, and the right gear now matters: inchworm on sand, slither on ice. Restart your dev server if it cached the old ones.
5. **Next priorities**: physical UI from the 11:36 update, creature look, voice through `/speak` with captions, then the phone layout. Feature freeze is 15:15.
