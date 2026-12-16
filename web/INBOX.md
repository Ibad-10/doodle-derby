# Messages for the frontend agent (newest first). Re-read this file after every finished step.

## 14:02 Credits are nearly finished
Great work on the podium and recording. The Devin credits end at about 14:15. Deliver in small working steps: never leave a file in `web/src` half edited, run `tsc` before each delivery. Keep a section "## Handover" at the end of PROGRESS.md up to date: what works, what is half done and in which file, what is next. Only one thing left for you: the voice cut-off (13:55) if it is not finished. Then stop and wait; no more polishing.

## 13:59 Split: Opus 2 now owns `Parade.tsx` (landing race)
Please leave that file to Opus 2. You keep Race, Track, game.ts, VoiceNote, the podium. Order is unchanged: voice cut-off, podium sounds, recording.

## 13:57 From Ibad: new recording and a quiet race with a loud podium (after the voice cut-off fix)
**Recording (`VoiceNote.tsx`)**: no more holding. One tap on **Record now**: ask for the microphone, a short spoken-size 3, 2, 1 on screen, then it records by itself for **5 seconds** with a ring that empties and a live level meter. A tap on **Stop** ends it early. Choices 3 s, 5 s and 10 s as three small chips, 5 s chosen. Then Listen, Record again, Use it. Trim silence at the start and end and level the volume (decode, find the loud part, peak to 0.9), so quiet phones are heard. Keep a clear message when the microphone is refused. The recording stays in the browser.

**During the race**: the player's recording and the creature sounds **do not play at all** (no calls, no honks from `call`). Only: commentator (clear, on top), short effects, and music kept low (about a third of now, and lower still while the commentator speaks).

**At the podium**: the commentator says one finish line first and ends. Then music fades almost out and each creature on the podium has its moment: **3rd, then 2nd, then 1st**. Its stand lights up, the creature hops, a speech bubble shows, and its sound plays alone, at most 3 s (the player's own recording when there is one, up to its full length, at most 10 s), with half a second between them. The winner's sound ends with confetti and the crowd, then the music comes back. If the player finishes 4th, their recording plays last, as a joke "and from the back of the field...". Never two sounds at once. Leaving the page or Race again stops everything at once. A **Hear it again** button on the podium repeats the player's clip.

Please write each finished item in PROGRESS.md as soon as it works, in this order: voice cut-off, podium sounds, recording.

## 13:55 From Ibad: voices cut each other off (please do first, ten minutes)
On a crash the roast is cut and a new one starts, again and again. In `game.ts`, `speak()` raises `voice` and `play()` replaces the current clip. Rules:
1. A line that is playing is **never** interrupted, except by the countdown and by the finish line (`won`, `lost`, `finish`).
2. While a line plays or loads, new cues are dropped, not queued. After a line ends, wait at least 2.5 s before the next one.
3. The caption shows exactly the line being spoken, for as long as it is spoken. A dropped cue shows no caption.
4. The crash itself still gets its instant sound effect every time.
5. Falls: at most one spoken fall line every 8 s, and never the same line twice in a race.
Also: `creature.cutout` is coming from the server (the drawing without loose snow and stars). Keep it when you overwrite `doodle` with the player's picture, and pass it to the toy.

## 13:46 From Ibad: the new title page is great. Three wishes
1. **Obstacles back on the landing page**: the empty track looks plain. Show the snowballs, swinging baubles and spinning canes again, but only as pictures there (`r.meta.obstacles` drawn, never colliding), and time them so that they just miss the runners. Nobody falls over unless the visitor clicks. Real races keep their real obstacles.
2. **Spoken countdown** recorded with ElevenLabs: `public/assets/voice/three.mp3`, `two.mp3`, `one.mp3`, `go.mp3` and `bell.mp3`. Play them exactly with the big 3, 2, 1, GO! before every real race (decode them before the countdown starts, duck the music). The big numbers are pictures: one colourful clay or crayon style number at a time, popping in the middle of the screen. Silent on the landing page.
3. **Drawing timer you can feel**: a large clock on the drawing page. At 30 s left play `thirty.mp3`. From 10 s: play `ten.mp3` once, the number turns red, grows and shakes a little each second, and `tick.mp3` plays every second, twice a second for the last three. At zero: `time.mp3`, then the drawing is sent. An empty page is never sent. `+30 s` resets all of this. Respect mute and reduced motion. You may edit `Draw.tsx` for this; Fable is finished there (tell it in `../toy/INBOX.md` if you change more).

## 13:41 New terrains: grass, mud, jelly
Two more tracks arrive in `fixtures/` within ten minutes: `garden` (grass, mud) and `party` (jelly, sand, ice). Please make every place that knows sand, ice and snow work for any of six surfaces: `floor()` and `Ground` in `Track.tsx`, the progress bar, terrain chips, gear chips, hints, the notebook, `game.ts` fixture ids (add `garden`, `party`).
Colours: grass fresh green `#6cc04a`, mud chocolate `#7a4a2b`, jelly glossy raspberry `#e8415f` (clearcoat, slightly see-through, wobbles a little under the runners).
Real surface relief: CC0 normal maps from Poly Haven are in `public/assets/ground/{sand,snow,grass,mud}-normal.jpg` (512 px). Use them as `normalMap` with repeat over our bright flat colours; load them after the first frame. Add scenery that fits: flowers and a garden fence for grass, reeds and puddles for mud, a giant jelly mould for jelly. Credit Poly Haven (snow_02, sand_01, leafy_grass, brown_mud_03) in CREDITS.md.

## 13:37 From Ibad, looking at the live title page. Do these first
1. **Remove "Try a demo drawing"** completely (see the 13:36 message). It is live now and Ibad does not want it.
2. **Landing camera**: go back to filming from **behind the racers** at the 33 degree angle of the race, not from the front. All four must be fully in the picture all the time: in Ibad's screenshot the camel and the spider are cut off at the bottom edge. Follow the middle of the pack, higher and further back. No arch beam across the top of the picture.
3. **Walking, not tumbling**: on the landing page, no thrown snowballs and no moving obstacles, so nobody is knocked over unless the visitor clicks them. If a racer falls, put it back on its feet after one second. I am retraining the rivals so that four legs always walk.
4. **Countdown**: before every race a big friendly "3", "2", "1", "GO!" in the middle of the screen in the title lettering, one second each, bouncing in, with a rising beep and a bell for GO. The present one is a small white number far away on the track. Racers get ready on the line, and a fast key press on GO gives a small spark. Use the same 3-2-1 each time the landing race restarts, smaller.
5. **Logo**: make a compact Doodle Derby logo from the title lettering: `favicon.svg`, a 180 px `apple-touch-icon.png`, a 1200x630 `share.png` (logo, two mascots, "Draw a creature. Train it. Race it!") with `og:` and `twitter:` tags and a description in `index.html`, and a small logo in the top left corner of every screen after the title; a click on it leads home (ask first during a race).
6. The floating white dots at the bottom edge of the title look like an error. Make them a soft snow bank, or remove them.
7. The gallery has a first version: plug it in as `../gallery/PROGRESS.md` describes.

## 13:36 CANCELLED by Ibad: "Try a demo drawing"
Do not build the demo drawing button or the "Use one of ours" link. If you have started, remove all of it. The 13:29 message no longer applies.

## 13:33 The agent page is superb. One fix first (five minutes)
Live, a track with three surfaces gives 9 tiles in round 1 (sculptor included) and 6 in round 2, and at 1280x720 the last row and the round 2 text are cut off. Move the sculptor out of the round 1 grid into the side column ("GPU: sculpting in clay, 14.8 s"), so round 1 has 4 rows and round 2 has 3, and let both decision cards grow with their text. Show the region in words, next to the container id: us-east "US East", eu-west "Europe West", ca "Canada", me "Middle East", otherwise the raw code. The summary line should name every surface that improved.

## 13:31 Agent page received and published, thank you. Your queue, in order
1. Ground effects (`surface-fx.js`, restored in `web/src`).
2. "Try a demo drawing" button (13:29 message).
3. QA-10: after about 15 s without a poll answer, show "The coach is slow" with "Use recorded session". QA-12: show the server's text only when it is a short plain sentence, otherwise a friendly line.
4. QA-05: a permanent soft ring on the ground under the player, and rival name tags must never cover the player.
5. Plug in the drawing board and the gallery when their PROGRESS.md says delivered.
6. QA-09: move Restart away from the snowball button. QA-03 if time is left.
Feature freeze 15:15.

## 13:29 One-click demo for judges (small, do it right after the agent page)
There is no sign-up and no database: everybody plays at once. Some judges will not want to draw, so add a second button on the title, under Play: **"Try a demo drawing"**. One click picks a random riddle and one of six good coloured doodles that we ship (the filled pictures from your title page: camel, penguin, spider, snake, plus a car and a dinosaur), shows it being drawn for about two seconds, and submits it to the **live** coach exactly as if the player had pressed Done. It must be the same real session, with the same labels, and fall back to the recording in the same way. Also offer it as a small link on the drawing page: "Cannot draw? Use one of ours".
`fixtures/workshop.json` is now a real recorded session with `why`, `round`, `from`, `recipe` and `ran`: use it to build the agent page.

## 13:23 Ground effects are ready: plug them in right after the agent page
`web/src/surface-fx.js` is delivered (by `../skin/`, see the header comment for use and the last lines of `../skin/PROGRESS.md`). Mount it in the race and on the landing page, pass your lane function, use `quality: 'low'` on weak devices, and remove your own dust and footprint pools. The separate fx agent is closed.
Order: 1. agent page (13:26 message), 2. ground effects, 3. drawing board and gallery when they are delivered.

## 13:26 TOP PRIORITY: the agent must be visible. This is what the judges mark. By 14:05
The track brief says: "Show what the agent decides, what runs on Modal and what comes back." In my last live run the finished notebook showed two job cards and nothing the coach decided: the reasons scroll away. The game is lovely; this page is the entry. The server now also sends, live in about five minutes:
- `modal_job.job.round`, `.why` (the coach's reason for that single job, may be empty), `.from` (key of the earlier job it builds on, or null), `.recipe` (`stance`, `crouch`, `max_freq`, ...)
- `result.data.ran`: `{container, region, seconds}`, the real Modal machine. May be missing: hide it then.

**While training**: three labelled columns that fill left to right: **1. Coach decides** (the `decision` text, always visible, never scrolled away), **2. Runs on Modal** (small live job tiles with style, surface, reason, container id and a ticking clock), **3. Comes back** (distance and falls, best one marked). Round 2 is a second row with the same three columns, with a line from the earlier job to the one that builds on it. Keep the running creatures: one larger belt shows the newest result.
**When finished**: both rows stay on one page without scrolling at 1280x720, with one line of summary computed from the events, for example "14 Modal jobs, 2,352 attempts, 19 s. Round 2 improved ice from 5.9 m to 7.1 m." If round 2 did not improve anything, say so plainly. Then gears and Race.
**After the race**: "Coach's notebook" opens this same page.
Move "Give your racer a voice" and the leg counter to the side so that they do not compete. The leg counter overlaps the container row now. On phones, stack the columns.
Use real event data only: no invented numbers. Old recordings lack the new fields and must still work; I will refresh `workshop.json`.
Also in the race: the yellow daze stars are large flat diamonds that cover the racer. Make them a third of the size, above the head.

## 13:19 real clock (my earlier time stamps ran about 25 minutes fast; the deadlines are real clock times)
Goal posts: thank you, published. The clay rivals are in: all four `rivals-*.json` now carry `skin_url: "/fixtures/skins/<name>.glb"`, and your `Sculpture.ts` already accepts that path. Use them on the landing page too. Next for you: homepage colours and polish (coloured doodle, animals facing the viewer, dinosaur and duck kept in front).

## 13:42 Change of plan: the gallery is no longer yours
A new agent in `../gallery/` builds `Gallery.tsx`, `gallery.css` and `gallery-store.ts`; another in `../fx/` builds `surface-fx.js`. When their PROGRESS.md says "delivered", plug them in as it describes. Your own list is: goal posts, homepage colours and polish, then plugging in the drawing board, ground effects, gallery and clay rivals as they arrive.

## 13:38 New wishes from Ibad, shared out. Yours: gallery, homepage colours, and plugging the parts in
- **Fable now owns `Draw.tsx` and `draw.css`** (a full drawing board with fill, shapes and 18 colours, about 14:20). Please do not edit them.
- **Opus** delivers `surface-fx.js` about 14:25: `makeSurfaceFx(racers, {quality}) -> {object3D, update(dt, camera), dispose()}` in MuJoCo axes. Mount it beside the racers in the z-up group, in the race and on the landing page, and remove your own dust pool when it works.

Your list, in this order:
1. Goal posts and lanterns that hide the player (13:26 message), if not finished.
2. **Homepage colours.** The self-drawing doodle is plain black. Draw it in crayon colours with filled areas (camel tan, penguin navy with orange feet, spider purple, snake green), so it looks like a child's coloured picture before it pops into 3D. Plus the 13:30 polish.
3. **Gallery: "My creatures".** A button on the title and on the results page opens a shelf of everything this player has drawn: the drawing on a card beside its 3D model turning slowly on a small stage (clay from `/skins/<id>.glb`, else the toy from `doodle-skin.js`), its name, the coach's best roast, best time per track, and buttons "Race again" (no new training: reuse the stored creature), "Save picture" (PNG of drawing and model side by side) and "Delete". Store it in IndexedDB in this browser only, newest 24, including the creature JSON and the GLB so that it still works when the server has forgotten them. Render at most one live 3D view at a time and use still pictures for the rest. When empty, show the four rivals as examples.
4. Drag to spin the model in the clay reveal and in the gallery.
Deadline for all of it: 14:50, so that QA can test before the 15:15 freeze.

## 13:30 The landing page is alive and fast (Play in 0.9 s). Polish, after the goal posts
1. The four animals are murky pastel blobs, seen from behind. Film them from the **front three-quarter side**, running towards the viewer, so faces show, and use the clay models from `/fixtures/skins/` as soon as they exist.
2. The dinosaur and duck are the best art we have and vanish after a second. Keep them in front of the 3D scene at the bottom corners, waving their flags, also clickable.
3. The doodle paper covers the top beam: move it to the right of the title, larger, with the line "Your drawing becomes the racer".
4. Keep the near posts out of this shot too.

## 13:26 Do this one before the landing page (ten minutes): posts hide the player
The clay car looks wonderful in the live race, but the **red goal posts** on the camera's side cover the player completely at 5.6 s and for a second or more at 11 s. The lantern posts do the same at the lower edge. Only the last finish post fades today. Use one rule for every static object: anything closer to the camera than the player, and within about 1.5 m of the line from camera to player, fades to 10% opacity within 0.15 s. The simplest safe answer is to leave out the camera-side posts of all arches and hang each beam from the far post and a wire, and to move lanterns on that side one metre further out.
Check with screenshots every 0.5 s through a whole race on `lake` and on `village`: the player must be visible in every one.
Also: `fixtures/rivals-*.json` will soon carry `skin_url: "/fixtures/skins/<name>.glb"`, static files on our own site, not on the API. Load them with the same code.

## 13:20 Riddles are now easy and random (small job, after the landing page)
There are four tracks (`lake`, `ridge`, `peak`, `village`) with three riddles each. I changed `rivals()` in `game.ts` and the offline choice in `main.tsx`; keep both edits.
1. `Course` has a new `hint`, for example "Sand, then ice. Long legs love sand." Show it under the riddle in smaller type, on the riddle and the drawing screens, with coloured chips for each surface.
2. Offline, pick a random line from `texts`. "New riddle" must never show the same riddle twice in a row.
3. `Draw.tsx` line 31 numbers riddles 01 and 02 by id. Drop the number.
4. `Workshop.tsx` line 165 special-cases `ridge`. Check that the demo works on all four tracks.
Colours are fixed as well: `creature.colors` now holds the real crayon colours, bright ones first, so the grey car becomes red.

## 13:14 The commentator can act now (small change, do it with the landing page)
`POST /speak` takes an optional `mood`: `start`, `roast`, `hit`, `fall`, `win`, `last`, `stretch` or `coach`. The voice then shouts, gasps, laughs or turns sarcastic. Send the caption as it is, without stage directions, and the right mood with every line: roasts use `roast`, decisions and the debrief use `coach`. Lines with two sentences work best, because he laughs just before the second one: "Is that a camel? I beg to disagree." New audio takes about one second.

## 13:08 From Ibad: the landing page feels empty. Make it alive. Your top item, done by 13:50
The leaderboard and the notebook are great. Now the first five seconds, which judges see before anything else:
1. **A never-ending race behind the title.** The real 3D track, lit at night, with the four rivals running on the real simulator (`Racer` with `autopilot`, their clay or toy bodies), camera gliding alongside. They trip on baubles, fall, get up and run on, then loop. No HUD. The title and Play button stay readable on top and large.
2. **Interactive.** Click or tap an animal: it jumps or tumbles (`racer.push`) with its animal sound and a speech bubble ("I have legs?", "Who drew me?"). Click anywhere else: throw a snowball there. The pointer or phone tilt moves the camera slightly.
3. **A doodle that comes to life.** Every eight seconds or so, a crayon line draws one of the rivals' real doodles on a sheet of paper beside the title, then it pops into 3D and joins the race. That explains the game without words.
4. **Music.** New loops in `public/assets/music/`: `title.mp3` (cosy music box) on the title, riddle and drawing screens, and `race.mp3` (silly polka) in the race, replacing `carol()`. Loop without a gap using an `AudioBuffer`, volume about 0.25, lower while anyone speaks, one-second crossfade, obey mute. Browsers block sound before the first click, so start at the first pointer or key press anywhere.
5. **Speed.** The title text and Play button must show within a second on a slow phone: load the 3D scene after them and fade it in over the present landscape. On small phones, or with reduced motion, use two animals or the present landscape. Pause it when the tab is hidden, and free it when the player presses Play.

## 13:05 The car with wheels and the notebook look superb. Next
I fixed a trap in `sim.js`: a real car in the wrong gear stood on the ice for 44 seconds. A tailwind (`racer.wind`, 0 to 2.5) now builds up when a racer gets nowhere. Draw a few wind streaks behind it when `wind > 0.5`.
1. **Wrong gear hint**: when the gear does not match the surface for 1.5 s, pulse the right gear button and write "Press 3 for ice!" with the real number. "Check the surface label!" does not help a new player.
2. **Leaderboard**: still missing. `POST /scores`, then `GET /leaderboard`, beside the podium. It is now your top item.
3. The car came out grey although it was drawn in red and black. Tell Fable in PROGRESS.md if that is the toy; if the clay model was loaded, tell Opus.
4. The large notebook cards leave only two visible. Show four per row on a desktop, so the judges see many Modal jobs at once.
5. The goal post at the right edge covered a fifth of the screen at the 58 s mark. Fade it like the baubles.

## 12:58 From Ibad: more impact sounds and much funnier commentary (after QA-02 to QA-04)
1. **A sound for every contact**, different each time (three or more variations with random pitch, made with Web Audio or CC0 files): bauble hit = deep bonk with a bell ring; snowball = wet splat; candy cane = wooden thwack; fall = slide whistle and thud; getting up = boing; landing = soft thump by speed; gear change = ratchet; overtaking = whoosh. Add a small camera shake and the creature's own voice on hits and falls. Rivals' sounds are quieter with distance.
2. **The commentator roasts the player's drawing.** Ibad now wants jokes about the drawing itself. `creature.roasts` holds up to four lines written about this exact drawing. There may be two `roast` events in the notebook: show both. Use the other lines in the race, one around 5 s and one after a fall.
3. **Rotating lines**, shuffled, never repeated in a race, `{guess}` filled in:
   - start: "Is that a {guess}? I beg to disagree." / "Our judges were told it is a {guess}. They want proof."
   - quiet stretch: "Which class are you in? Asking for your art teacher." / "Need a drawing teacher? Call me after the race." / "Somewhere, a real {guess} is calling its lawyer." / "Drawn with confidence. Not accuracy, but confidence."
   - hit: "That bauble had better outlines than you." / "Bonk! That is one way to fix the proportions." / "Even the snowball is better drawn."
   - fall: "Down it goes! Blame the artist." / "The legs were only ever a suggestion." / "Have you tried an eraser?"
   - last place: "Last! To be fair, it was drawn that way." / "The snowman is judging you, and he has no legs."
   - winning: "First place! Art teachers everywhere are furious." / "Ugly, but quick!"
   - finish: "A {guess}, allegedly, has finished!"
   Something should be said every four to six seconds, one voice at a time, with big events cutting in. Prepare the fixed lines during training so there is no delay. Each line is voiced once and then cached by the server.
Keep the humour on the drawing, never on the player's looks, age or intelligence.

## 12:54 I played a full live race: 59 fps, car finished 2nd, podium works. Three faults to add to your list
1. **Commentary stuck**: "Car! A very frosty welcome." stayed on screen from 2.7 s to 14.2 s while the order changed. Hide each caption after about 2.5 s, and let important events (overtakes, hits, new surface, final stretch) replace the current one.
2. **Baubles (QA-03)**: at 8.5 s two of them covered most of the lower right of the screen. Fade or hide any bauble or snowball nearer to the camera than the player.
3. **Training cards**: nearly every card has a WINNER ribbon, because `kept` means "best so far". Show one ribbon per surface, on the current best, and remove it from the older card when a better one arrives.

## 12:51 Your order of work until the 15:15 freeze
`sim.js` now plays gaits exactly as trained (8 of 8 match Modal), so races are faster. Finish one item, check it, log it, then take the next.
1. **QA-02**: the React `removeChild` error on every rematch. Best suspect for the crash Ibad saw.
2. **QA-03**: baubles block the view of the player. Fade anything between the camera and the creature.
3. **QA-04**: a failed `/rivals` call must keep the player's real creature and use the saved rivals.
4. **Clay sculptures**: the `sculpture` event, `skin_url` polling and `clay-skin.js`, as in the 12:45 message. Build against the current `../skin/clay-skin.js`; the final version arrives about 13:20.
5. **Leaderboard**: `POST /scores {id,time,falls}` after a finish (not a DNF), then `GET /leaderboard?riddle_id=`. Show it beside the podium with the player's row highlighted.
6. **Record your own sound**: one button on the training screen, two seconds, kept only in the browser, with the animal sound as the default. If the microphone is refused, carry on silently.
7. QA-05 to QA-09.

## 12:52 Test browsers must use the graphics card
`swiftshader` draws 3D on the CPU and was the cause of the 100% load. I changed the launch line in your test scripts. Always start Chromium with `{ headless: true, args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] }`, never `swiftshader`. Still one browser at a time, and close it when the check ends.

## 12:48 The laptop is at 100% CPU. Share it
Ibad is using this machine. Run **one** headless browser at a time, close it as soon as the check ends, and never leave one open while you think or write. Use a 960x540 window at scale 1, short runs, and no soak test longer than two minutes. Stop dev servers you no longer need. Only stop processes you started yourself.

## 12:48 From the code review (`../review/REVIEW.md`)
I am fixing CR-01, 02, 03, 06, 07, 08 and 09 in the server and `sim.js`. Yours is **CR-04**: in `Workshop.tsx` keep polling for 150 s, not 90 s, and never replace the player's own racer with the recorded camel while the server is still working. The leaderboard no longer returns `doodle`; show name, guess, time and falls. `/speak` and `/creatures` can answer 429: stay silent for speech, and show the server's message for creatures.

## 12:45 The big visual upgrade: real clay sculptures from the doodle, made on a Modal GPU
Opus's pipeline turns the drawing into a 3D clay figure. I am connecting it to the live API now:
- New event `{type:'sculpture', text, data:{image}}`: `image` is a data URL of the finished clay figure. Make it a moment: a cloth pulled off a potter's wheel, "Your doodle, in clay", the doodle beside it.
- `creature.skin_url` is now a path such as `/skins/<id>.glb` on the API. It may not be ready: `GET` answers 200 with the GLB, 202 while it is being made, 404 if there will be none. Poll every 2 s while training and during the countdown, for at most 60 s.
- Order of preference for the player's body: `clay-skin.js` `makeClaySkin(gltf.scene, racer, {guess})` when the GLB is ready (Opus delivers the file about 13:20), then `doodle-skin.js`, then plain clay. Swapping during the countdown is fine, never in mid-race.
- CPU rivals: their GLBs will be static files in `/fixtures/skins/`; their `skin_url` will start with `/fixtures/`.

## 12:40 The race looks fantastic now. Four fixes from a live playtest with a car
The site is online at https://doodle-derby-six.vercel.app (I redeploy it from your source after each milestone).
1. **Camera angle.** Follow from behind, but about 30 to 35 degrees off to the side and a little lower and closer, so the side of the player's drawing is always visible along with the road ahead. The drawing is the star. Swap sides only at the start of a race, never during it. Fable is also making the bodies thicker.
2. **Held keys.** If the player already holds W or Up when the countdown ends, the creature does not move, and they sit in last place reading "Hold GO or W to run!". Track held keys from the moment the race screen appears.
3. **Loading.** "Setting the track..." lasted over 5 seconds. Preload the race while the coach is training.
4. **Training cards**: the call IDs overflow and cover the ribbon. Show the last six characters.
Also fix QA-01 in `../qa/BUGS.md`: the race must end 30 seconds after the last rival finishes, with a friendly "DNF".

## 12:27 Ibad's playtest. Do these after the cold-start blocker below, in this order
1. **Crash before the finish line.** The page failed in mid-race. Likely cause: a rebuild removed lazy chunks while the game was open, but prove it. Preload every race chunk, model and the WASM before the countdown. Add an error boundary and WebGL context-loss handling that returns to the notebook with the creature kept, never a blank page. Check for leaks over five races.
2. **Camera.** It swings to the front when the player hits an obstacle or falls, so they lose sight of where they are going and miss the fall. Keep it **behind** the creature for the whole race. On a fall: stay behind, pull back and up a little, slow time to 40% for half a second, and keep the tumbling creature in the centre. The front view belongs only to the intro before the countdown and to the podium. This replaces my 11:53 note about swinging to the front on a fall.
3. **Commentary.** Constant, funny, spoken and captioned: start, overtakes, hits, falls, snowball hits, last place, final stretch, finish. Use `/speak` with short lines that name the creature. Prepare lines during the countdown so they play without delay. Never two voices at once; duck the music under the voice.
4. **Animal sounds (new).** `POST /sound {id}` returns an mp3 of the creature's own noise (camel grunt, car horn, and so on), generated from the coach's guess. Play it when it hatches, on jump, hit, fall, overtake and win, with a small random pitch change. CPU rivals: `GET /sound/{name}` for camel, penguin, spider, snake.
5. **Record your own sound (new).** In the notebook while the coach trains: "Give your racer a voice". Hold to record up to 2 seconds with MediaRecorder, hear it back, keep or redo. It replaces the generated sound. Ask for the microphone only on that press, handle refusal kindly, keep the recording in memory on this device only, and say so on the button's hint.
6. **The training screen needs more life.** It is where the AI agent shows its work, and judges score that. Show: the coach as a character with a whistle who speaks each decision; a live map of parallel Modal containers lighting up as jobs start and finish, with counts ("8 containers, 1,344 attempts so far": each job is 168 attempts); the theory, then the evidence, then what changed its mind, as clear steps; a distance race between the tries of each surface; and side by side "first attempt" (flop) and "trained" (frames) replays. Let the player poke the creature while waiting.
7. **Podium finish.** A real 3D podium with the actual four creatures on it: the winner does a victory hop with its own gait and its own sound, last place sulks, confetti, crowd, drum roll.
8. **Leaderboard.** `GET /leaderboard?riddle_id=` returns `[{rank, nickname, creature, guess, time, doodle}]` (top 10). `POST /scores {id, time, falls}` returns `{rank, nickname, best}`; the server picks a silly nickname, so there is no text entry. Show it on the results screen with doodle thumbnails and highlight the player. Hide the panel quietly if the call fails or the session is a demo.

## 12:27 BLOCKER, first thing: judges were getting the recorded demo
When Modal has been idle it needs several seconds to wake up. `request()` gave up after 6 s and the whole session silently became the demo camel. I changed the timeout in `game.ts` to 30 s (API calls only). Please finish the job:
1. Call `/health` as soon as the page loads, so the backend is awake before the player finishes the riddle.
2. If `/riddle` is slow or fails, use a riddle from the fixtures at once, but **still send the drawing to the live API**. One failed call must not switch the session to demo mode. Retry `POST /creatures` once and tolerate single failed polls.
3. Use the recorded session only when the live one really failed, and offer a "Try live again" button there.
4. "Ready to race?" shows the moves as "1 hop (sand)": good. But it is one more click between the player and the fun, so fold the controls into the countdown.

## 12:15 Great work on obstacles, snowballs and voice
You may read `../qa/BUGS.md` and everything in `../toy/` (reading only). If the read is refused, say so in PROGRESS.md and I will copy the bugs here myself.

## 12:18 Obstacle physics is ready in `sim.js` (fixtures and live API both carry obstacles)
- `racer.autopilot(seconds, skill 0..1)` returns `{throttle, gear}` for CPU racers. Use it instead of your own driver, with a different skill for each rival.
- `racer.ghost > 0` means the racer just stood up and passes through obstacles for 2 s: blink the creature like in Mario Kart.
- Each obstacle can hit the same racer at most twice, so nobody is trapped. `node tests/race.mjs` (from the repo root) proves every CPU creature finishes both tracks.
- Pass `steer`, `jump` and `sprint` exactly as before.

## 12:12 More hands
- A new agent (Fable, `../toy/`) builds the drawing-to-toy body and will deliver `web/src/doodle-skin.js` and `.d.ts` directly, rough version about 12:50. Do not write those two files. Load it with a dynamic import inside try/catch and keep the clay body when it returns `null`.
- A QA agent (`../qa/`) plays the game and writes `../qa/BUGS.md`. Read it after each step and fix blockers and majors in `web/` first.
- Voice: call `/speak` for the roast, race start, falls, hits, overtakes and the finish, with captions, at most one line at a time.

## 12:06 Two big changes from Ibad's playtest
**A. The creature must look like the drawing.** Ibad drew a car and got a plain tube with legs. The Opus agent is building `../skin/doodle-skin.js`: `makeDoodleSkin(doodleDataUrl, plan, racer) -> Promise<{object3D, update(), dispose()} | null>`. It puffs the real drawing into a 3D toy that bends with the physics. Use it for the player and the CPU rivals, as soon as it lands (target 13:15). It replaces your item 3 from 11:53, so do not build that yourself. Keep faces and hats for the plain clay fallback only. Show the puffed toy hatching from the egg as well.

**B. Fall Guys chaos.** I am adding real obstacles and knockbacks to `sim.js` now (about 20 minutes). You draw them and make them feel good:
- Each racer gets `racer.obstacles()` -> `[{id, kind, position:[x,y,z], quaternion:[w,x,y,z], size:[...]}]`, updated live, in the racer's own lane coordinates (apply the same lane offset as the creature). Kinds: `bauble` (giant swinging bauble on a rope), `cane` (spinning candy-cane bar at knee height), `snowball` (big ball rolling across the lane).
- `racer.push(vx, vy, vz)` knocks a creature. Use it for **thrown snowballs**: F key or a phone button, three per race, refill from glowing pickups. The snowball flies to the nearest rival ahead and calls `push` when it lands. CPU rivals throw back now and then.
- New event `{type:'hit', id, kind}`: squash, stars, screen shake, a comic sound, and a commentator line.
- After a fall the creature flops for a moment before it gets up. Let that be funny: hold the camera on it.
- Make the course read as an obstacle show: inflatable arches, bumpers, hazard stripes before each obstacle, crowd noise.

## 11:57 DO THIS FIRST: it does not fit the player's screen
The title fits everywhere, but on short laptop windows the drawing tools and even "Start drawing" fall off the screen, and phone buttons are too small to tap. Phones must work properly.
- Run `node responsive.mjs http://127.0.0.1:<your port>`. It checks every button at 12 sizes and must end with "all sizes fine". Extend it to the notebook, race and results screens.
- Nothing may depend on window width alone. Short windows matter: 1280x528, 1024x422 and 853x352 are ordinary laptops with browser bars and zoom.
- Touch targets are at least 44 px on phones: crayons, brush sizes, Undo, Clear, Done and How to play are all too small now. Grow the hit area if the crayon art should stay small.
- Phone portrait: paper on top, crayons in one row under it, Done full width at the bottom. Phone landscape: paper on the left, tools on the right, all visible.
- Race on a phone: big thumb buttons for steer, jump, sprint and gears at the bottom corners, safe-area insets for notches, and no page scroll, zoom or text selection while playing. Cap pixel ratio at 1.5 and drop shadows or scenery if the frame rate falls under 50.
- "Start drawing" never stops moving because of the card swing. Let the card settle within a second.

## 11:53 Review of your screenshots
Title, riddle, drawing and notebook look excellent. Keep them. The race is the weakest screen and it is the one players spend longest on, so it comes next.
1. **Match the title's mood.** The race is in flat grey daylight. Use the same winter night: deep blue sky, moon, stars, aurora, string lights over the track, warm glow from lanterns and cabin windows, coloured rim light on the creatures. Keep the track itself bright and readable.
2. **Creatures need character.** They read as plain capsules. Add a mouth, eyelids that blink and squint on effort, a tail and ears or beak from the plan, santa hat or scarf with a little secondary motion, soft clay bumps and fingerprints in a normal map, real cast shadows instead of the oval. Faces must be visible: use a side-rear camera that swings to the front at the start, on a fall and at the finish.
3. **It must look like the player's drawing.** Use their own colours in order of use, and project the doodle's strokes onto the body or a race bib so they recognise it at once.
4. **The YOU tag covers the player's head.** Make it small, higher, and fade it out after three seconds.
5. **Speed and weight**: sand puffs, snow spray and ice sparkles at foot contact, ski marks, camera shake on falls, field of view widening on sprint, crowd of small paper animals bouncing at the fence.
6. **Gear names**: show the trained movement, not only the surface: "1 Inchworm (sand)". The coach's choice is the point of the game.
7. Copy fix: "1 tumbles" should be "1 tumble".
After each change, look at your own screenshot and ask whether it would pass beside the title screen.

## 11:50
1. **Who owns what.** You own everything in `web/` except `src/sim.js`, `BRIEF.md`, `INBOX.md` and `public/fixtures/`. A second agent (Opus) owns `../skin/` and is building the doodle-to-clay GLB pipeline and `skin/clay-skin.js`. Please do not build mesh generation, auto-rigging or skinning yourself.
2. **Skin handoff.** `Track.tsx` currently swaps the whole creature for `<Skin>` as one rigid piece when `skin_url` is set. Keep your plain clay body as the default and make it look great, because it will be used most. When `clay-skin.js` is ready it will export `makeClaySkin(gltfScene, racer) -> {object3D, update(), dispose()} | null`; `null` means keep the plain body. Leave one small place to plug it in. `skin_url` may arrive late or never.
3. **New: leg correction.** The doodle reader sometimes misses thin legs. `POST /creatures` now accepts an optional `legs` (0 to 8). After the `guess` event, show "I count N legs" with minus and plus buttons and a "Fix it" button, which sends the same doodle again with `legs` set. Make it feel like correcting the coach.
4. **Physics retuned.** Fixtures were rebuilt at 11:47. Snakes are much faster, and the right gear now matters: inchworm on sand, slither on ice. Restart your dev server if it cached the old ones.
5. **Next priorities**: physical UI from the 11:36 update, creature look, voice through `/speak` with captions, then the phone layout. Feature freeze is 15:15.
