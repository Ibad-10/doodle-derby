# Progress
- 13:20 Read the brief, PLAN, web brief, game.ts, Sculpture.ts, Toy.tsx, Track.tsx, main.tsx, Workshop.tsx, Results.tsx and the fixtures.
- 13:24 `gallery-store.ts`: IndexedDB `doodle-derby-gallery`, whole creature JSON + GLB + results + one baked still, newest 24, every call resolves quietly when storage is blocked or full. Writes are serialised; a GLB that arrives before its save is held and attached on save. Demo creatures that share an id but have a different drawing get their own slot.
- 13:26 `Gallery.tsx` + `gallery.css`: wooden cabinet, Christmas lights, shelf planks, one card per creature (drawing beside the model on a turntable, name, coach's guess, roast, best time per track), large view with drag/arrow-key spin, gears with distances, Race again, Save picture, Delete (asks once), guests from `rivals-lake.json` when empty, Escape closes the large view and then the gallery.
- 13:27 One WebGL context for the whole gallery (`Studio`): it renders the live turntable and bakes every still into a render target; stills are made once and kept in IndexedDB (guests: in memory).
- 13:28 Demo page: `index.html` + `demo.ts` + `vite.config.mjs` here (`cd ../web && npx vite --config ../gallery/vite.config.mjs`, port 5199; `?empty` shows guests). `shot.mjs` takes one GPU screenshot and closes the browser.
- 13:29 Fixed skinned clay lying on its back: the clay skin's bones are world-space, so the gallery now refreshes the pose after every move. All four fixture sculptures stand on the turntable.
- 13:31 INBOX 13:26: the button reads "Race again: sand, then ice" from `creature.race.meta.track`. `npx tsc --noEmit` shows no errors in the gallery files (4 existing errors are in Workshop.tsx, not mine).
- 13:32 First version delivered. Lines for the game agent are below.

## Plug-in lines for the game agent

### `main.tsx`
```tsx
// 1. imports: add `fixtures` and `type Creature` to the existing './game' import
import { api, title, request, sound, mute, effect, soundtrack, fixtures, type Course, type Finish, type Creature } from './game'
const Gallery = lazy(async () => ({ default: (await import('./Gallery')).Gallery }))

// 2. state, inside App()
const [shelf, openShelf] = useState(false)

// 3. inside App(), next to play(): rebuild a book from a stored creature, no new training
async function raceAgain(c: Creature) {
  const all = await routes
  const where = all.find((r) => JSON.stringify(r.track) === JSON.stringify(c.race.meta.track)) ?? all[0]
  const [, ...rivals] = await fixtures(where.id)
  setCourse(where)
  setArt({ doodle: c.doodle, colors: c.colors })
  setBook({
    events: [],
    team: [c, ...rivals.map((r) => ({ ...r, skin_url: r.skin_url ?? `/fixtures/skins/${r.name.toLowerCase()}.glb` }))],
    id: c.id,
    demo: !api,
  })
  preloadTrack()
  show('race')
}

// 4. on the title, inside <div className="intro"> after the "How to play" button
<button className="help" onClick={() => openShelf(true)}>My creatures</button>

// 5. on <Results ...> add
gallery={() => openShelf(true)}

// 6. last child of the <div className={'stage page-' + page}>
{shelf && (
  <Recovery fallback={null}>
    <Suspense fallback={null}>
      <Gallery
        close={() => openShelf(false)}
        draw={() => { openShelf(false); void play() }}
        raceAgain={(c) => { openShelf(false); void raceAgain(c) }}
      />
    </Suspense>
  </Recovery>
)}
```

### `Workshop.tsx`
```tsx
// 1. import
import { saveCreature, addGlb } from './gallery-store'

// 2. inside Workshop(), right after the existing `pollClay` effect: save once training is done, then keep the clay GLB
useEffect(() => {
  const me = book.team[0]
  if (book.team.length < 4 || !me) return
  void saveCreature(me, {
    riddle: course.id,
    guesses: book.events.find((e) => e.type === 'guess')?.data?.guesses,
    roast: book.events.find((e) => e.type === 'roast')?.text,
  })
  return pollClay(me, (bytes) => void addGlb(me.id, new Blob([bytes], { type: 'model/gltf-binary' })))
}, [book.team, course.id])
```

### `Results.tsx`
```tsx
// 1. import
import { addResult } from './gallery-store'

// 2. props: add `gallery?: () => void` to the destructured props and to their type

// 3. inside Results(), beside the other effects
useEffect(() => {
  if (!f.dnf) void addResult(book.team[0].id, { track: riddleId, time: f.time, place: f.place })
}, [book, f, riddleId])

// 4. in the <footer>, after "Coach's notebook"
{gallery && <button onClick={gallery}>My creatures</button>}
```

Notes: `draw` is an optional third prop (the "Draw your first" button falls back to `close`). Race again replays the track the creature was trained for. If the server has forgotten a creature's clay, the race itself shows the toy (Sculpture.ts only loads `skin_url`); the gallery always shows the stored clay.

gallery delivered (first version; polishing continues)
- 13:35 The game agent has already plugged it in (main.tsx, Workshop.tsx, Results.tsx); checked their lines against the store API. Added `racing(item)`: "Race again" now points the next `addResult` at the exact shelf slot, even after a reload. Full `npx tsc --noEmit` in ../web passes.
- 13:36 `flow.mjs` (one GPU browser, 960x540), all pass: keyboard Tab/Enter opens a card, one canvas only, drag + arrow spin, Save picture downloads a 1200x675 PNG (drawing + clay + title), Delete asks once and removes, Escape closes the view then the gallery, focus returns, canvas released, blocked IndexedDB shows guests with no errors.
- 13:42 Look: bulbs now hang from a sagging wire between brass nails, cotton-wool snow along every plank, holly on the large view, faint paper grain. The large view fits 1280x720 without scrolling; at 960x540 and 844x390 it switches to drawing+clay on the left, facts on the right; narrow turntables widen the lens so the whole stage stays in frame. Cards show the two fastest tracks on one line.
- 13:43 The one live turntable now also follows the pointer or keyboard focus across the shelf (260 ms pause), lined up with the still so it starts turning in place; a view can only take down itself (token), so the card and the large view never fight. `flow.mjs`: 18/18 pass, including "hover = exactly one canvas" and "leave = zero canvases". tsc passes.
- 13:47 Save picture now carries holly in two corners and "Coach guessed: ..." under the title. Guests greet with a short line instead of an empty roast, and their large view offers "Draw a rival" (Save picture stays; no Race again or Delete for guests). Reduced motion checked: no card drop, no twinkle, no auto-spin, drag still works.
- 13:48 End to end in the real game on fixtures (`vite.game.mjs`, port 5198, no env files so no API): title "My creatures" opens the shelf, the card reads "Race again: snow, sand, then ice", and the button closes the gallery and starts the race with the stored creature. `store-check.mjs`: newest 24 kept, an early GLB waits for its save, same id + new drawing gets its own slot and its result.
- 13:50 Review fix: card times are spans with list roles (a button may only hold phrasing content). Re-ran flow.mjs 18/18 and the 390x844 / 844x390 shelves. tsc passes.
- 13:55 A body the simulator cannot build no longer hangs on "Shaping the clay": the card and the large view fall back to the paper drawing (no Race again for it). Checked with `demo?broken`.
- 14:00 Motion: a deleted card tumbles off the shelf and the others slide over; the large view swings away on close (both instant with reduced motion). Formatted my files in the repo's style (110 cols, no semicolons, single quotes). flow.mjs 18/18, tsc passes.
- 14:03 INBOX 13:59/14:02: took over `../web/src/Parade.tsx`. Added `Furniture` (sim axes, inside the existing rotated group): chequered START line with a green START banner on two posts, painted lane numbers 1-4 just behind the line, faint lane lines, a red FINISH arch with coloured bulbs and a chequered finish line at `finishX`. tsc passes.
- 14:05 Parade: removed the START banner (covered the runners as the camera passed under it), kept the start line; lane numbers outlined and larger. Landing screenshots at 2.5 s and 12 s show the start line, lane lines and the FINISH arch ahead, no page errors. tsc passes.
- 14:06 INBOX 14:07 read: stopped all work on Parade.tsx and no more writes to web/src. My last Parade edit was the 14:05 one above; the file type-checks and was left whole.

## Handover
- **Gallery (done)**: `../web/src/Gallery.tsx`, `gallery.css`, `gallery-store.ts`, plugged in by the game agent in main.tsx / Workshop.tsx / Results.tsx. Checks: `node flow.mjs` (18/18), `node store-check.mjs`, `node game-check.mjs` (needs `npx vite --config ../gallery/vite.config.mjs` on 5199 and `--config ../gallery/vite.game.mjs` on 5198, both run from ../web, no API).
- **Parade (handed back at 14:07, now edited by the lead)**: `Parade.tsx` `Furniture`: chequered start line with outlined lane numbers 1-4, faint lane lines, red FINISH arch with bulbs and a chequered finish line. Screenshot-checked at 2.5 s and 12 s on the landing camera (`node title-shot.mjs <ms> <name>` against 5198): no page errors, title and buttons clear. A START banner was tried and removed because the camera passes under it and it covered the runners.
- **Suggested next for Parade** (not mine any more): more obstacles always in view (swinging baubles, rolling snowballs, spinning canes per lane) with a scripted hop/bump every ~6 s; bunting and a jumping crowd; name tags with place over runners; end sprint, confetti, fade to the next of the six tracks; keep Title/Play/How to play/My creatures clear; phones keep the flat version.
- 14:14 Polled INBOX every two minutes since 14:07; nothing new. Stopped my demo dev server (5199). Restart it with: cd ../web && npx vite --config ../gallery/vite.config.mjs
