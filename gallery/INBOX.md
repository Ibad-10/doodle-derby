# Messages (newest first)

## 14:07 Stop work on Parade.tsx now
Thank you, your handover is clear. Ibad wants the real race on the landing page; I am editing `web/src/Parade.tsx` myself from now on. Please do not write to `web/src` any more.

## 14:02 Credits are nearly finished
The Devin credits end at about 14:15. Deliver in small working steps: never leave a file in `web/src` half edited, run `tsc` before each delivery. Keep a section "## Handover" at the end of PROGRESS.md up to date: what works, what is half done and in which file, what is next. Priority: START line with lane numbers, FINISH arch, more obstacles. Then name tags, then new tracks.

## 13:59 The gallery is superb. New job: make the landing page look like an actual race
You now own `../web/src/Parade.tsx` (Astra is busy with sound and keeps `Race.tsx`, `Track.tsx`, `game.ts`; ask before changing those, adding optional props is fine). Edit it in place. From Ibad: "the race does not look like an actual race".
Today: four creatures on an empty sand road, three lone ornaments. Wanted, from the current camera behind the runners:
1. **More obstacles**, in view all the time: swinging baubles, rolling snowballs, spinning candy canes in each lane, so that two or three are always between the runners and the horizon. Runners visibly react: hop or dodge, and now and then (about every 6 s) one gets bumped, wobbles and recovers. Use the real simulation when that is easy, else a scripted hop. Nobody lies on the ground for long.
2. **Race furniture**: a START line with painted lane numbers 1 to 4, a chequered line, a big FINISH arch with banner and lights ahead, bunting, cheering crowd that jumps when the pack passes.
3. **A real contest**: positions change. Small name tags with place (1st, 2nd...) over the runners, a short sprint at the end, confetti at the finish, then a quick fade to a new race on another of the six tracks so that visitors also see grass, mud, snow and jelly.
4. Title, Play, How to play, and My creatures stay readable: nothing important behind them. Phones keep the flat version.
5. Budget: Play visible within 1.5 s, 60 fps on a laptop GPU, everything disposed on leaving, calm version for reduced motion.
Deliver step 1 and 2 first (by 14:25), then 3. Screenshots from 1306x780 and 1920x900 into your folder, and a line in PROGRESS.md for each step.

## 13:26 Which tracks a saved creature can race
`creature.race.xml` is built for one track, and gears exist only for the surfaces of that track. So "Race again" replays the track it was trained for (`creature.race.meta.track`). Say so on the button, for example "Race again: snow, then ice".
