# Brief: make the race great (design and research, no game code)
Read ../RULES.md, then `web/src/Track.tsx`, `Snowplay.tsx`, `Race.tsx`, `sim.js`, `server/sim.py` and `docs/images/race.jpg`.

The owner says the current race is really bad: short, straight, same three obstacles. They want something closer to Fall Guys: real deserts, real snow, turns, hills, jumps, obstacles that are fun to hit and fun to dodge, and maybe a different camera. First person was also mentioned. Challenge these ideas honestly.

Facts: 5 racers, one lane each today, each animal in its own physics world, so animals never touch each other. A separate test is measuring what slopes, bends and jumps the animals can handle, so give each idea a version for "can climb and turn" and a version for "cannot".

Deliver in this folder:
1. `RESEARCH.md`: what makes Fall Guys, Mario Kart, Human Fall Flat, Gang Beasts and similar courses fun, with sources. Open-source browser racing or obstacle-course projects whose code or track method we could reuse: link, licence, what exactly to take, last activity. Open the repository pages; do not list from memory.
2. `DESIGN.md`: two complete courses, desert and snow mountain, each 45 to 60 seconds long. Metre-by-metre section list, a top-down map, a side profile, every obstacle with shape, size, movement, how the player reads it in advance, how they beat it, and what happens on a hit. At least 8 distinct obstacles per world, ranked. No ordinary spheres or sticks. Include one signature moment per course that people would clip and share, one risky shortcut, and a finish worth watching.
3. Camera comparison: chase, high Fall Guys style, first person, side-on. Say which you pick for phones and why, with exact distance, height, field of view, and behaviour on bends and falls.
4. `ASSETS.csv` and a short note: free models, ground surfaces and skies for both worlds. Run find_free.py, and check each page. name, maker, licence, link, triangles, use. Prefer sets that look like one world and suit clay animals.
5. `concept-desert.png` and `concept-snow.png`: render simple three.js blockouts of the best stretch of each course from the camera you chose at 390x844 and 1280x720, so the owner can see the idea. Look at your pictures closely and do up to two improvement rounds.

Finish with `SUMMARY.md` under 300 words: your picks, the riskiest assumption, what you would cut last.
