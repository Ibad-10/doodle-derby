# Player screen polish

Play was ready in 862 ms on the final cold local build. The stage, drawing and TypeScript checks passed. The spider has a rounded purple head in the opening race, the playable race and the results.

## Screens

| Size | Before | After |
| --- | --- | --- |
| 390 x 844 | [Upright](shots/before-390.jpg) | [Upright](shots/after-390.jpg) |
| 844 x 390 | [Sideways](shots/before-844.jpg) | [Sideways](shots/after-844.jpg) |
| 1280 x 720 | [Desktop](shots/before-1280.jpg) | [Desktop](shots/after-1280.jpg) |

Each sheet covers title, riddle, drawing, name, lobby, guessing, podium, champion, share picture, My creatures, creature detail and credits. The gallery check also opened Guess the Doodle first to catch styles left behind on the trip home. Links to full-size evidence: [opening](shots/after-1280-title.jpg), [race before](shots/before-1280-race.jpg), [race after](shots/after-1280-race.jpg), [podium](shots/after-390-podium.jpg), [finish picture](shots/after-1280-share.png), [gallery picture](shots/after-1280-shelf.png).

The captures use a production build in memory, reduced motion, local room messages and staged finishes. Race again launches the playable race. The riddle, course and drawing in progress can differ between captures. The animation checks run separately with motion on, then switch it off.

## Ranked fixes

1. The champion preview marked even the winner DNF. It now ranks people by match totals, excludes CPUs and shows totals without a plus sign. A real missed heat still shows DNF.
2. The first title shot could be empty, then show tiny racers. Three cutouts appear while WebGL starts. A tighter recorded grid and lower desktop camera bring the five animals forward. The opening test projects the actual mesh vertices and checks size and cropping. The still camera refits on resize.
3. Visiting Guess the Doodle could break the gallery turntable and hide the terrain labels. Separated the conflicting styles, kept focus in the detail dialog and checked that Escape returns to the shelf.
4. The phone shelf showed one full guest or cut off the fourth sideways. All four now fit in two rows upright and one row sideways. The close button is at least 44 px. Saved creatures still have a scrolling shelf.
5. The sideways guessing canvas was a narrow strip. The solo score and best now sit above the guess log, leaving the left column for the doodle and answer.
6. The podium gave most racers the same slump. The winner springs up, last place droops and the others lean toward first. Only the existing pictures move. Reduced motion stops the reactions. Each portrait has its own fallback.
7. The upright result cut off the coach's sentence. It can use two lines above the replay buttons. Short landscape keeps one line.
8. Create room looked like Back. The primary action is now gold and Back is a text button. The name form and lobby enter gently unless motion is reduced.
9. The two lobby pictures started at different heights when a label wrapped. The pictures now line up, the camel stays centered, and Invite and Leave are visually distinct. Long names keep their full title.
10. Riddles ran close to the paper edge, swatches crowded each other, and some demo labels used 11-13 px. Balanced the clue, spaced the swatches and raised those labels to 14 px.

The share picture now shows dunes or mountain peaks. The gallery export no longer draws a second stand under the clay. Credits keeps Back in reach while scrolling and retains the licence links.

## Seasonal check and assets

- The original GLB had one mesh. `art/blender/spider.py` takes the source from `skin/rivals_facing`, cuts the brim in head coordinates and fills the crown using the original triangle connections. It repaints the affected texture islands and smooths the seam normals. The body, footprint, +X facing, UV layout, 6,270 vertices and 6,000 triangles remain. The top of the removed hat no longer sets the height.
- Checked the camel, snake, both title penguins and the preview racer art. Replaced the illustrated skater's pom-pom hat and red scarf with a yellow headband and teal scarf. Removed the shelf lights, snow trim, holly and red holiday border. The cabinet and picture now use finish checks and the turntable has blue felt.
- The old seasonal fixture clues do not appear on the solo ticket or board. Both use `clue(course)` and the current desert and mountain lines. Mountain snow stays. `bauble` is also an internal sound name for boulders. The old Snowplay exhibition is not the title or playable race. Holiday Kit and Christmas Photo Studio remain credited.
- No new packages, outside art or downloads. The new `grid.webp` (36,112 bytes) uses the project's own camel, penguin and repaired spider frames. Updated assets: `spider.glb` 307,236 bytes (source 308,264), `spider.webp` 194,412, `cast.clay` 605,773, `desert.reel` 96,731, `mountain.reel` 91,523. The opening alone uses closer lanes. Later shots use the original full-width recording setup. No gameplay or training changes.

## Checks

Run from the repository root unless noted. One headless browser at a time. The capture and test scripts closed their browsers and any local servers. The mesh check first failed on the old hat, the opening size check first failed on the distant pack, and the cup check caught the preview DNF. The first full stage run tried to click Home behind More. The test now opens menu actions inside the dialog and clicks Home directly in the footer.

```text
python art/blender/spider.py
Spider: 307236 bytes
node web/src/stage/record.mjs spider
spider 194412 20.8
node web/src/stage/recordRace.mjs
cast.clay 605773
desert.reel 96731
mountain.reel 91523
python agents/polish/check_spider.py
Spider: closed, +X, 6270 vertices, 6000 faces, matching cast texture, 307236 bytes
```

The mesh check ran after the cast rebuild, before the closer grid was recorded. The grid recording wrote the same cast size.

```text
node agents/polish/capture.mjs before
python agents/polish/sheets.py before
node agents/polish/capture.mjs after
node agents/polish/capture.mjs after --gallery
python agents/polish/sheets.py after
```

Both full captures reported all three sizes captured. The before scan flagged guest cards below the viewport. The after scan only flagged licence summaries below the fold in the scrollable credits. The gallery-only check after fixing the terrain labels printed:

```text
390x844: gallery and terrain labels OK
844x390: gallery and terrain labels OK
1280x720: gallery and terrain labels OK
```

```text
node tests/stage.mjs --polish
desert: 96731 bytes, five on road, 7 lead changes
mountain: 91523 bytes, five on road, 2 lead changes
Opening size and bounds, podium reactions, reduced motion and cup places OK
Reduced-motion pack reframes after resize
```

Final run, `node tests/stage.mjs && node tests/draw.mjs` (exit 0):

```text
desert: 96731 bytes, five on road, 7 lead changes
mountain: 91523 bytes, five on road, 2 lead changes
Cold title: Play in 862 ms, 2653381 encoded bytes (27 requests)
Touch scribble inflated and ran; name and room code OK
390x844 desert: title / results triangles 87920 / 41762
390x844 mountain: title / results triangles 89112 / 39066
844x390 desert: title / results triangles 73650 / 41830
844x390 mountain: title / results triangles 70646 / 39164
1280x720 desert: title / results triangles 73754 / 51418
1280x720 mountain: title / results triangles 69178 / 50474
360x640 desert: title triangles 73650
360x640 mountain: title triangles 69064
640x360 desert: title triangles 73650
640x360 mountain: title triangles 70536
1920x1080 desert: title triangles 73754
1920x1080 mountain: title triangles 69178
1717x1317 desert: title triangles 73754
1717x1317 mountain: title triangles 68460
All camera cuts clear of controls, two runners on weak hardware, tap jumps and still poses OK
1-5 racers, fifth, DNF, reduced motion, Share, all More actions, replay and room vote/next OK
Reduced-motion pack reframes after resize
44 px controls, 14 px text, no page scroll or page errors
360x640: solo 360x419, room 360x421
390x844: solo 390x554, room 390x522
844x390: solo 474x390, room 474x390
768x1024: solo 768x734, room 768x701
1280x720: solo 742x720, room 742x720
1717x1317: solo 1137x1317, room 1137x1317
PASS: Art, targets, touch, pinch, pan, undo, palm, turn, fill and room clock
PASS: room preview -> answer with suggested animal
PASS: solo shuffles -> draw -> edit -> training -> save simulated microphone clip
```

`npx tsc --noEmit` in `web/`: exit 0, no output.

`impeccable detect --json web/src/{Gallery,Credits,Podium}.tsx web/src/{gallery,draw,responsive,credits}.css web/src/stage/{Broadcast.tsx,stage.css,podium.css} web/src/party/{Title,Party,RealParty,Share,Show}.tsx web/src/party/{lobby,derby,party}.css` returned 15 findings across the full files, including bounce easing, border treatments and layout transitions. This is not a clean detector run. Kept the existing game style and limited the new reactions to transforms.

## Weak spots

- Local Chromium with touch emulation, not physical phones or a live multiplayer service. The local Play time is not a network or frame-rate guarantee. Low-power phones still get two live racers; low-power desktops starting at 1280 px or wider get three.
- Long names still shorten on narrow seats. Some ink-only preview racers look flatter than their clay counterparts. The reactions use the whole picture, not separately rigged eyes.

## Needs from others

- `party/fake.ts` gives every scripted round racer a null time. The standalone room round preview therefore still shows DNF. The cup uses actual match points. The fixture owner can supply measured finish times for the round preview. No times were invented.
- `web/public/fixtures/riddles.json` still stores five old prompts about Santa, the sleigh, North Pole post, gingerbread and Rudolph. The data owner can retire them at source for any other clients. The current drawing UI already replaces them.
