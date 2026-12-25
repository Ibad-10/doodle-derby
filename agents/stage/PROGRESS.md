# Stage handoff

The stage browser suite passes. The project type check and older game flow check do not. See "Needs from others" for both.

## What works

- Open `/stage.html` in the web dev server. States switches between the title, results, DNF, room and cup. Choose a world, racer count and place for solo results. `&clean` hides the picker for screenshots.
- The title opens on the desert and changes worlds every eight seconds. The scene, obstacles and camera live behind `web/src/stage/World.tsx`. Phones use low quality. Reduced motion uses a still frame.
- Draw on the paper with a finger or mouse. After a short pause, `doodle-skin.js` inflates the ink locally and the visitor runs with the cast. Tap a runner to bounce it and bump the letters. Only Create room and Join ask for a name.
- Solo and room finishes share the podium. The winner gets the close-up, then the drawings swing in. The show uses cuts of the actual race models, replacing puffed drawings as clay arrives. Only top-three finishers get confetti. Share uses the player's own picture and drawing, with a 1200 x 675 PNG download fallback.
- Race again reuses the solo racer. Redraw, new riddle, coach advice, notebook when recorded, gallery, home, voice replay and live scores are under More. Room hosts advance the match; guests wait. Points, voting and awards are under More.

## Checks

First run of `node tests/stage.mjs` failed as expected: `1 !== 0` (the old title asked for a name). The final production-build run used one local Chromium instance and no API. From the repository root:

```text
node tests/stage.mjs --shots
Cold title: Play in 794 ms, 1287203 encoded bytes (15 requests)
Touch scribble inflated and ran; name and room code OK
390x844 desert: title / results triangles 25506 / 48902
390x844 mountain: title / results triangles 15906 / 45690
844x390 desert: title / results triangles 25506 / 48902
844x390 mountain: title / results triangles 15906 / 45690
1280x720 desert: title / results triangles 31766 / 50538
1280x720 mountain: title / results triangles 19794 / 47598
1-5 racers, fifth, DNF, reduced motion, Share, all More actions, replay and room vote/next OK
44 px controls, 14 px text, no page scroll or page errors
```

Inspected the title and both podium beats in both worlds at all three sizes, plus the touch drawing and share card. Two polish rounds. `node tests/stage.mjs --inspect` captures the layout matrix alone. Shots under `web/src/stage/` are test evidence, not imported game assets. The browser and local servers closed after the checks.

Pre-tap size sums encoded navigation and resource bodies with gzip for code and JSON, after all four sheets and network idle. No physics WASM before touch. Times are local, not mobile network guarantees. Triangle counts combine the observed peak scene render count with the displayed portraits' source render counts. Portraits render separately, not each frame.

Generated the sheets and stride locally from the supplied lake fixtures, GLBs, race simulator and clay adapter. No new packages, downloads or third-party art. Existing font and sound credits are in `web/CREDITS.md`. The four WebPs total 728,114 bytes. The 4,098-byte stride is used after drawing. Regenerate from the root:

```text
node web/src/stage/record.mjs
camel 219002 14.75
penguin 168558 12.84
spider 210384 20.8
snake 130170 13.36
```

## What is weak

- The pencil follows a zigzag over the original raster ink, not the artist's actual stroke order. The title uses recorded sprite frames over live scenery. If WebGL or the binding fails, the original ink can still run flat.
- The preview stages places, uses the recorded penguin lake time and opens the sample workshop log. Solo replay can take four physical lanes, so the fifth exhibition racer sits out. The room preview still uses the existing scripted client, whose null times display as DNF. It does not fetch other players' live sculptures.
- Checked Chromium touch emulation, not a physical phone, 60 fps on device or native OS sharing. The suite opens every More item available in the offline previews, not the conditional live top ten or recorded voice. The winner size check measures the image box; unusually wide user drawings can have less visible ink. Long names truncate on the small steps.

## Needs from others

From `web`, `npx tsc --noEmit` exits 1. These are its only diagnostics (object shapes shortened):

```text
src/party/fake.ts(34,33): error TS2741: Property 'mode' is missing in type '{ ... phase: "riddle"; ... }' but required in type 'Room'.
src/party/fake.ts(101,42): error TS2741: Property 'mode' is missing in type '{ ... phase: "lobby"; ... }' but required in type 'Room'.
```

The room owner needs to initialize the lobby mode and carry `s.room.mode` into each round. Keep `shared/protocol.ts` strict. The room integration also needs to supply trained creatures by player ID and real finish times.

Ran the existing web flow from `web` with only its screenshot destination redirected to the allowed folder. Reproduce in Git Bash:

```bash
node --input-type=module -e 'import { readFile } from "node:fs/promises"; const check=await readFile("check.mjs","utf8"); process.stdout.write(check.replaceAll("node_modules/shots","src/stage/flow-shots"))' | PLAYWRIGHT_BROWSERS_PATH="$LOCALAPPDATA/ms-playwright" node --input-type=module
```

Output (exit 1, excluding Vite logs and stack):

```text
title
riddle
draw
hatch
locator.waitFor: Timeout 30000ms exceeded.
Call log:
  - waiting for getByText(/THE COACH'S GUESS/) to be visible
```

The game check needs to follow Training Camp instead of waiting for the old notebook heading, then use the new result heading and open More before gallery, notebook and redraw. `web/check.mjs` and `web/src/party/fake.ts` are outside the stage write list.
