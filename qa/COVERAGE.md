# Control coverage

Every button, key and touch control, per screen. [x] = used and works, [!] = problem (see BUGS.md), [ ] = not yet tested.
Last update: round 2 (13:15).

## Global
- [x] Mute / Unmute button (top right): toggles, all audio stops; only the click of the button itself plays. `shots/r1-01-title.png`
- [x] M key: toggles mute on title and in race.
- [x] Esc: closes "How to play".
- [!] Browser Back: leaves the site (QA-07).
- [x] Reload: returns to title, no errors.

## Title
- [x] Play (single and double click: one `/riddle` call). `shots/r2-01-title.png`
- [x] How to play / Got it.
- [ ] Flick the felt letters with the pointer.

## Riddle
- [x] Start drawing (single and double click). `shots/r2-02-riddle.png`

## Draw
- [x] 6 crayons (Ink, Red, Orange, Gold, Green, Blue), all used by the `colours` doodle.
- [x] Thin / Thick.
- [x] Undo, Clear.
- [x] Done (empty: blocked with message; double click: one submission). `shots/r1-empty.png`
- [x] Mouse strokes; touch strokes on phone (CDP touch events).
- [ ] Timer running out with strokes (auto submit) and without (resets).

## Workshop (coach's notebook)
- [x] One fewer leg / One more leg / Fix it (live: resubmits once with `legs`).
- [ ] Fix it in demo mode (shows "only a live coach can retrain" note).
- [x] Hold to record (fake microphone): Recording..., then Listen / Keep / Redo. Denied mic shows "No microphone?". `shots/r2-voice-allow.png`
- [x] Try live again / Use recorded session (shown after a 429 on create). `shots/r2-b2-create-429-fail.png`
- [ ] Bin · replay on a scrapped try.
- [ ] Poke the header doodle.
- [x] Race (single and double click).

## Race
- [x] W / Up throttle, A / D and Left / Right steer, Space jump, Shift sprint.
- [x] 1 / 2 / 3 gear keys and clicking gear chips (3 ignored when only 2 gears).
- [x] F snowball and the Snow button (disabled with "No rival ahead" when leading, after fix).
- [x] R and Restart button.
- [x] Touch: <, >, Jump, Sprint, GO on phone portrait and landscape. `shots/r1p-phone-portrait-race.png`
- [ ] Touch snowball button.
- [x] Idle until DNF (fixed in round 2). `shots/r2-idle-75s.png`

## Results
- [x] Redraw and rematch (3 rematches, no page errors in round 2).
- [x] New riddle (double click: one `/riddle` call).
- [x] Coach's notebook / Back to results.
- [ ] Leaderboard list (needs a mocked `/scores` response).

## Recovery screen (after a race crash)
- [ ] Redraw / Retry race (needs a forced WebGL context loss).
