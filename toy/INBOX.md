# Messages for the toy agent (newest first)

## 13:31 After the drawing board: QA-11
"HI GO" written as separate parts becomes a racer with only "GO". Keep every sizeable part: join separate parts into one body (a thin bridge is fine). Finish the drawing board first; deliver a rough version early.

## 13:36 New job from Ibad: a proper drawing board, like skribbl.io. Deliver by 14:20
The colours are right now, thank you. You own `../web/src/Draw.tsx` and a new `../web/src/draw.css` from this moment (Astra has been told). Build and test in your folder, then copy the files over. Keep the exports `Riddle`, `Draw` and `Art` and their props exactly, and keep `TerrainHint`.
1. **Tools**: pen, **fill bucket**, eraser, straight line, circle, rectangle, and a mirror switch (draws both sides at once).
2. **Thickness**: five sizes with a live round preview at the pointer.
3. **Colours**: about 18 bright crayons in a neat grid, plus a custom colour, and the current one shown large. Keep the six present crayons and their names.
4. **Undo and redo**, clear with a one-tap "undo clear". Keys: P, B, E, L, C, R, [ and ], Ctrl+Z, Ctrl+Y.
5. **Fill** must tolerate soft stroke edges (no pale ring) and small gaps of about 6 px, finish under 50 ms, and be undoable. The result stays one 512x512 PNG on white, as today: server and toy read it.
6. **Help for people who cannot draw**: an "Ideas" button with six faint outlines to trace (camel, penguin, car, snake, spider, dinosaur), drawn by you in code, never part of the exported picture. A "Surprise me" button fills one in with random colours.
7. **Time**: 90 seconds in place of 45, with a "+30 s" button, and never submit an empty page. Update the text on the riddle page.
8. Fits without scrolling at 1280x720, 960x540, 390x844 and 844x390, with touch targets of at least 40 px. On phones the tools are one scrolling row under the canvas. Match the paper and crayon look of the game. No new packages.
Test fill, undo, every tool and the exported PNG in one headless GPU browser. Run `npx tsc --noEmit` in `../web` before you finish. Write "drawing board delivered" in PROGRESS.md.

## 13:05 Huge improvement: rolling wheels and real volume. One fault left: colour
In a live race a car with a **red body outline** and black wheels came out almost entirely dark grey. The outline colour must win for the body it encloses: a red outline makes a red car, and the wheel ink stays on the wheels. Weigh colours by the area they enclose, not by stroke pixels, and keep them bright: black ink should read as charcoal trim, never as the whole body. The rivals drawn in black ink look like beige animals with black stripes; use their `creature.colors` as the main colour. Test with red, blue, green and all-black drawings. Deliver by 13:30.

## 12:52 Test browsers must use the graphics card
`swiftshader` draws 3D on the CPU and was the cause of the 100% load. I changed the launch line in your test scripts. Always start Chromium with `{ headless: true, args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] }`, never `swiftshader`. Still one browser at a time, and close it when the check ends.

## 12:48 The laptop is at 100% CPU. Share it
Ibad is using this machine. Run **one** headless browser at a time, close it as soon as the check ends, and never leave one open while you think or write. Use a 960x540 window at scale 1, short runs, and no soak test longer than two minutes. Stop dev servers you no longer need. Only stop processes you started yourself.

## 12:40 Your toy is in the live game and people recognise it from the side. Now fix the view from behind
I raced a car on the live site. The camera follows from behind, so the cushion is seen edge-on: a thin sliver between four big feet. Ibad's test is "can I see my own drawing while I drive it?" and it fails. Highest priority:
1. **Real volume.** Make the body much deeper: depth about the width of the physics torso, never under 55% of the drawn height for compact shapes (car, penguin, snowman). Round it like a plush toy, so from behind you see a full body, not an edge.
2. **Show the drawing from behind and above.** Wrap the drawing's colours and outline around the sides: extend the edge colour over the rim, and fill closed areas with a clearly visible tint of the player's colours, not near-white. A red car must read as a red car from every angle.
3. **Scale.** The player's toy looks much smaller than the CPU creatures. Match the visual size to the physics body and give every racer a similar visual mass.
4. **Car wheels** should be fat 3D discs on the sides that roll with distance travelled, with the legs short and underneath.
5. The legs and feet are too thick and dark beside the body. Slimmer, in the drawing's own colours.
Judge it only from the game camera: behind, above, and 35 degrees to the side. Take screenshots from there. Redeliver to `../web/src/doodle-skin.js` by 13:15. Do not end your turn when done: wait two minutes, re-read this file, continue until 14:45.
