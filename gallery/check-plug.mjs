// Applies the PROGRESS.md plug-in lines to a scratch copy of ../web/src and type-checks it. Never touches ../web/src.
import { fileURLToPath } from 'node:url'
import { cpSync, readFileSync, writeFileSync, rmSync, mkdirSync } from 'node:fs'
import { execSync } from 'node:child_process'
process.chdir(fileURLToPath(new URL('.', import.meta.url)))
const dir = 'scratch'
rmSync(dir, { recursive: true, force: true })
mkdirSync(dir)
cpSync('../web/src', dir + '/src', { recursive: true })
const edit = (file, pairs) => {
  let s = readFileSync(`${dir}/src/${file}`, 'utf8')
  for (const [find, add, before] of pairs) {
    const i = s.indexOf(find)
    if (i < 0) throw Error(`${file}: cannot find ${find}`)
    s = before ? s.slice(0, i) + add + s.slice(i) : s.slice(0, i + find.length) + add + s.slice(i + find.length)
  }
  writeFileSync(`${dir}/src/${file}`, s)
}
edit('Workshop.tsx', [
  ["import { pollClay } from './Sculpture'", "\nimport { saveCreature, addGlb } from './gallery-store'"],
  ['    return () => stops.forEach((stop) => stop?.())\n  }, [book.team])', `
  useEffect(() => {
    const me = book.team[0]
    if (book.team.length < 4 || !me) return
    void saveCreature(me, {
      riddle: course.id,
      guesses: book.events.find((e) => e.type === 'guess')?.data?.guesses,
      roast: book.events.find((e) => e.type === 'roast')?.text,
    })
    return pollClay(me, (bytes) => void addGlb(me.id, new Blob([bytes], { type: 'model/gltf-binary' })))
  }, [book.team, course.id])`],
])
edit('Results.tsx', [
  ["import type { Art } from './Draw'", "\nimport { addResult } from './gallery-store'"],
  ['  riddleId,\n', '  gallery,\n'],
  ['  riddleId: string\n', '  gallery?: () => void\n'],
  ['  if (open)', `  useEffect(() => {
    if (!f.dnf) void addResult(book.team[0].id, { track: riddleId, time: f.time, place: f.place })
  }, [book, f, riddleId])
`, true],
  ["<button onClick={() => read(true)}>Coach's notebook</button>", '\n          {gallery && <button onClick={gallery}>My creatures</button>}'],
])
edit('main.tsx', [
  ["import { Recovery } from './Recovery'", `
import { fixtures, type Creature } from './game'
const Gallery = lazy(async () => ({ default: (await import('./Gallery')).Gallery }))`],
  ['  async function play(', `  const [shelf, openShelf] = useState(false)
  async function raceAgain(c: Creature) {
    const all = await routes
    const where = all.find((r) => JSON.stringify(r.track) === JSON.stringify(c.race.meta.track)) ?? all[0]
    const [, ...rivals] = await fixtures(where.id)
    setCourse(where)
    setArt({ doodle: c.doodle, colors: c.colors })
    setBook({
      events: [],
      team: [c, ...rivals.map((r) => ({ ...r, skin_url: r.skin_url ?? \`/fixtures/skins/\${r.name.toLowerCase()}.glb\` }))],
      id: c.id,
      demo: !api,
    })
    preloadTrack()
    show('race')
  }
`, true],
  ['            <button className="help" onClick={() => explain(true)}>', '<button className="help" onClick={() => openShelf(true)}>My creatures</button>\n', true],
  ["              again={() => show('draw')}", '\n              gallery={() => openShelf(true)}'],
  ['\n    </div>\n  )\n}', `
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
      )}`, true],
])
const web = '../../web/node_modules'
writeFileSync(`${dir}/tsconfig.json`, JSON.stringify({
  compilerOptions: { target: 'ES2022', module: 'ESNext', moduleResolution: 'bundler', strict: true, allowJs: true, skipLibCheck: true, jsx: 'react-jsx', noEmit: true,
    types: ['vite/client'], typeRoots: [web + '/@types', web], paths: { '@mujoco/mujoco': [web + '/@mujoco/mujoco/mujoco.d.ts'], '*': [web + '/@types/*', web + '/*'] } },
  include: ['src'],
}))
try {
  execSync('node ../web/node_modules/typescript/bin/tsc -p scratch/tsconfig.json', { cwd: '.', stdio: 'pipe', encoding: 'utf8' })
  console.log('plug-in lines type-check: OK')
} catch (e) {
  console.log((e.stdout || '') + (e.stderr || ''))
} finally {
  rmSync(dir, { recursive: true, force: true })
}
