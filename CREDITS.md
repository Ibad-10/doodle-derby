# Course art

The two worlds use the project's track sketches as references. The scene builds
the meshes and paints the textures locally. It downloads no models, textures or
skies. The free kits listed in the track research are not bundled.

| Source in `web/src/course/scene/` | Original assets |
| --- | --- |
| `road.ts` | Sand, cracked mud, snow, scored ice, raised kerbs, arrow flags, warning stripes, launch arrows and chequered lines |
| `land.ts` | Dunes, sandstone mesas, rocks, flowering cacti, lizard, snowbanks, pines, chalets, peaks and clouds |
| `light.ts` | Gradient sky, sun glow, haze and colour curve |
| `pots.ts` | Painted tipping pots |
| `cart.ts` | Striped sail cart |
| `boulder.ts` | Rolling rock with a face |
| `geyser.ts` | Mud spout and launch plate |
| `beetle.ts` | Sleepy sun beetle, folding wing fans and launch pad |
| `buckets.ts` | Tipping water buckets |
| `boots.ts` | Stamping snow boots |
| `logs.ts` | Snow-capped logs |
| `lift.ts` | Gondola and striped luggage |
| `zipper.ts` | Ice jaws |
| `plough.ts` | Snowplough and blade |
| `snowball.ts` | Rolling snowball, wool hat and skis |
| `hazards.ts` | Beetle pillars, lift towers and cables |
| `trails.ts` | Footprints, powder, dust, drifting snow, contact shading and tumbleweed |
| `festival.ts` | Paper bear, rabbit and mouse fans, finish arch, medal, balloons and confetti |

The tour in `web/src/worlds.tsx` uses original rabbit and bear scale models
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
