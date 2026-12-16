// node --import ./tools/three-hook.mjs tools/fx-check.mjs : surface-fx on the game's sim.js, all four tracks, 12 s each
import fs from 'node:fs'
import load from '@mujoco/mujoco'
import { Racer } from '../../../web/src/sim.js'
import { makeSurfaceFx } from '../../surface-fx.js'

const mj = await load({ locateFile: () => new URL('../node_modules/@mujoco/mujoco/mujoco.wasm', import.meta.url).pathname.replace(/^\/(\w:)/, '$1') })
const tracks = process.argv.slice(2).length ? process.argv.slice(2) : ['lake', 'ridge', 'peak', 'village', 'test-gmj']
for (const quality of ['high', 'low']) for (const track of tracks) {
  const rivals = JSON.parse(fs.readFileSync(new URL(track.startsWith('test-') ? `../public/${track}.json` : `../../../web/public/fixtures/rivals-${track}.json`, import.meta.url)))
  const racers = rivals.map((c) => new Racer(mj, c))
  const fx = makeSurfaceFx(racers, { quality })
  const pts = fx.object3D.children.find((o) => o.isPoints), dec = fx.object3D.children.find((o) => o.isInstancedMesh)
  let sum = 0, worst = 0, frames = 0, peakP = 0, peakD = 0, nan = 0
  const all = []
  const events = {}
  for (let i = 0; i < 720; i++) {
    for (const r of racers) { r.update(1 / 60, { throttle: 1, steer: Math.sin(i / 90) * 0.4 }); for (const e of r.events) events[e.type] = (events[e.type] || 0) + 1 }
    const t = performance.now(); fx.update(1 / 60); const ms = performance.now() - t
    if (i > 60) { sum += ms; worst = Math.max(worst, ms); frames++; all.push(ms) }
    const a = pts.geometry.attributes.aAlpha.array, p = pts.geometry.attributes.position.array
    let live = 0
    for (let k = 0; k < a.length; k++) if (a[k] > 0) live++
    for (let k = 0; k < p.length; k++) if (!Number.isFinite(p[k])) { nan++; break }
    const dd = dec.geometry.attributes.aData.array
    let ld = 0
    for (let k = 0; k < dd.length; k += 4) if (dd[k + 1] > 0) ld++
    peakP = Math.max(peakP, live); peakD = Math.max(peakD, ld)
  }
  console.log(quality.padEnd(4), track.padEnd(7), `avg ${(sum / frames).toFixed(3)} ms, p99 ${all.sort((a, b) => a - b)[Math.floor(0.99 * all.length)].toFixed(3)} ms, over 1 ms: ${all.filter((x) => x > 1).length}/${all.length}, worst ${worst.toFixed(3)} ms; peak particles ${peakP}/${pts.geometry.attributes.aAlpha.count}, decals ${peakD}/${dec.count}; NaN ${nan}; events ${JSON.stringify(events)}`)
  fx.dispose(); racers.forEach((r) => r.dispose())
}
