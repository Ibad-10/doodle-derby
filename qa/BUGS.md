# Doodle Derby QA bugs

**Summary (round 2, 13:30, local build of web/ at 13:00)**
1. Yes, a stranger can play from title to rematch on desktop and phone (backend mocked). Three rematches in a row ran with no page errors.
2. Worst open: QA-10 (new, major). If the poll request hangs, the player stares at "Let me see..." for 80 s before the recorded session takes over.
3. Second: QA-05. The camera view is often blocked by arch pillars, baubles and the rival in the nearest lane, and once the YOU tag fades it is hard to tell which racer is yours.
4. Third: QA-11 (new, minor). A drawing made of separate parts (the word "HI GO") becomes a racer with only one part; "HI" disappears.
5. Fixed since round 1: QA-01, QA-02, QA-04, QA-06. Partly fixed: QA-03, QA-05. Next round moves to the live Vercel site.

**Fixed (retested round 2):** QA-01 race never ends, QA-02 snowball with nobody ahead, QA-04 removeChild error on rematch, QA-06 rivals failure discards live creature.
**Still open:** QA-03 (minor, pile columns), QA-05 (major, camera view), QA-07 (minor, Back leaves site), QA-08 (minor, both gears Hop; now explained in UI), QA-09 (minor, Restart placement), QA-10 (new major), QA-11 (new minor), QA-12 (new minor).

Severity: blocker (cannot finish the game), major (hurts play or the demo), minor (polish).
Screenshots are in `qa/shots/`. Scripts: `node loop.mjs <tag> <0 lake|1 ridge>`, `node edge.mjs <tag> [tests]`, `node rematch.mjs <tag> <races>`, `node gallery.mjs <tag> [doodles]`, `node film.mjs <tag>`.
IDs are stable across rounds.

## Open

### QA-10 major: a hanging poll leaves the player on "Let me see..." for 80 s
- **Did**: `/riddle` and `POST /creatures` answer normally, `GET /creatures/{id}` never answers (twice, `MODES=poll:hang node edge.mjs r2 backend2`).
- **Happened**: the notebook shows the doodle and "Let me see..." with no progress or message for 80 s, then "Coach offline. Switching to the recorded workshop." and the recorded session plays.
- **Should**: after two or three failed polls (about 15 s), show a visible "The coach is slow..." note with "Use recorded session", the same way the 429 path already does.
- **Where**: `web/src/Workshop.tsx` live polling loop (`train`, retry and 150 s slow-poll logic).
- **Screenshot**: `shots/r2-b2-poll-hang-workshop.png`
- **Status**: open (reproduced twice).

### QA-05 major: the camera view is often blocked, and it is hard to find your racer
- **Did**: lake course, held W, screenshots every few seconds (round 1 film and round 2 loop and gallery runs).
- **Happened** (round 2, after the rear-chase camera change): the arch pillars pass right through the middle of the frame (`r2-10-race.png`, `g2-words-4run.png`), the rival in the nearest lane fills the bottom right (`g2-car-4run.png`, `g2-fish-4run.png`), and once the YOU tag fades there is no marker on the player. In `r2-11-race2.png` the "CPU Camel" label sits on top of the player and I could not tell which racer was mine. The round 1 problem (camera turning to face backwards on hits) is fixed.
- **Should**: keep a small permanent marker (ring on the ground or arrow) under the player, fade arch pillars and obstacles that come between the camera and the player, and nudge the camera off the near rival's lane.
- **Where**: `web/src/Race.tsx` `Scene` camera; `web/src/Track.tsx` (arches, labels); `web/src/Snowplay.tsx` (`Hazard`).
- **Screenshot**: `shots/r2-10-race.png`, `shots/r2-11-race2.png`, `shots/g2-car-4run.png`
- **Status**: open, partly fixed.

### QA-11 minor: separate parts of a drawing are dropped from the 3D racer
- **Did**: wrote "HI GO" in red and blue, Done, raced (mocked).
- **Happened**: the racer is only the blue "GO" shape; the red "HI" letters are gone. The same may hit drawings with a separate head or detached wheels.
- **Should**: merge all strokes (or the largest few parts) into the puffed body, or join them with a thin bridge.
- **Where**: `web/src/doodle-skin.js` (toy builder, owned by the `../toy` agent).
- **Screenshot**: `shots/g2-words-1draw.png`, `shots/g2-words-4run.png`
- **Status**: open (seen once; will repeat).

### QA-12 minor: raw server error text in the notebook
- **Did**: `POST /creatures` returned 429 with body `err`.
- **Happened**: the notebook shows "COACH UPDATE err". With a real server this would be whatever the body is (JSON or HTML).
- **Should**: show a friendly line ("The workshop is busy. Try again in a minute, or use the recorded session.") and only use the server text if it is a short plain sentence.
- **Where**: `web/src/Workshop.tsx` 429 handling.
- **Screenshot**: `shots/r2-b2-create-429-fail.png`
- **Status**: open (reproduced once with mocks; code path clear).

### QA-03 minor: results bauble pile stacks in stiff columns
- **Round 2**: confetti and baubles now fall behind the paper card (fixed part). The pile at the bottom still forms rigid vertical columns that look like bar charts.
- **Should**: add a little sideways jitter so the pile spreads into mounds.
- **Where**: `web/src/Physical.tsx` `Pile` (party).
- **Screenshot**: `shots/r2-12-results.png`, `shots/r2-idle-75s.png`
- **Status**: open, partly fixed.

### QA-07 minor: browser Back leaves the game
- **Did**: Back during training and during a race (round 1).
- **Happened**: left the site, losing the drawing and race.
- **Should**: one history entry per screen, or confirm before leaving mid-race.
- **Where**: `web/src/main.tsx` (`show(page)`).
- **Status**: open (not retested in round 2).

### QA-08 minor: both lake gears are "Hop"
- **Round 2**: the notebook now explains the same gait with surface tuning ("Evidence · Ice ... Coach picks: hop"). Race chips still read "1 Hop (Sand) / 2 Hop (Ice)", so shifting looks pointless during the race.
- **Where**: `web/public/fixtures/workshop.json` gears.
- **Screenshot**: `shots/r2-07-workshop-done.png`
- **Status**: open, explained.

### QA-09 minor: Restart sits next to the snowball button and has no confirm
- **Happened**: desktop: Restart directly below the Snow button. Phone portrait: Restart next to mute. On touch the button still says "F ·".
- **Where**: `web/src/Race.tsx` `.restart`, `.toss`; `web/src/responsive.css`.
- **Screenshot**: `shots/r1p-phone-portrait-race.png`, `shots/r2-10-race.png`
- **Status**: open.

## Fixed

- **QA-01** race never ends: idle race now ends with "DNF / 4th 61.56s" and a fitting why card. `shots/r2-idle-75s.png`. Fixed (round 2).
- **QA-02** snowball with nobody ahead: button disabled with "No rival ahead"; F with a rival ahead throws (x3 to x2). Fixed (round 2).
- **QA-04** `removeChild` page error on rematch: two runs of three races, no page errors. Fixed (round 2).
- **QA-06** `/rivals` failure: live creature kept, "Live rivals unavailable. Racing against practice rivals." Fixed (round 2, twice).

## Cannot reproduce
- Round 2: Chromium reported "Target crashed" once while screenshotting the results after a `/rivals`=503 race that followed an 80 s hung-poll test. Two reruns of the same sequence did not crash. Watching for it (could be related to the reported mid-race crash).
- Round 1: phone portrait screenshot timed out once; rerun passed.

## Checked and fine (round 2)
- 14 drawings with real pointer strokes (camel, car, snowman, bicycle, fish, spider, snake, one line, scribble, tiny dot, huge, off-centre, all six colours, words). The 3D racer clearly looks like the drawing for the car, fish, snowman, bicycle and off-centre blob. `shots/g2-*`
- Voice note with a fake microphone: Hold to record, Recording..., Listen, Keep (double click safe), Redo. Denied microphone shows "No microphone? Your racer can use its own sound."
- Controls card now shows during the countdown; held W through the countdown works.
- Keyboard: arrows, 1/2/3, chip click, F, Shift, M, R all work.
- `/rivals` 503, `/debrief` 503 and hang, `/scores` posted once per finish.
- Results now show a 3D podium with all four racers.
