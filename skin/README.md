# skin/: the clay 3D body

A child's doodle becomes a clay sculpture (FLUX.2 [klein] 4B, then Stable Fast 3D) that rides or bends with the
MuJoCo racer in the browser. It is an extra layer on top of the game: if it fails or is switched off, the plain clay body stays.

## 1. `make_skin` on Modal (`app.py`, app `doodle-derby-skin`)

```python
make_skin = modal.Function.from_name("doodle-derby-skin", "make_skin")
out = make_skin.remote(doodle_data_url, plan, notes, colors)
# {"ok": bool, "glb": bytes | None, "clay_png": bytes | None, "checks": dict, "seconds": dict, "reason": str}
```

- It never raises. If something fails you get `ok: False` and a `reason` in plain English that the coach can read out,
  e.g. "We tried twice, but the clay picture came out as a thin line drawing instead of a solid toy, so we kept the
  plain clay body for this race."
- Steps: decode the doodle, then FLUX.2 [klein] 4B (`black-forest-labs/FLUX.2-klein-4B`, Apache 2.0, 4 steps, 768 px).
  Then rembg cut-out and shape checks (share of the picture that is foreground, bounding-box fill, edge-to-area ratio,
  shading spread). If the picture is flat or line art it retries once with another seed. Then Stable Fast 3D, which
  falls back to TripoSR (MIT) if SF3D fails to load or run. The GLB is kept under 1.45 MB (textures are halved if
  needed); outputs so far are 0.8-1.2 MB.
- Prompt (deploy8): colour each part exactly as in the (cut-out) doodle and add nothing else (no extra wheels, hats, snow, stars,
  ground or base); a light-blue background for white or pale creatures so rembg keeps the body; exact profile facing right. Exact leg count from `plan["legs"]` ("NO legs and NO feet at all" for 0), the player's colours as names,
  side or 3/4 view facing right, "a real 3D soft clay toy figure, fully volumetric and solid (not flat, not a line
  drawing)", plain white background, and "keep the doodle's own funny proportions". Anything with wheels (car, bike,
  bus..., found in plan name/notes/guess or `plan["wheels"]`) is asked for as a clay vehicle with wheels and no legs,
  whatever `plan["legs"]` says. Snake-like words get a body stretched out straight (a coiled snake cannot follow a
  straight physics chain). Other legless things rest on their own body with no stand.
- After SF3D: two Taubin smoothing passes on a welded copy (seams stay closed, thin antlers survive), the mesh is turned so its
  face looks along +x, and the GLB gets glTF extras {"facing": "+x"} that clay-skin.js trusts.
- Weights are baked into the image at build time. `HF_TOKEN` comes from the Modal secret `huggingface` and is used
  only during that build step: it is not in any layer, not printed, and not attached at runtime (runtime is offline).
- Settings: L40S, `min_containers=0`, `max_containers=2`, `scaledown_window=60`, `timeout=300`, CPU memory snapshot.
  Peak GPU memory is 22.5 GB (FLUX transformer + Qwen3 text encoder + SF3D), which is too close to an A10's 24 GB, so it runs on an L40S.
- Versions: torch 2.7.1 (cu126), diffusers 0.38.0, transformers 4.57.6 (5.x breaks SF3D's vendored DINOv2),
  SF3D at `ff21fc4`, TripoSR at `107cefd`. Hunyuan3D is not used.
- Test runner: `uvx modal run app.py [--deployed] [--rivals file.json] [--only id] [--out dir]` writes
  `<id>.glb`, `<id>_clay.png` and `<id>.json` (checks and timings).

### Measured timings (L40S)

| | in the function | wall, from the caller |
|---|---|---|
| warm, per creature | 4.3-4.9 s (FLUX 1.3 s, rembg + checks 1.1-1.4 s, SF3D 0.6-1.0 s, export 0.03 s) | 4.9-6.1 s |
| cold, before the memory snapshot | 87-89 s (58 s of it was importing torch/diffusers from the image) | 94-109 s |
| cold, the call that creates the snapshot (first call after each deploy) | 22.4-22.7 s (model load 17 s) | 81-161 s |
| cold, restored from the snapshot (12:59) | 16.4 s (model load 11 s) | 85 s |
| cold, restored from the snapshot (13:57) | 23.8 s (model load 17.8 s) | 25.9 s |

The memory snapshot moved the import time out of the function. How long the start takes before my code runs varies: 69 s in the
12:59 sample (GPU scheduling plus a snapshot restore not yet cached on that worker) and about 2 s at 13:57. An empty doodle is now
a warm-up call (`make_skin.spawn("", {}, "", [])` when the drawing screen opens). It is in app.py but not deployed yet.
Plan on 25-85 s for the first player after a quiet minute, and about 5 s when warm. If cold starts matter more than
about $0.03 a minute, the fix is `min_containers=1` during events. I have not set that, because the brief says 0.
Right after a deploy, an old warm container can keep answering with the previous code for up to a minute. Check
`checks.prompt` if a test looks unchanged.

### Cost per creature

L40S is $0.000553/s on Modal (memory adds about 5%).
- Warm (another player within 60 s): about 4.5 s, so **about $0.003 per creature**.
- Each burst of calls ends with 60 s of idle time before scale-down, about $0.033, shared by everyone in that burst.
- A lone player on a cold container pays for the start-up (about 85 s wall; GPU billing starts when the container starts) plus the 60 s tail: **about $0.06-0.08**.
- My total spend for this work (all builds and about twenty test runs) was about $3 by my estimate. I did not read Modal's billing page.

## 2. `clay-skin.js` (three.js, only `three`)

```js
import { makeClaySkin } from './clay-skin.js'
const skin = makeClaySkin(gltf.scene, racer, { guess: creature.guess }) // null only for a broken mesh
if (skin) { zUpGroup.add(skin.object3D); hidePlainBody() }              // object3D is in MuJoCo axes (z up)
// every frame, after the physics step:
skin?.update()
// when the racer goes away:
skin?.dispose()
```

`skin.report` says how it was bound (`mode`, `style`, `reason`, `ms`, `metrics`). The game copy lives at
`../web/src/clay-skin.js` with types in `../web/src/clay-skin.d.ts`.

Binding modes, tried in this order:
1. **legs**: if the racer has legs and the thing is not a vehicle. The sculpture is turned so its long axis points forward
   (SF3D puts image-left at +x and the prompt asks for facing right; the end that reaches higher is taken as the head), then scaled per axis to
   the physics rest box with its feet on the physics ground. Clay legs are slid sideways onto the physics legs, then
   gated weights: above the hip line it follows the torso, below that the nearest leg (upper or lower), with a smooth band and at most 2 influences.
   The fit is checked against real gait poses (6 poses over the creature's gears): clay leg offset, legs with no clay,
   clay feet away from physics feet, and edge stretch (p99 at most 3.0x, at most 6% of edges over 1.6x). Any failure
   goes to ride mode.
2. **chain**: a long legless body bends with the 7-body chain under the same stretch check.
3. **ride**: the whole sculpture sits rigidly on the torso. It is scaled uniformly so the doodle keeps its proportions, stands on the ground,
   turns with the torso yaw, shows 35% of the torso's pitch and roll (15% for vehicles), and tumbles fully while
   `racer.downFor > 0` or `racer.dazed > 0`. It moves in step with `racer.phase`: a waddle and squash for upright
   bodies, a trot bob for 3-4 legs, a ripple of the lower third for 5+ legs (vertex shader), a sideways wave for long
   legless bodies, and for vehicles a suspension bounce, a lean out of turns and a squat when speeding up.

Cost: `update()` is 0.01-0.06 ms per creature per frame (a few matrix writes; skinning runs on the GPU).
Fitting runs once per creature: 12-60 ms once the page is warm, and about 150 ms for the first creature on a cold page
(JIT warm-up). `makeClaySkinAsync` returns the same skin but yields a frame between phases (orient, weights, stretch
test, build), so no block is longer than about 70 ms. Use it during the countdown.
Obstacle bodies after `meta.bodies` are ignored, and the live racer is never touched (poses come from a scratch `MjData`).

## Which creatures look good (my own screenshots, `demo/shots/`)

| creature (physics) | sculpture | mode | verdict |
|---|---|---|---|
| Camel (4 legs) | camel, facing right | legs | **Good.** The legs line up with the physics capsules (front view with ghost overlay). The hop gait folds the legs hard, and there is a little stretch at the knees mid-hop. |
| Snake (7-body chain) | straight snake, head raised | chain | **Good-ish.** It bends with the chain and the head rides on the first segment. The tail end curls up a bit, and a coiled snake (first prompt) would have looked wrong, so the prompt now asks for a straight one. |
| Penguin (2 legs, horizontal torso) | upright penguin | ride / waddle | **Good.** Upright, readable, waddles. With the legs mode forced it looked squashed and wrong (stretch p99 4.5). |
| Spider (8 legs) | 8-legged spider, legs fanned out | ride / ripple | **OK.** The legs ripple but do not step with the physics legs. The clay legs fan out radially, 0.8 leg-spacings away from the physics legs, so skinning would scramble them. |
| Horse (test, on camel physics) | horse | legs | Good, same as the camel. |
| Car (test, plan legs=4, on spider physics) | red clay car with blue wheels | ride / car | **Good.** Drives nose-first with its wheels on the ground, bounces and leans. The wheels do not spin. |
| Bicycle (test, on penguin physics) | blue bike with a rider | ride / car | OK, reads as a bike being ridden. |
| Snowman (test, on penguin physics) | two-ball snowman with hat | ride / waddle | Good. |
| Fish (test, on snake physics) | first try: a fish on a pedestal with stubby legs; second try (no-pedestal prompt): no pedestal, but it stands on two leg-like fins | ride / waddle | **Weak.** It reads as a fish, but a walking one. This Quick Draw fish has strokes under its body that FLUX keeps turning into legs. A stronger wording ("marks under the body are fins") is written but not deployed, because the main app is already calling the function. |

Known weak spots: facing relies on SF3D's axis convention plus a head-height guess, so a doodle whose tail is higher
than its head can face backwards in legs mode (vehicles skip the head guess). Wheels do not spin. The fit thresholds
were calibrated on about ten sculptures only.

## Clay rivals (static files)

`../web/public/fixtures/skins/{camel,penguin,spider,snake}.glb` are the Part 1 sculptures of the four CPU rivals
(colours from rivals-lake.json: camel tan/brown, penguin navy/orange, spider purple/red, snake green/yellow), shrunk
by `tools/shrink.py` on a remote Modal CPU. That means texture-aware quadric decimation to 6,000 triangles, base colour only as a 512 px
JPEG inside the GLB, and no Draco or meshopt, so the stock GLTFLoader reads them. Sizes are 232-308 KB and no extra GPU runs were needed.
On all four tracks (lake, ridge, peak, village, with the game's sim.js and its obstacles) they bind the same way:
camel `legs` (p99 1.9-2.0), penguin `ride/waddle`, spider `ride/ripple`, snake `chain` (p99 2.1-2.5). Fits take 8-77 ms and no
matrix went NaN in 5 s of racing. I looked at each from the game camera (behind, 33 degrees to the side):
The spider was remade at 13:31 (round dark purple body, eight thick legs, friendly eyes, Santa hat; 5 GPU runs). It was shrunk
locally with three's SimplifyModifier (`demo/shrink.html`), with the albedo darkened because SF3D's de-lighting turns dark purple lilac.
Four-side close-up sheets: `demo/shots/sheet_check_*.png` (camel, penguin and snake have no holes or stray blobs).
`demo/shots/set=rivals_track=*_view=game_*`.

## Demo (`demo/`)

`npm install`, `npx vite --port 5299`, then open `http://localhost:5299/?set=modal` (the four rivals with Part 1 output),
`?set=objects` (horse, snowman, car, fish), `?set=objects2` (bicycle), `?set=rivals&track=lake|ridge|peak|village&view=game` (the shipped rival skins on the game sim). Other options: `focus=<id part>`, `ghost=1` (physics
capsules over the skin), `mode=legs|chain|ride`, `view=side|front|top`. `node shots.mjs "<query>"` takes screenshots
(one GPU browser at 960x540, closed at the end). Headless checks: `node --import ./tools/three-hook.mjs tools/fit-node.mjs camel=<glb>`
and `tools/web-sim-check.mjs` (runs against the game's `web/src/sim.js`). Test doodles come from the Quick, Draw!
dataset (Google Creative Lab, CC BY 4.0).

## Surface effects (`surface-fx.js`, delivered to `../web/src/`)

`makeSurfaceFx(racers, { quality: 'high' | 'low', lane })` returns `{ object3D, update(dt, camera), dispose() }` in MuJoCo axes, with one
instance for all racers. Pass the game's `lane()` so each racer's effects sit under it. Surfaces: sand, ice, snow, grass, mud, jelly. Sand: grains sprayed back and sideways
by speed, splashes on landings, falls and hits, footprints, faint dust. Ice: skate scratches, shards when a foot slips
sideways or the racer brakes, glints, cracks that spread on hard landings. Snow: puffs and flakes, tracks with a raised
edge, bursts on falls. Grass: blades and petals fly up, flattened prints. Mud: heavy brown drops, dark splats. Jelly: shiny red
droplets and a glossy ring that runs outwards on each footfall. Crossing a border bursts both materials. Legless bodies plough a trail. Marks fade after about 8 s.
2 draw calls, 2200 particles + 300 marks ('low' a quarter), no allocation in `update`, 0.10-0.22 ms per frame in Node
on all four tracks. It only reads the racers. Check with `node --import ./tools/three-hook.mjs tools/fx-check.mjs` or
`?set=rivals&track=peak&view=game&fx=1` in the demo.
