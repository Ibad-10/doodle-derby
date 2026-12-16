# Brief: the drawing itself becomes the racer

You own only this `toy/` folder, plus the delivery files `../web/src/doodle-skin.js` and `../web/src/doodle-skin.d.ts`. Other agents own `../web`, `../skin`, `../server` and `../qa`. Do not edit their files, open any `.env` file, or run git. Use the system clock for times.

The game: a player draws anything, an AI coach trains it to move on Modal, then the player races it live in the browser (MuJoCo WASM physics, three.js). A tester drew a car and got a plain tube with four legs. Players must recognise their own drawing at once. This is the most important visual job in the project.

`reference/` has `sim.js` (the physics class), two files of CPU creatures with doodles and physics, and `clay-skin.js`, another agent's working skinning code that binds a mesh to the physics legs. Reuse its ideas or code freely.

Ibad drew a car and got a plain tube with four legs. Players must recognise their own drawing at once, in seconds, for every drawing, with no GPU. Reuse the skinning in `reference/clay-skin.js` and feed it a mesh made from the drawing.

Build `toy/doodle-skin.js`: `export async function makeDoodleSkin(doodleDataUrl, plan, racer) -> {object3D, update(), dispose()} | null`
1. Read the PNG, find the ink, close small gaps between strokes, fill the enclosed silhouette (outside flood fill, then invert). Keep the biggest shape plus parts that nearly touch it. Open or scribbled drawings: fall back to a thickened stroke outline.
2. Inflate the silhouette into a puffy cushion (distance transform for thickness, smooth, front and back), like a stuffed felt toy or clay cookie. Texture: the player's actual strokes on both sides, and unfilled areas in a light tint of their main colour. Closed, smooth, with rounded edges. Target 3 to 6 thousand triangles and under 150 ms to build.
3. Face the right way: the drawing plane is the physics x-z plane, head end towards +x. Mirror if it was drawn facing left.
4. Bind with gated weights. The drawn legs below the hip line follow the physics legs; split them front to back, and left legs take one side, right legs the other, with a small sideways offset so it is not flat. If drawn legs cannot be matched, keep the drawing rigid on the torso and let plain clay legs in the player's colours show underneath. This fallback must look good: it will happen often, for cars, sofas and snowmen.
5. Cars and other things with wheels count each wheel as a leg. Show the wheels on the body, with stubby clay legs running below.
6. Prove it with a small Vite demo page on a free port and headless Playwright screenshots: the four doodles in `rivals-lake.json`, plus a car, a snowman, a fish, a horse, a table and a scribble that you draw yourself as PNGs. Look at every screenshot and be critical: would a player grin and say "that is my drawing"? Never open a visible browser window.

Physics notes: `racer.data.xpos`, `xquat`, `geom_xpos`, `geom_xmat` are live. Body 1 is the torso; legs are hip0, knee0, hip1, knee1 and so on; a legless creature is a chain of 7 bodies. Only bodies below `racer.meta.bodies` belong to the creature. MuJoCo is z-up with x forward. At most 1 ms per creature per frame, four creatures at once. Use only `three`, plain JavaScript, no framework. Never throw: return `null` on any failure.

## Delivery
A first rough version to `../web/src/doodle-skin.js` by **12:50**, self-contained (it may import only `three`), with a short `doodle-skin.d.ts` beside it. Then improve it and redeliver until 14:30. Append a line to `PROGRESS.md` after each step. New instructions arrive in `INBOX.md`: read it after every step.
