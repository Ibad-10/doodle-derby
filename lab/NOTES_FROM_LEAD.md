# Notes from the lead (read before building)

## What the animals can do (measured, see physics/*.txt)
Four computer animals, existing walks, no new training, `physics/terrain.mjs`. Players' own drawings are not tested yet.
- Bends down to a 4 m radius work. Usually somewhat slower; off the line by up to about 2.7 m. The camel falls on snow and ice.
- Hills: 10 degrees works for all on sand and snow. With an uphill push of 0.7 x gravity along the slope, 15 degrees works for all on every surface, with some falls. Avoid 20 degrees and more.
- Bumps of 10 degrees: all cross. Gaps: 0.6 m works for all; 1 m and more does not. Jumping off a ramp failed for all, so big leaps need a stronger jump or a bounce pad.
- So use real bends and gentle real hills in the physics. This replaces "fake the bends" in the handover.

## What to take from Boris Bikes (MIT, `D:/Projects/boris-bikes`, keep its licence text with copied code)
| Take | File | How |
|---|---|---|
| Quality that adapts to the device | `src/pace.js` | Nearly as is. Replaces the one-way "slow" check in `Race.tsx` |
| Camera feel | `spring`, `wave`, `GROUND` in `src/feel.js` | Copy the idea: lean into bends, shake per surface, all off with reduced motion |
| Photo-like colour curve, glow, vignette | `film`, `mDown`, `mUp` in `src/light/finish.js` | A light version only. Skip on low quality |
| Haze with height and sun glow | `HAZE` in `src/light/chunks.js` | Copy the maths, without the town map. Good for dust and snowfall |
| Sounds worked out in code | `src/sound/cook.js` | Wind, footsteps, crowd. Free, no ElevenLabs credit |
| Robot player | the `ride` idea in `tools/test.mjs` | Rewrite for our course: follow the path, report stalls, falls and finish time |
| Way of working | `docs/MODELS.md` | One model, one file, one agent. A second agent photographs and repairs it |

Leave out: town map, building mirrors, wet-road mirrors, corner shade and far shadows. They are made for city streets, and Boris Bikes itself switches several of them off on low quality. `net.js` only loads files; it is not multiplayer.
Its patched shaders stop with an error if three.js changes those blocks. It uses three 0.188 and we use 0.187, so do not copy `chunks.js` whole.
