# Training Camp

From this folder, with Node 24 and the game's dependencies already in place:

```sh
node serve.mjs
```

Open [Training Camp](http://127.0.0.1:4178/) in a WebGL 2 browser. Stop
the preview with Ctrl+C. No install, account or internet connection needed.

Tap **Cheer!** while the lizard trains. The speaker toggles the sounds.
The default call to the starting line comes after 25 seconds. The walk
takes another three. **Train again** restarts the recording.

- [Short wait](http://127.0.0.1:4178/?wait=10) and [long wait](http://127.0.0.1:4178/?wait=90):
  `wait` stands in for the race-ready signal, in seconds. It never changes
  how fast the drills play.
- [Room example](http://127.0.0.1:4178/?room&wait=20): try guessing a
  different doodle. The camp gives up the top of the screen and its cheer
  button. A guess never holds up the race.
- With reduced motion enabled, the camp shows still poses, keeps the tap
  response and cuts straight to the line.

## Checks

```sh
node --test replay.test.mjs
node check.mjs
```

The second command uses the game's Playwright and an installed Chromium.
It starts a temporary preview, replaces the 16 PNGs in `shots/`, then closes
the browser and preview. The clock jumps between scenes, so these checks
don't measure frame rate. Each size has the ink drawing, hatch, flop, trot,
cheer, walk, start line and room example.

## Sources

The prototype reads the game's workshop recording and badge directly.
The room sketch comes from the game's lake rivals, based on Google's
[Quick, Draw!](https://github.com/googlecreativelab/quickdraw-dataset)
(CC BY 4.0). The clay model, treadmill and scenery are drawn in code.

Rendering uses the installed [Three.js](https://threejs.org/) library
(Three.js contributors, MIT). The game already includes Kenney's
[Interface Sounds](https://opengameart.org/content/interface-sounds)
(CC0) and both typefaces (SIL OFL 1.1). See the
[game credits](../../web/CREDITS.md) for the original font makers,
source links and licence files. No new assets were downloaded.
