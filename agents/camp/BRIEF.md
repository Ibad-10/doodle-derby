# Brief: the training camp for every animal
Write only: `web/src/camp/**`, `web/src/Workshop.tsx`, `web/camp.html`, `tests/camp.mjs`, `agents/camp/PROGRESS.md`. The approved prototype is `lab/training/` (read its README, SUMMARY and code); the owner likes it. Turn it into the real waiting screen, replacing the coach's notebook of jobs and numbers.

- **It must be the player's own animal**, whatever they drew: 0, 1, 2, 3, 4, 6 or 8 legs, any size. The prototype only fits one four-legged lizard. Use the game's own pieces: the puffed-up drawing first (`doodle-skin.js`), then the clay model the moment it arrives (`clay-skin.js`, `/skins/{id}.glb`), with a small "turned to clay" moment. Look in `Toy.tsx` and `Workshop.tsx` for how they are attached to a skeleton.
- Real falls and real good runs from this animal's own training events (`frames` and `flop`). Until the first arrives, the drawing wakes up on the belt. Never show another animal's fall as theirs.
- No "Train again" button, no job list, no numbers, no server words. One Cheer button. It walks to the start line when the race is ready, and never holds the race back.
- As a room background it leaves space for the guessing game, with a `compact` mode.
- The setting follows the course: desert or snow, not always Christmas.
- Keep Workshop's existing job: starting training, polling, errors, limits, choosing the team. If training fails, say so kindly and offer to race a ready-made animal.
- Keep the coach's log available for the "My creatures" notebook if it is used there.

**Done when:** `tests/camp.mjs` covers short and long waits and failures; the camp has been looked at in screenshots with bodies of 0, 2, 4 and 8 legs at 390 x 844 and 1280 x 720; `npx tsc --noEmit` passes; the solo game still runs from drawing to race on recorded data.
