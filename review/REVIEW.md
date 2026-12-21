# Code review: Doodle Derby

Scope: `server/`, `web/src/`, `tests/`, `PLAN.md`. Every finding below was traced through the current code. Where a script was run, it is in this folder and can be re-run (`node <file>` from `review/`).

## Top five

1. **CR-01 (critical)**: anyone can use up the whole day's training allowance in seconds. There is no per-visitor limit, so after that every judge gets the recorded camel instead of their own drawing.
2. **CR-02 (major)**: the race does not play a trained gait the way it was trained. Hop gaits on sand lose about 27% of their distance and the camel falls over at full throttle. The physics engine matches exactly; the throttle code in `sim.js` causes it.
3. **CR-03 (major)**: `/speak` reads out any text a caller sends, in the game's voice, on the project's ElevenLabs bill.
4. **CR-04 (major)**: the browser gives up after 90 s, but the server can legitimately take about 125 s. A slow model call ends with the player racing the recorded camel, and their real creature is thrown away.
5. **CR-05 (major)**: a race only ends when the player crosses the line. A weak gait gives a race that lasts minutes or never ends, and there is no "give up" exit.

---

## Status, 21 December 2026

Each finding was checked again against the code.

- **Fixed before, confirmed:** CR-01, CR-02, CR-04, CR-05, CR-08, CR-09, CR-10.
- **CR-03, fixed now:** `/speak` refuses (403) any line that the game or the coach did not write for that creature.
- **CR-06, finished now:** jobs are also cancelled when the coach crashes, not only when time runs out.
- **CR-07, reduced further:** a score needs a race started through `POST /races`, cannot be longer than the time since that start, and each race counts once. Not full proof: the race runs in the browser, so a cheat who waits can still claim a time above the floor. Proof would need the server to replay the race.
- **CR-11, fixed now:** it was still present, and missing from issue #1.

Tests: `tests/test_api.py` and `tests/test_server.py`.

## Findings

### CR-01: one script can spend the daily budget and lock everyone out
- **Severity:** critical
- **Where:** `server/app.py:43`, `server/app.py:111-117`, `server/app.py:132-147`
- **What goes wrong:** the only limit on `POST /creatures` is one global counter for the day (250). Each call starts `coach_run`, and that launches up to 14 `gait_try` jobs (8 + 6) at 4 CPUs and up to 90 s each, plus one vision call and up to two planner calls to Mistral. A loop of 250 POSTs with any non-blank PNG uses the whole day's allowance in under a minute. That is roughly 14 × 4 × 90 s × 250 ≈ 350 core-hours of compute in the worst case. From then on every real player gets 429 "The workshop is full for today", the client's catch block switches them to the recorded camel (`web/src/Workshop.tsx:95-102`), and judges never see their own drawing train. The counter is also read and then written separately (`store.get` then `store[k] = n + 1`), and with `@modal.concurrent(max_inputs=60)` on 3 containers, a burst of parallel requests can all read the same `n`. The cap can then be passed by a large factor. The code's own comment says so (`app.py:112`).
- **How checked:** read the request path from `create()` to `coach_run` to `coach.run`, and counted `MAX_PER_ROUND, ROUNDS = 8, 2` and the round-2 limit of 6 (`coach.py:13`, `coach.py:118`). Nothing in `app.py` reads the caller's IP or any per-client key.
- **Smallest fix:** add a per-client limit before `spend()`. For example, key on `request.client.host` (or the first `X-Forwarded-For` hop) with a small hourly cap (such as 6 creatures per hour) in the same Dict. Increment with a single atomic step, or accept the race only for the per-IP key and keep the global cap well below the real budget. Also set the Modal workspace budget (PLAN.md "Cost rules").

### CR-02: the race plays gaits back differently from training
- **Severity:** major
- **Where:** `web/src/sim.js:80` (frequency scaled by throttle), `web/src/sim.js:68` (throttle starts at 0), `web/src/sim.js:2` (comment claiming exact playback)
- **What goes wrong:** training (`server/sim.py:250-255`) runs every gait at its full frequency from t = 0 and ramps only the amplitude over 0.4 s. The race starts with throttle 0, ramps it up, and multiplies the *frequency* by `0.5 + 0.5 * throttle`. That shifts the step timing during the first strides. Fast hop gaits never recover from the bad start, and every `standUp()` sets throttle back to 0 (`sim.js:231`), so the same thing happens after each fall.

  | gait (4 s, throttle 1) | training | race `Racer.step` | race with training's control law |
  |---|---|---|---|
  | camel sand hop | 10.81 m | 7.86 m, 1 fall | 10.81 m |
  | penguin sand hop | 11.00 m | 7.94 m | 11.00 m |
  | camel ice hop | 3.98 m | 4.67 m | 3.98 m |
  | spider sand trot | 6.50 m | 6.31 m | 6.50 m |

  The last column matches to the centimetre, so MuJoCo, the XML and `assist()` agree. Only the throttle logic differs. Taking out the frequency scaling on its own brings camel sand hop back to 11.02 m. The coach shows the player "10.81 m" for that gear; in the race it is about 27% slower and falls. The CPU rivals drive at throttle 0.85–0.99 (`sim.js:198`), so they run every gait at 93–99% of its trained frequency for the whole race, not just at the start.
- **How checked:** `node parity_probe.mjs` and `node parity_ablate.mjs` (this folder). They use the creatures in `tests/parity.json`. `tests/parity.mjs` passes only because it accepts anything above 60% of the trained distance.
- **Smallest fix:** in `sim.js`, advance `this.phase` at the gait's own frequency (drop `(0.5 + 0.5 * this.throttle)` and keep the sprint factor), so throttle scales only amplitude. Then tighten `tests/parity.mjs` to within 5% of the trained distance.

### CR-03: `/speak` is an open text-to-speech proxy
- **Severity:** major
- **Where:** `server/app.py:233-250`
- **What goes wrong:** `POST /speak {"text": "..."}` sends any text up to 200 characters to ElevenLabs and returns the MP3. Anyone can make the game's voice say anything they like, and each new sentence costs a credit. 800 different sentences use up the day's voice budget, so the race commentary and roasts go silent for real players.
- **How checked:** read `speak()`. The only checks are the length limit (`coach.line`) and the global daily counter. The browser only ever sends fixed race lines (`web/src/game.ts:130-195`) and model roasts (`web/src/Workshop.tsx:52`).
- **Smallest fix:** accept a key instead of free text. Use `{"id": cid, "line": "hit", "n": 3}` for the fixed lines (the server fills in the creature's name from the stored creature if commentary should name it), and `{"id": cid, "kind": "roast"}` that looks up a roast the server already stored. Then only server-written text is ever voiced. Add the same per-IP limit as CR-01.

### CR-04: the browser abandons slow but successful training runs
- **Severity:** major
- **Where:** `web/src/Workshop.tsx:68` (90 s), `server/coach.py:178,196` (75 s budget), `server/coach.py:19` (25 s per model call), `server/app.py:51` (150 s function timeout)
- **What goes wrong:** the server's time budget covers only `coach.run`. Before that, `read_doodle` can take up to 25 s. Inside the run, the round-2 planner call can start at second 74 and take another 25 s. A valid run can therefore finish about 100–125 s after the POST. The browser stops polling after 90 s, leaves the loop without an error, and falls through to "Coach offline. Switching to the recorded workshop." The player then races the recorded camel. Their own creature, already paid for, is still saved on the server, but nothing ever fetches it.
- **How checked:** traced `create()` → `coach_run` (doodle read, then `coach.run`) and the client loop. The client treats both "time ran out" and "the server failed" as offline.
- **Smallest fix:** give the client a limit above the server's worst case (for example 150 s, matching `coach_run`'s timeout), or pass `t0` from `coach_run` into `coach.run` so the 75 s budget covers the doodle read too. Also skip the round-2 planner when less than 30 s of budget is left.

### CR-05: no way to finish a race the creature cannot complete
- **Severity:** major (same issue as QA-01 in the QA log, confirmed independently here)
- **Where:** `web/src/Race.tsx:37`, `web/src/Race.tsx:96-99`
- **What goes wrong:** the race result only exists once `player.finishedAt` is set. There is no time limit, no "did not finish" result and no exit to results. The only buttons are Restart and the browser's Back button. The coach always hands over the best gear it found, however weak (`coach.py:168-175` takes the maximum even if every try fell or went backwards). A camel with a weak gait takes 150 s to cover the 26 m lake track. With no forward gait it is still at 15 m after 5 minutes. A judge with a bad drawing is stuck.
- **How checked:** `node stuck_probe.mjs`: the lake camel with amplitudes scaled by 0.15 finishes in 150 s; scaled by 0 it does not finish in 300 s.
- **Smallest fix:** in `setup().step`, end the race when the last rival has finished and 20 s have passed, or at 90 s. Report the player as 4th, with `time` set to the clock and a `dnf` flag that `Results` can show.

### CR-06: dropped training jobs keep running and billing
- **Severity:** minor
- **Where:** `server/coach.py:212-214`, `server/app.py:62-71`
- **What goes wrong:** when the 75 s budget runs out, the coach logs "Dropped N unfinished tries" and moves on. The spawned `gait_try` calls are never cancelled, so each keeps up to 4 CPUs busy until it finishes or hits its 90 s timeout. The same happens when `coach_run` fails with jobs in flight. The player's "Fix it" (leg count) and "Try live again" buttons start a new `coach_run`, while the old run, and all of its jobs, keep running in the background.
- **How checked:** read `Job` and `run()`; nothing calls `FunctionCall.cancel()`.
- **Smallest fix:** add `def cancel(self): self.call.cancel()` to `Job` and call it on every item still in `live` before the "Out of time" message, and in `coach_run`'s `except` block.

### CR-07: the leaderboard takes any claimed time and publishes raw drawings
- **Severity:** minor today (no client calls it yet), major once the results screen shows the board, which is planned
- **Where:** `server/app.py:212-231`, `server/coach.py:240-254`
- **What goes wrong:** `POST /scores {id, time}` accepts any time above `track length / 5` seconds, which is 5.2 s on the lake. Nothing ties the time to a race that happened, and the same id can post again. `GET /leaderboard` returns each row's full `doodle` PNG to anyone. A stranger can make one creature from a rude drawing, post 5.3 s and sit at rank 1 with that drawing shown to every player and judge. The nickname is server-chosen, but the drawing is not moderated. Also, `/sound`, `/sound/{name}`, `/leaderboard` and `/scores` are not called by any file in `web/src` yet. Each is attack surface (the `/sound` routes spend ElevenLabs credit) until the UI uses it.
- **How checked:** read `score()` and `add_score()`; searched the repository for callers of the four routes (none, apart from a unit test of `add_score`).
- **Smallest fix:** set a realistic floor from the creature's own gears, for example `sum(len / (gear distance / 4 s) for each surface) * 0.8`. Return the board without the `doodle` field, or only after the drawing has been through the existing vision call with a "safe to show" yes/no. Keep the routes undeployed until the UI uses them.

### CR-08: the debrief model is told gear numbers, not gear names
- **Severity:** minor
- **Where:** `web/src/Race.tsx:71`, `web/src/game.ts:22`, `server/app.py:170`
- **What goes wrong:** splits are sent as `{"world": "ice", "gear": 0}`. The server turns that into `"gear": "0"` and passes it to the coach. The coach is told the gear list, but not that gear numbers count from 0, so "why you lost" reasons about the wrong gear on a surface can be wrong.
- **How checked:** followed `splits.push({ world, gear: r.gear, ... })` through `Results.tsx:65` to `clean` in `debrief()`.
- **Smallest fix:** send `gear: player.gears[r.gear].label + ' (' + player.gears[r.gear].world + ')'` from the browser, or map the index to the label on the server.

### CR-09: duplicate type declarations in `sim.d.ts`
- **Severity:** minor (needless complexity)
- **Where:** `web/src/sim.d.ts:3-18`, and the second set of `obstacles`, `threat`, `push`, `autopilot` and `ghost` declarations further down the file
- **What goes wrong:** `Obstacle` is declared twice with different fields, and four methods are declared twice with different signatures. `tsc --noEmit` passes today, but it is unclear which shape is meant.
- **How checked:** read the file; ran `npx tsc --noEmit` in `web/` (exit 0).
- **Smallest fix:** keep one `Obstacle` type (the one without `position`/`quaternion`, since `obstacles()` adds those) and one declaration of each method.

### CR-10: a failed debrief marks a live session as "Demo data"
- **Severity:** minor
- **Where:** `web/src/Results.tsx:57-68`, `web/src/main.tsx:52-56`, `web/src/main.tsx:147`
- **What goes wrong:** if `/debrief` fails for any reason (429 after 400 debriefs in a day, a 503 from Mistral, the 30 s timeout), `fallback()` calls `demo()`. That sets the "Demo data" badge on a session where the drawing, training and race were all live. A judge sees "Demo data" on the results of a real run.
- **How checked:** followed `request(...).then(set, fallback)` to `demo={() => fallback(true)}` in `main.tsx`, which drives the `{demo && <div className="demo">}` badge.
- **Smallest fix:** in `Results`, show the local review without calling `demo()`. Keep `demo()` for the case where `book.demo` is already true.

### CR-11: the "every surface gets a try" rule drops a surface on three-surface tracks
- **Severity:** minor
- **Where:** `server/coach.py:142-144`
- **What goes wrong:** when the model's first round leaves out surfaces, the loop runs `tries = tries[:n - 1] + [one try]` once per missing surface. With two missing surfaces, the second pass cuts off the try the first pass added. On the ridge track (snow, sand, ice), a reply that puts all 8 tries on snow ends up with 7 snow tries and 1 ice try, and nothing on sand. Round 2 only refines surfaces that have results, so the player can finish training with no sand gear, and the race's "wrong gear" prompt then nags on sand with no right gear to pick.
- **How checked:** `../.venv/Scripts/python missing_world_probe.py` (canned model reply, no network). Output: `surfaces with no try: ['sand']`.
- **Smallest fix:** `tries = tries[:n - len(missing)] + [{"world": w, "recipe": clean_recipe({"style": ok[0]}, plan), "refine": None} for w in missing]` in place of the loop.

---

## Observations (not bugs, but measured)

- Holding Space (a jump every 1.1 s) makes hop gaits much faster than running in the right gear. The lake camel goes from 17.2 s to 11.9 s and the lake penguin from 26.7 s to 17.4 s. For trot, inchworm and slither creatures it is 2 to 3 times slower. A player who finds this wins with a camel or penguin whatever gear they pick. (`node jump_probe.mjs`)

## Checked and found sound

- Python (`mujoco==4.1.0`) and the browser (`@mujoco/mujoco` 4.1.0) produce identical trajectories for the same control signal (see CR-02, last column).
- `assist()` in `sim.js` matches `Sim.assist()` term by term: balance, yaw, drag lookup by segment, and belly scales over creature bodies only.
- Race obstacles are mocap bodies placed after the creature, so body indices, `body_subtreemass[1]` and qpos length match the training model.
- The drawing upload is validated as a PNG under 2048 px, flattened and re-encoded before it reaches the model (`coach.read_png`). Model output is clamped field by field (`clean_plan`, `clean_recipe`) and rendered as React text, never as HTML.
- No API key, `Bearer` header or `xi-api-key` value appears in `web/src` or `web/dist`. The deploy reads only the three named keys from `.env`.
