# Paper handoff

On a 390 x 844 phone the paper grew from 354 x 354 to 390 x 579 in solo
play (69% of the height). With five room faces it measures 390 x 547 (65%).
Turn the phone sideways and the paper fills its height.

[Before](shots/before-390-draw.png) | [Upright](shots/after-390-ink.png) |
[Sideways](shots/after-844-ink.png) | [Desktop](shots/after-1280-ink.png) |
[More](shots/after-390-more.png) | [Desert](shots/after-390-riddle.png) |
[Snow](shots/after-844-riddle.png) | [All pictures](shots/)

## What works

- The screen frames the existing 512 x 512 drawing without stretching it.
  Pinch to zoom, drag two fingers to move, or tap with two fingers to undo.
  More > Fit paper shows the whole square. A turn fits the drawing, and a
  change in browser bar height keeps the zoom. A cancelled drag keeps its ink.
- Pen, fill, eraser, undo, six colours, the palette and Done stay in reach.
  More opens the other colours, custom colour, pen sizes, shapes, mirror,
  redo, clear, tracing ideas and Surprise me. Keyboard shortcuts still work.
  The existing bucket closes small gaps. A second finger can cancel a pending
  bucket tap before it paints anything.
- The solo riddle shows one clue and the ground in order. Both shuffles work.
  The paper bounces in, the pencil scratches as it moves, keys squash and the
  drawing lifts on Done. Reduced motion skips the movement. The last ten
  seconds turn the clock red without moving the tools.
- Solo keeps +30 s. Rooms keep their clock, faces, first-stroke signal and
  automatic submission, including a blank at zero. The room answer screen
  still receives the suggested animal. Voice recording stays in training
  after Done, where the game saves it for the podium. No change to `Art`,
  `Draw` or `Riddle` props, or to what leaves the device.

## Checks

Before editing the game, `node tests/draw.mjs --before` with the capture
version of the test saved the old pictures and `original-art.json`:

```text
360x640: paper 216x216
390x844: paper 354x354
844x390: paper 342x342
768x1024: paper 560x560
1280x720: paper 560x560
1717x1317: paper 560x560
```

The first `node tests/draw.mjs` stopped at `AssertionError [ERR_ASSERTION]:
portrait paper`. The final test only reads the old fixture. It compares the
entire saved object, including the PNG, for a pen stroke and a green rectangle
at all six sizes. It also checks an open four-pixel gap before filling and
samples both sides afterwards. Two rounds of pictures. The second fixed
the double selection rings and the wrapping time button.

From the repository root, `node tests/draw.mjs --shots` (exit 0):

```text
360x640: solo 360x419, room 360x421
390x844: solo 390x579, room 390x547
844x390: solo 474x390, room 474x390
768x1024: solo 768x734, room 768x701
1280x720: solo 742x720, room 742x720
1717x1317: solo 1137x1317, room 1137x1317
PASS: Art, targets, touch, pinch, pan, undo, palm, turn, fill and room clock
PASS: room preview -> answer with suggested animal
PASS: solo shuffles -> draw -> edit -> training -> save simulated microphone clip
```

From `web/`, `npx tsc --noEmit` exited 0 with no output. The browser check
builds in memory, blocks external requests, uses Chromium touch input and
closes the browser in `finally`. No server left running.

## Limits and needs from others

- Try a real stylus, a resting hand and a moving Safari toolbar on a phone.
  The touch test uses a large contact, not hardware palm detection. Two
  ordinary fingers that land almost together before a drag count as a gesture.
  At high zoom the original bitmap can look soft. The saved PNG stays 512 square.
- The microphone check used Chromium's simulated sound. It checked saving,
  not speaker quality or playback at the podium.
- The separate room riddle in `party/Party.tsx` does not mount `Riddle`.
  The rooms owner will need to reuse the course art there. This check used
  the room preview and a controlled clock, not a live multiplayer match.
- The older `web/check.mjs` and `web/src/party/flow.mjs` expect Redo and
  Surprise me on the first screen. Open More first. Those tests were not run;
  the former also writes outside the brief's allowed folders.

## Size and sources

No packages or external assets added. Game source totals 57,880 bytes,
up 15,691 bytes before bundling. `Draw.tsx` is 33,665 bytes, `draw.css`
15,155, `Course.tsx` 3,087, `usePaper.ts` 4,490 and the new snow SVG 1,483.
The test is 17,441 bytes and the reference drawing 17,548. Keep the
reference and review pictures out of the game download.

Reused the game's `guess/canyon.svg`, camp course selection, pencil sound,
clock clips, Lilita One and Patrick Hand (OFL, licences in `web/public/assets`)
and installed perfect-freehand (MIT). The snow scene, terrain drawings and
touch-drawn cat were made here.
