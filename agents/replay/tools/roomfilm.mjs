// tests/roomrace.mjs as it is, with a witness in every page: when the film ran, in which phase of the room, and whether the player's own poses went on.
// Run: node agents/replay/tools/roomfilm.mjs [folder for pictures] --rounds=1
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const real = new URL('../../../tests/roomrace.mjs', import.meta.url)
let text = readFileSync(real, 'utf8').replaceAll('\r\n', '\n').replaceAll('import.meta.url', JSON.stringify(real.href))
function put(before, after) {
  if (text.split(before).length !== 2) throw Error(`roomrace.mjs has changed: ${before}`)
  text = text.replace(before, () => after)
}
put(`  window.WebSocket = class extends Real {\n`, `  const sent = [], films = (window.films = [])
  requestAnimationFrame(function witness() {
    const { film, heat } = window, e = document.querySelector('.finish-film'), phase = window.room?.phase
    if (heat && film?.on) {
      if (!films.at(-1)?.open) films.push({ open: true, from: performance.now(), since: heat.clock - heat.racers[heat.me].finishedAt, seen: new Set(), phases: new Set(), poses: 0, gap: 0 })
      const f = films.at(-1), mine = sent.filter((t) => t >= f.from - 200)
      f.to = performance.now(); f.phases.add(phase); if (e) f.seen.add(e.dataset.now)
      f.poses = mine.length; f.gap = Math.max(0, ...mine.map((t, i) => (mine[i + 1] ?? f.to) - t))
      f.left = Math.max(0, ...heat.racers.filter((r) => r.finishedAt === null).map((r) => heat.road.length - r.s))
    } else if (films.at(-1)?.open) films.at(-1).open = false
    requestAnimationFrame(witness)
  })
  window.WebSocket = class extends Real {
    send(data) { if (typeof data !== 'string' && new Uint8Array(data)[0] === window.heat?.me) sent.push(performance.now()); return super.send(data) }\n`)
put(`async function moves(all) {\n  for (const x of all) {\n`, `async function moves(all) {
  for (const x of all) {
    const films = await x.p.evaluate(() => window.films.map((f) => ({ ...f, seen: [...f.seen], phases: [...f.phases] })))
    log(x.name + ':', films.map((f) => \`film \${f.since.toFixed(1)} s after the finish, for \${((f.to - f.from) / 1000).toFixed(2)} s (\${f.seen.join(' and ')}), room in \${f.phases.join(' and ')}, last runner \${f.left.toFixed(0)} m away at the end, \${f.poses} own poses sent, longest pause \${f.gap.toFixed(0)} ms\`).join('; ') || 'no film')
    need(films.every((f) => f.phases.join() === 'race'), 'the film is never on when the podium has come')
`)
const file = join(mkdtempSync(join(tmpdir(), 'roomfilm-')), 'roomrace.mjs')
writeFileSync(file, text)
await import(pathToFileURL(file))
