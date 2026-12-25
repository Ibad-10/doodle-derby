# Party screens

## Before editing

1. No room entry on the title.
2. The cold phone title loads 7,041,382 bytes over 31 requests on the dev server, including Motion before the player picks a mode.
3. In landscape the drawing board drops the riddle.
4. Home hides part of the vertical demo label.
5. Portrait puts Undo and Redo beyond the visible tool strip.

## Implementation plan

Use the existing paper, pine, cherry and gold palette, Lilita lettering and Patrick handwriting. Put a skater and a race ticket side by side on wide screens and stack them on phones. Keep the animated parade available on demand rather than fetching 3D on arrival.

- Test the 30,000 byte ceiling, bounds, mirrored marks, clears, host permissions, votes and final round in `web/src/party/check.mjs`.
- Connect the title, lobby, clock and drawing board to a scripted Room snapshot and ToRoom messages. Keep solo play separate until the live client arrives.
- Adapt the existing 3D podium to one through five places, reuse its rendered frame for sharing, and bridge touch input to the current race without editing it.
- Check the state picker and solo path with one browser, then check types and build. Watch for long names, blank drawings, rotation, returning from a disconnect and reduced motion.

## What works

Play now runs the recorded solo game. The other modes use a scripted room, not a network connection. The name stays on this device. `/?room=WXYZ` opens the join form with the code filled in. `FULL` shows a full room. Use `/party.html` on the dev server to pick a state, including podiums with one to five people. Add `&clean` after `?scene=draw` or any other scene to hide the picker.

The lobby has invites, sleeping bots, reactions and host-only Start. The drawing board uses the room deadline, sends at zero and offers an editable one-tap answer. It keeps the full local drawing and sends simplified `Stroke[]` under 30,000 bytes. The room also shows a guessing round, warm-up, race preview, spectator mode, connection and host changes, the daily limit, voting, awards and the cup. Bots race but do not appear in the final totals.

The 3D podium reveals third, second, first, then the rest. Share card pairs the doodle with the player's slice of the podium. The PNG download was checked visually and measured at 1200 x 675. The native share sheet still needs a real phone.

Cold phone title on the dev server: 7,041,382 bytes / 31 requests before, 4,014,496 bytes / 25 after (43% fewer bytes). The parade loads on request. Lobby and drawing preload the race, physics, track, music and four existing bot skins. No new packages or third-party assets. The skater is original SVG. Production JS gzip: Party 5.29 kB, TrackPreview 0.59 kB, Finish 1.53 kB, Share 2.61 kB, Controls 1.68 kB. The entry bundle is 80.07 kB gzip plus 15.20 kB CSS.

## Checks

Run from `web/`, with `npm run dev -- --host 127.0.0.1 --port 5193 --strictPort` for the browser scripts. One browser at a time. The server is stopped.

```text
npx tsc --noEmit
(no output, exit 0)
npm run build
1125 modules transformed.
built in 958ms

node src/party/check.mjs
Strokes: clear, mirror, bounds, endpoints and 30 KB cap passed
Rooms: host, three rounds, hidden answer, results, votes and champion passed
Spectator seat and one to five human finishers passed

node src/party/flow.mjs
Cold title: 25 requests, 4014496 bytes
Name, invite, host permissions, copy, reaction and lobby preloads passed
Room drawing, answer and guess passed
Sent at zero
Steer, snow, vote, award and next round passed

node src/party/screens.mjs
Share: 1200 x 675 PNG
29 scenes x 3 sizes
node src/party/screens.mjs title join lobby guest wrong full draw race podium vote awards champion podium-1 podium-2 podium-3 podium-4
Share: 1200 x 675 PNG
16 scenes x 3 sizes
node src/party/screens.mjs late podium-4 podium-5
3 scenes x 3 sizes

node src/party/screens.mjs solo finish-only
Touch: ran without W and reached ice
You came 2nd!   15.55s
shelf 390 1 on the shelf, ke over My creatures
Recorded solo, gallery, notebook and rematch passed
```

Inspected 45 distinct states at 390 x 844, 844 x 390 and 1280 x 720 (135 screenshots). The first pass caught stacked awards, a caption covering the track and drawing tools crowding the clock. Fixed and checked again. The rotated shelf heading and clue have intersecting bounding boxes, but the letters are separated. The older notebook still scrolls. Temporary images removed. `node src/party/screens.mjs` now includes podium-5, the ballot and spectator view. Use `node src/party/screens.mjs solo` for the whole solo sequence. Earlier solo checks stopped at the open creature detail and later waited for a snowball target while leading; the script now closes detail first and only throws at a rival ahead.

Build warnings: MuJoCo externalizes `module`; 73 module directive warnings from dependencies. The design detector flagged the face smile, input shadow, skater easing and snowy background. Kept these details; motion is optional. A separate read-only review prompted the missing-clock guard and spectator seat check.

### Existing suite

`PLAYWRIGHT_BROWSERS_PATH="$LOCALAPPDATA/ms-playwright" npm test` failed at `check.mjs:103`: `locator.click: Timeout 30000ms exceeded` waiting for the exact button `Play`. The brief requires `Play now`. The test also skips the existing Start race screen. Ran the same keyboard assertions with these navigation steps adjusted in memory, without changing the test file:

```sh
sed -e "s/click('Play')/click('Play now')/" -e "/await click('Race')/a\\    await click('Start race')" -e "/await p.locator('.g-race').click()/a\\    await click('Start race')" -e 's|node_modules/shots|src/party|g' -e 's|src/party/${name}.png|src/party/keys-${name}.png|' check.mjs | PLAYWRIGHT_BROWSERS_PATH="$LOCALAPPDATA/ms-playwright" node --input-type=module
```

```text
Threw a snowball
Ice
You came 4th!   19.38s
Saved racer reloaded and replayed without training
```

## Weak spots and needs from others

- Room client: replace the scripted snapshot and timers in `Party.tsx` with `room.ts`, its adjusted `now()`, `send(ToRoom)`, identity and connection events. Enforce name and guess limits server-side. Invites do not yet connect two devices.
- Guessing and training: replace `GuessPreview` and the warm-up slot with `GuessRound` and camp. The sample is one chicken puzzle. Freehand answers default to the recorded lizard, not a prediction. Replace recorded animal IDs and art lookup with the actual trained racers after guessing. Bucket fills use horizontal pen marks on the wire.
- Race: replace `TrackPreview` with the live five-lane race. Mount `TouchControls` with `steer(amount)` from -1 left to +1 right, `jump(held)`, `sprint(held)`, `toss()`, `ammo: number` and `target: boolean`. Run and choose gears automatically on touch. Remove `SoloTouch` once the race owns these inputs; it currently reads the solo HUD and sends keyboard events.
- QA: update the old Play selector and both Start race steps in `check.mjs`. The dev state picker is not a production build entry.
