# Doodle Derby QA bugs

**Summary (final, 14:05, live site https://doodle-derby-six.vercel.app). QA stopped at 14:02 on request; see the Handover in PROGRESS.md.**
1. Yes, a stranger can play from title to rematch. One real drawing on the live backend went title to leaderboard in about 2 minutes with no page errors.
2. Worst open: QA-13 (new, major). The game sends 39-45 `POST /speak` requests per session, several in the same 100 ms; the brief allows about one every 5 s. This burns voice credit and risks rate limits during the demo.
3. Second: QA-05. Your racer now has a yellow ring, but arch pillars, baubles and the near-lane rival still cover a lot of the view.
4. Third: QA-11. Separate parts of a drawing (the word "HI GO") are dropped from the 3D racer.
5. Fixed this round: QA-07 (Back), QA-10 (hung poll now offers the recorded session after 17 s), QA-12 (friendly 429 text).

**Judge view (real drawing, Play path):** It is clear: the notebook splits into "1. Coach decides", "2. Runs on Modal" and "3. Comes back", with the coach's round reasoning, eight parallel job cards with call ids, regions and timers, and results with distance, falls and a "Best" tag, plus a GPU clay sculpt. What weakens it is the end: both gears came back as the same gait ("1 Ripple (Sand) / 2 Ripple (Ice)"), so in the race the coach's choice does not visibly matter. The doodle reader also guessed my four-legged camel as a 95% "trampoline" with three legs, which is funny but makes the coach look less smart (leg correction is there to fix it).

**Fixed (retested):** QA-01, QA-02, QA-04, QA-06 (round 2); QA-07, QA-10, QA-12 (round 3).
**Still open:** QA-13 (new major), QA-05 (major, partly fixed), QA-11, QA-03, QA-08, QA-09 (minor).

Severity: blocker (cannot finish the game), major (hurts play or the demo), minor (polish).
Screenshots are in `qa/shots/`. Scripts: `node loop.mjs <tag> <0 lake|1 ridge>`, `node edge.mjs <tag> [tests]`, `node rematch.mjs <tag> <races>`, `node gallery.mjs <tag> [doodles]`, `node film.mjs <tag>`.
IDs are stable across rounds.

## Open

### QA-13 major: `/speak` is called 39-45 times per session, in bursts
- **Did**: one real drawing on the live site (`node real.mjs real1 camel`), and one fully mocked loop (`node loop.mjs r3 0`).
- **Happened**: real run: 45 `POST /speak` calls; four at 27.6 s in the same instant, ten between 29.5 s and 33.0 s, eight between 47.1 s and 50.0 s, four at 97.2 s. Mocked run (speak returns 404): 39 calls. The brief says about one line every 5 s at most. If these are pre-generated cues, they are still paid ElevenLabs calls for lines that may never play.
- **Should**: at most one `/speak` request in flight, at most one per 5 s, cache by text, and stop retrying after a failure (404/429/503) for the rest of the session.
- **Where**: `web/src/game.ts` `speak()` and the new cue preparation (countdown, workshop roasts).
- **Status**: open (reproduced twice: real and mocked).

### QA-05 major: the camera view is often blocked, and it is hard to find your racer
- **Did**: lake course, held W, screenshots every few seconds (round 1 film and round 2 loop and gallery runs).
- **Happened** (round 2, after the rear-chase camera change): the arch pillars pass right through the middle of the frame (`r2-10-race.png`, `g2-words-4run.png`), the rival in the nearest lane fills the bottom right (`g2-car-4run.png`, `g2-fish-4run.png`), and once the YOU tag fades there is no marker on the player. In `r2-11-race2.png` the "CPU Camel" label sits on top of the player and I could not tell which racer was mine. The round 1 problem (camera turning to face backwards on hits) is fixed.
- **Should**: keep a small permanent marker (ring on the ground or arrow) under the player, fade arch pillars and obstacles that come between the camera and the player, and nudge the camera off the near rival's lane.
- **Where**: `web/src/Race.tsx` `Scene` camera; `web/src/Track.tsx` (arches, labels); `web/src/Snowplay.tsx` (`Hazard`).
- **Screenshot**: `shots/r2-10-race.png`, `shots/r2-11-race2.png`, `shots/g2-car-4run.png`
- **Round 3**: a yellow ring now marks the player (good). Pillars, baubles and the near-lane rival still block parts of the view (`shots/r3-10-race.png`).
- **Status**: open, partly fixed.

### QA-11 minor: separate parts of a drawing are dropped from the 3D racer
- **Did**: wrote "HI GO" in red and blue, Done, raced (mocked).
- **Happened**: the racer is only the blue "GO" shape; the red "HI" letters are gone. The same may hit drawings with a separate head or detached wheels.
- **Should**: merge all strokes (or the largest few parts) into the puffed body, or join them with a thin bridge.
- **Where**: `web/src/doodle-skin.js` (toy builder, owned by the `../toy` agent).
- **Screenshot**: `shots/g2-words-1draw.png`, `shots/g2-words-4run.png`
- **Status**: open (seen once; will repeat).

### QA-03 minor: results bauble pile stacks in stiff columns
- **Round 2**: confetti and baubles now fall behind the paper card (fixed part). The pile at the bottom still forms rigid vertical columns that look like bar charts.
- **Should**: add a little sideways jitter so the pile spreads into mounds.
- **Where**: `web/src/Physical.tsx` `Pile` (party).
- **Screenshot**: `shots/r2-12-results.png`, `shots/r2-idle-75s.png`
- **Status**: open, partly fixed.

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

- **QA-07** Back leaves the game: on the live site Back during the workshop keeps you on the workshop; reload returns to the title. Fixed (round 3).
- **QA-10** hung poll: after 16.8 s the notebook says "The coach is slow to answer. I will keep checking, or you can use the recorded session." with working "Use recorded session" (double click safe) and "Try live again". Fixed (round 3). `shots/r3-choice-poll-hang.png`
- **QA-12** raw 429 text: now "The workshop is busy. Try again in a minute or use the recorded session." Fixed (round 3). `shots/r3-choice-create-429.png`
- **QA-01** race never ends: idle race now ends with "DNF / 4th 61.56s" and a fitting why card. `shots/r2-idle-75s.png`. Fixed (round 2).
- **QA-02** snowball with nobody ahead: button disabled with "No rival ahead"; F with a rival ahead throws (x3 to x2). Fixed (round 2).
- **QA-04** `removeChild` page error on rematch: two runs of three races, no page errors. Fixed (round 2).
- **QA-06** `/rivals` failure: live creature kept, "Live rivals unavailable. Racing against practice rivals." Fixed (round 2, twice).

## Notes from playing as a new player (round 3)
- Holding W only, never shifting: "Press 2 for ice!" appears on the ice stretch and repeats, which is clear. But the W-only player still finished 1st (16.8 s) in one run and 3rd (21 s) in another; with shifting the same course took 12.7 s. Shifting helps but is not needed to win, so a new player may never learn the gear idea.
- The controls card during the countdown is readable and goes away at GO.
- Mid-race roasts read well ("Your lizard's tail is longer than its ambition to walk.").
- Opening the race freezes the page for about 2.4 s (one long task, `node hang.mjs`). It happens behind the countdown, so it is only noticeable on slow machines.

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
