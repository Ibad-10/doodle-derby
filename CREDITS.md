# Course art

The desert and mountain use the project's track sketches as references. The original
Blender models in `art/blender/` ship as `web/public/assets/toys/course.glb`.
The game draws the older shapes below while that file loads.

Hippo Hollow and Jam Jamboree use original clay models built in
`web/src/course/scene/jungle.ts` and `candy.ts`. They reuse the fans and
moving hardware from `course.glb`. The road paint and paper scenery are original.

## Ground sources

[CC0](https://creativecommons.org/publicdomain/zero/1.0/): Poly Haven
[Aerial Beach 01](https://polyhaven.com/a/aerial_beach_01),
[Sandstone Cracks](https://polyhaven.com/a/sandstone_cracks) and
[Snow 02](https://polyhaven.com/a/snow_02), and ambientCG
[Ice003](https://ambientcg.com/view?id=Ice003). `art/blender/surfaces.py`
resizes the normals, removes their tilt and packs greyscale detail for
each pair of surfaces. The colours and road markings are original.

`verge.glb` uses two meshes by YadroGames (credited as Erroratten in
the downloads), both [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/):
[Cactus | Pack](https://sketchfab.com/3d-models/cactus-pack-588596f1601d48e6ad4cb24b31c3f33c)
and [Desert | Rock | (FIXED) Pack](https://sketchfab.com/3d-models/desert-rock-fixed-pack-00c4468f1bca48509d7d2bd66b564cbc).
`ground.py` welds, simplifies, resizes and repaints cactus 2 and rock 10,
adding spines, a flower and a sandstone band. The cluster, barrel cactus
and snow pine are original. `winter.py` supplies the new boots, motor,
blade and snow curl. The original toy file supplies the springs and pivots.

## Course models

| Blender source | Original models |
| --- | --- |
| `cart.py`, `buckets.py`, `plough.py` | Land yacht and sail, hooked paint tins and liquid, sliding plough and hinge |
| `boots.py`, `lift.py`, `logs.py`, `zipper.py` | Spring boots, gondola and luggage, swinging logs, cracked ice floes |
| `pots.py`, `beetle.py`, `geyser.py`, `snowball.py`, `boulder.py` | Terracotta pots, spotted beetle, rocky vents, rolling snow and rock |
| `rabbit.py`, `bear.py`, `frog.py` | Seated clay spectators |
| `runners.py` | Tour-only copies of the project's camel, penguin, spider and snake in `web/public/fixtures/skins/`, simplified and vertex-painted in `runners.glb` |

| Source in `web/src/course/scene/` | Original assets |
| --- | --- |
| `road.ts` | Sand, cracked mud, snow, scored ice, raised kerbs, arrow flags, warning stripes, launch arrows and chequered lines |
| `land.ts` | Dunes, sandstone mesas, rocks, flowering cacti, lizard, snowbanks, pines, chalets, peaks and clouds |
| `light.ts` | Gradient sky, sun glow, haze and colour curve |
| `pots.ts` | Painted tipping pots |
| `cart.ts` | Twin sail carts with striped canvas |
| `boulder.ts` | Rolling rock with a face |
| `geyser.ts` | Three mud jets with launch arrows |
| `beetle.ts` | Walking sun beetle with folding spotted wings |
| `buckets.ts` | Tipping buckets and falling water |
| `boots.ts` | Stamping snow boots |
| `logs.ts` | Swinging logs, cut rings and ropes |
| `lift.ts` | Gondola and striped luggage |
| `zipper.ts` | Ice jaws |
| `plough.ts` | Twin striped snow blades |
| `snowball.ts` | Rolling snowman with earmuffs and scarf |
| `hazards.ts`, `rig.ts`, `paint.ts` | Crossbars, towers, joints, moving parts, splashes and paint drips |
| `trails.ts` | Footprints, powder, dust, drifting snow, contact shading and tumbleweed |
| `festival.ts` | Distant paper fans, seats, finish arch, medal, balloons, ribbon and confetti |

The tour in `web/src/worlds.tsx` also uses original rabbit and bear scale models
and the game's existing Lilita One font. The font licence is in
`web/public/assets/lilitaone-OFL.txt`.

## Boris Bikes

The adaptive frame windows in `follow.ts` are adapted from
[Boris Bikes](https://github.com/terminum-labs/boris-bikes), `src/pace.js`.
Its lighting notes inspired the height-dependent haze and high-quality finish.

```
MIT License

Copyright (c) 2026 Boris Bikes contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
