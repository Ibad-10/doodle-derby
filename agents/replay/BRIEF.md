# Brief: the photo finish
Read `agents/RULES.md`, `agents/race2/PROGRESS.md`, then `web/src/Race.tsx` and `web/src/course/heat.ts`.

Write only: `web/src/course/finish.ts` (new), `web/src/Race.tsx`, `web/src/physical.css`, `web/src/course/Runner.tsx` (only if needed), `tests/finish.mjs` (new), `agents/replay/**`.

When a race ends, show the last 3 seconds again in slow motion from the side of the finish line, then freeze as the player's animal crosses, with a white flash, a camera frame and the place. Then the results come as now.
1. Record poses in a ring buffer during the race: no new objects for each frame, at most 1 MB, nothing recorded that is not needed. Replay by showing the poses, not by running the physics again.
2. At most 5 seconds. One tap or any key skips it. Not shown when the player did not finish. With reduced motion, show only the still photo for 1.5 seconds.
3. With friends (`room` prop), it only fills the wait between the player's own finish and the end of the race, never delays the room's results, and stops at once when the podium comes. The player's animal must keep reporting its position as now. If that cannot be done safely, leave it out in rooms and say so.
4. Sound: slow the crowd or play one existing sound. Respect the shared mute.

**Done when:** `tests/finish.mjs` covers the buffer (wrap-around, short race, five racers, one that never finishes) and a browser test plays it at 390 x 844 and 1280 x 720, skips it and lets it run out; `tests/heat.mjs`, `tests/roomrace.mjs --rounds=1` and `npx tsc --noEmit` pass; pictures are in `agents/replay/shots/`; PROGRESS.md says what is weak.
