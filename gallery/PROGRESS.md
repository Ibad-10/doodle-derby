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
