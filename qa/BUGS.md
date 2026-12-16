# Doodle Derby QA bugs

**Summary (round 1, 12:50)**
1. Yes, a stranger can play from title to rematch on desktop and phone with the backend mocked. Every backend failure (slow, 429, 503, hanging, offline, bad JSON) falls back to the recorded session and stays playable.
2. Worst: QA-01. If the player stops or gets stuck, the race never ends. No time limit, no give-up button.
3. Second: QA-04. A React `removeChild` page error fires on every rematch after the first (race to results). Candidate for Ibad's mid-race crash.
4. Third: QA-05. Swinging baubles from the next lanes sit between the camera and your creature on the sand stretch, so you often cannot see yourself or the track ahead.
5. Also: if only `/rivals` fails, the player's real trained creature is thrown away and replaced by the recorded camel (QA-06).

Severity: blocker (cannot finish the game), major (hurts play or the demo), minor (polish).
Screenshots are in `qa/shots/`. Scripts: `node loop.mjs <tag> <0 lake|1 ridge>`, `node edge.mjs <tag> [tests]`, `node rematch.mjs <tag> <races>`, `node film.mjs <tag>`.

## Open

IDs are stable: QA-01..03 keep the numbers from the first version of this file.

### QA-01 major: the race never ends unless the player crosses the line
- **Did**: started a lake race and pressed nothing for 75 s (twice: `edge.mjs idle`, and a film run where W was not registered).
- **Happened**: all three rivals finished, the clock reached 68 s and kept going, caption "Hold GO or W to run!". The only ways out are R or reload. The inbox says the ridge snake was stuck at x=4.63 after 60 s at full throttle, so a real player can be stuck forever.
- **Should**: end the race at a time limit (for example 20 s after the last rival finishes) and show results with "4th / did not finish", or show a "Give up" button once the rivals are home.
- **Where**: `web/src/Race.tsx` ~line 103-106 (`result` is only set when `player.finishedAt`).
- **Screenshot**: `shots/r1-idle-75s.png`
- **Status**: open (reproduced twice).

### QA-04 major: `removeChild` page error on every rematch
- **Did**: full race, then "Redraw and rematch", draw, Done, Race, Start race, finish. Repeated three times (`node rematch.mjs rm1 3`, and `edge.mjs perf`).
- **Happened**: `NotFoundError: Failed to execute 'removeChild' on 'Node': The node to be removed is not a child of this node.` as a page error during race 2 and race 3 (around the race to results switch). The first race does not throw. The game carried on here, but an uncaught error during a React commit can blank the page; this is my best lead for the reported mid-race crash.
- **Should**: no page errors. Likely a drei `<Html>` label (CPU names, YOU tag) or the doodle-skin / toy canvas being cleaned up after its parent DOM node is already gone.
- **Where**: React commit in `assets/index-*.js`; suspect `web/src/Track.tsx` (Html labels) or `web/src/Toy.tsx` / `Race.tsx` unmount. Pinning it down with an unminified build next.
- **Screenshot**: `shots/rm1-final.png`
- **Status**: open (reproduced in two separate runs).

### QA-05 major: baubles block the camera on the sand stretch
- **Did**: held W through the lake course, screenshots every 1.5 s.
- **Happened**: on sand, big red swinging baubles from the neighbouring lanes fill a third of the screen between the camera and the player. After a hit or fall the camera swings to the front, so you look backwards past the baubles at a moment when you need to steer. Hits happen every 2-3 s on sand ("Someone rang the bell!", "A bump in the sleigh lane."), so the camera flips a lot.
- **Should**: fade or hide obstacles that are between the camera and the player (or only draw other lanes' obstacles small/transparent), and keep the camera behind on hits (the inbox also asks for this).
- **Where**: `web/src/Snowplay.tsx` (`Hazard`), camera in `web/src/Race.tsx` `Scene` (`frontUntil`, ~line 186).
- **Screenshot**: `shots/r1-10-race.png`, `shots/f1-02.png`, `shots/f1-03.png`, `shots/r1p-phone-landscape-race.png`
- **Status**: open (seen in three runs).

### QA-06 major: a failed `/rivals` call throws away the player's real creature
- **Did**: mocked `/rivals` with 503, everything else fine.
- **Happened**: the live training finished, then the whole session was replaced by the recorded camel workshop ("Coach offline. Switching to the recorded workshop."), adding another ~20 s. With a real backend this wastes the Modal run and the player loses their own creature.
- **Should**: keep the live creature and only load fixture rivals (`fixtures(course.id)`) when `/rivals` fails.
- **Where**: `web/src/Workshop.tsx` lines 69-75 (any throw inside the live block falls through to the demo replay).
- **Screenshot**: `shots/r1-b2-rivals-503-workshop.png`
- **Status**: open (code path confirmed, reproduced once with mocks; will repeat).

### QA-02 minor: snowball button does nothing when you lead
- **Did**: pressed F twice while in 1st place.
- **Happened**: count stayed at "Snow x3", nothing flew, no sound or message.
- **Should**: disable the button or show "Nobody ahead!" when there is no target.
- **Where**: `web/src/Snowplay.tsx` line 35 (`if (target < 0) return`); button `.toss` in `web/src/Race.tsx`.
- **Screenshot**: `shots/r1-keyboard.png`
- **Status**: open.

### QA-03 minor: results baubles cover the headline and buttons at first
- **Did**: finished a race, looked at results after 2.5 s.
- **Happened**: baubles fall over "You came 2nd!" and over "New riddle", then pile into stiff vertical columns at the bottom.
- **Should**: drop them behind the paper card or at the sides, and let the pile spread.
- **Where**: `web/src/Physical.tsx` `Pile` (party), `.pile` z-index in `web/src/physical.css`.
- **Screenshot**: `shots/r1-12-results.png`, `shots/r1b-12-results.png`
- **Status**: open (two runs).

### QA-07 minor: browser Back leaves the game
- **Did**: pressed Back during training and during a race.
- **Happened**: the browser left the site (went to the previous page), losing the drawing and race. Reload goes back to the title.
- **Should**: push a history entry per screen (or at least confirm before leaving mid-race), so Back goes to the previous screen.
- **Where**: `web/src/main.tsx` (`show(page)` never touches history).
- **Status**: open (reproduced in workshop and race).

### QA-08 minor: both lake gears are "Hop"
- **Did**: lake course with the recorded workshop.
- **Happened**: gears read "1 Hop (Sand)" and "2 Hop (Ice)". Shifting has no visible meaning, which undercuts the main idea (the coach picks different gaits per surface).
- **Should**: fixture/coach should prefer two different gaits, or the UI should explain why the same gait won twice.
- **Where**: `web/public/fixtures/workshop.json` creature gears (backend/fixtures owner).
- **Screenshot**: `shots/r1-07-workshop-done.png`
- **Status**: open.

### QA-09 minor: Restart sits next to the snowball button and has no confirm
- **Happened**: desktop: "Restart" is directly under "F · Snow x3". Phone portrait: Restart is next to the mute button at the top. One stray tap restarts the race. On touch the button still says "F ·".
- **Should**: move Restart away from play controls (or hold-to-restart), and drop the "F" on touch screens.
- **Where**: `web/src/Race.tsx` `.restart`, `.toss`; `web/src/responsive.css`.
- **Screenshot**: `shots/r1p-phone-portrait-race.png`
- **Status**: open.

## Cannot reproduce
- Phone portrait screenshot timed out once (30 s) mid-test; a rerun passed. Watching for it.

## Checked and fine (round 1)
- Full loop on lake and ridge; last-place finish (4th, results and podium correct); reduced motion full loop.
- Empty drawing blocked ("Even a little squiggle can race!"). Tiny, huge and scribbled drawings go through; PNG is 512x512, 10-161 KB.
- Double clicks on Play, Start drawing, Done, Race, Start race, New riddle, Fix it send one request each.
- Leg correction resends the same doodle with `legs: 6` once; training finishes.
- Keyboard: arrows drive, 1/2/3 and chip clicks change gear, Shift drains stamina, M mutes, R restarts, Space jumps.
- Backend: slow (4.5 s per call), 429, 503, hang, offline, bad JSON, `/debrief` 503 and hang. All fall back with the "Demo data" tag; debrief falls back to the local review within 6 s.
- Mute stops all audio (only the click of the mute button itself plays). Unmute restores sound.
- Phone portrait (Pixel 7) and landscape: draw tools visible and at least 44 px, touch drawing works, touch GO drives, no page scroll.
- Frame time at 1280x720 on the laptop GPU: median 16.7 ms in all four races, but p95 spikes of 50-500 ms in races 1-3 (watching).
