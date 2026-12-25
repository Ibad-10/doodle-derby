# Lands: Hippo Hollow and Jam Jamboree

Garden races in the jungle. Party races in candy land. Any jelly wins; otherwise
grass needs more than half the distance. Ties keep the old cold-versus-warm rule.
Both worlds have ten clues, a hand-built course and seeded races. Try
`race.html?course=jungle` or `race.html?course=candy&seed=42`.

The jungle has grass and mud, a river, palms, flowers, temple stones and fireflies.
Coconuts, snapping plants, vines, a yawning hippo and flower jets use the existing
boulder, pot, log, beetle and geyser movements. Candy has jelly and brown sugar
(sand physics), biscuit hills, lollipops, icing and a finish cake. Cupcakes,
chocolate fountains, gumballs, jam pails and twisted sweets use the same race
parts as pots, geysers, boulders, buckets and logs. No changes to physics.

The round passes its world to the camp, party backdrop, race, podium and share
picture. The paper scenes share one canvas painter. The podium uses the race scene.
The new clay kits, ground paint and paper art are original. No new packages or
third-party assets. Shared models and existing credits are in `CREDITS.md`.

## Race camera and downloads

Eight frames per sheet, with five tour animals. The table gives the highest
triangle and draw counts across the three sizes, not necessarily in one frame.
High and low quality were sampled every metre through 5 m past the finish on the
fixed route and seeds 1, 42 and 2026 for each new world. Old worlds: fixed, high.

| World | High triangles / draws | Low triangles / draws | 390 x 844 | 844 x 390 | 1280 x 720 |
| --- | ---: | ---: | --- | --- | --- |
| Jungle | 36,462 / 41 | 18,838 / 29 | [Portrait](shots/toys-lands-jungle-390.jpg) | [Landscape](shots/toys-lands-jungle-844.jpg) | [Desktop](shots/toys-lands-jungle-1280.jpg) |
| Candy | 40,738 / 47 | 17,962 / 30 | [Portrait](shots/toys-lands-candy-390.jpg) | [Landscape](shots/toys-lands-candy-844.jpg) | [Desktop](shots/toys-lands-candy-1280.jpg) |
| Desert | 38,684 / 41 | - | [Portrait](shots/toys-lands-desert-390.jpg) | [Landscape](shots/toys-lands-desert-844.jpg) | [Desktop](shots/toys-lands-desert-1280.jpg) |
| Mountain | 38,290 / 41 | - | [Portrait](shots/toys-lands-mountain-390.jpg) | [Landscape](shots/toys-lands-mountain-844.jpg) | [Desktop](shots/toys-lands-mountain-1280.jpg) |

The two new kits load separately. Neither needs ground images or `verge.glb`.
The browser checked for early requests while moving from jungle to candy.
Numbers below count uncompressed built scene code and the shared 518,744-byte
`course.glb`, then add the 118,108-byte tour animals. They exclude the app,
Three, React, physics and individual player skins. These are file sizes, not
network timings. The old ground downloads are 337,734 bytes of desert maps or
189,166 bytes of mountain maps plus 186,884 bytes of shared verge models.

```text
Scene: 159895 built, 48464 gzip
jungle: 5616 lazy bytes; 672963 with scene and course; 791071 including tour bodies
candy: 5676 lazy bytes; 673023 with scene and course; 791131 including tour bodies
```

## Checks

Node 24.19.0. All commands below exited 0. From the repository root:

```text
node tests/mixrace.mjs jungle 0 20
jungle 0 + 20 : 160 races 0 bad; fastest 30 middle 37 slowest 65 s
node tests/mixrace.mjs candy 0 20
candy 0 + 20 : 160 races 0 bad; fastest 26 middle 36 slowest 64 s
```

Four animals, seeds 0 through 19, both blind and careful driving. No four-second
stall, departure from the road or unfinished run.

```text
node tests/heat.mjs
ok desert 60 a second: 38.6 s, place 2
ok desert 8 a second: 38.6 s, place 2
ok mountain 60 a second: 35.9 s, place 3
ok the same seed gives the same race
ok alone, and out of time
ok throws
ok old animals
ok courses
ok far racers 34 48 34 50 33 s in 5859 ms | 33 51 34 50 33 s in 4157 ms | 28 51 41 50 35 s in 2551 ms
ok quality
```

The heat lines omit the event-count objects. In `rooms/`: `npm run test:rules`
reported `tests 53`, `pass 53`, `fail 0`, including the cast, riddle and course check.

In `web/`:

```text
node --test --test-concurrency=1 tools/worlds*.test.mjs
tests 18
pass 18
fail 0
skipped 0

npx tsc --noEmit
```

TypeScript printed nothing. The worlds suite checked 300 distinct seeds per new
world plus fixed courses, 40 seeds per world for road clearance, and 12 seconds of
moving parts on 20 seeds per world. It caught a long chocolate drip and a short
log tip on a bend. Both now fit without changing the collision shapes.

Browser commands from `web/` in Git Bash:

```sh
PLAYWRIGHT_BROWSERS_PATH="$(cygpath -w "$HOME/AppData/Local/ms-playwright")" node tools/worlds-toys.mjs lands
PLAYWRIGHT_BROWSERS_PATH="$(cygpath -w "$HOME/AppData/Local/ms-playwright")" node tools/worlds-screens.mjs
```

The first produced the sheets and counts above. Candy initially reached 45,826
triangles. The renderer now skips distant stands, the buried half of the icing
and the back of distant lollipop spirals. The second ran with reduced motion,
checked four different skies and captured the share PNG in memory without sending it:

```text
jungle: camp, party, podium, 1200x675 share OK
candy: camp, party, podium, 1200x675 share OK
desert: camp, party, podium, 1200x675 share OK
mountain: camp, party, podium, 1200x675 share OK
```

## Weak spots

- Chromium at phone sizes is not a phone. The counts do not establish 60 fps in a live room. No physical-device, live multiplayer or native share-sheet test.
- Portrait crops the outside lanes. The hippo's two opening jaw halves can look like wings at a distance. Tall props and the top of the cake can leave the frame close up.
- The budget sweep samples selected seeds, not all 600 layouts. If a kit fails to load, the old primitive obstacle fallback has the right collisions but not the new costumes.
- The screen check uses scripted party and results previews. It does not cover the full offline drawing-to-race flow. Chromium still warns that `THREE.Clock` is deprecated.

## Needs from others

- The tour owner should pass the selected world to `mix` in `web/src/worlds.tsx`. Its New course button still converts non-mountain selections to desert. The game and `race.html` use the correct seed and world.
- The stage preview selector and title replay files only list desert and mountain. Use `stage.html?scene=results&world=candy&clean` or `world=jungle` to view the new podium backgrounds. The title needs new recorded reels before it can play those races.
- `Results.tsx` and the scripted `party/Finish.tsx` still pass two-world fallbacks. The current `CourseWorld` provider supplies the actual world to `Podium`. Their owners can use the shared world directly when merging. The feature owner can mark S6 in `docs/FEATURES.md`.
