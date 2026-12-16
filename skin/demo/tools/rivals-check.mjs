// node --import ./tools/three-hook.mjs tools/rivals-check.mjs <skins dir>
// Fits each rival skin with makeClaySkin on all four game tracks (game sim.js, obstacles included) and races 5 s.
import fs from 'node:fs'
import load from '@mujoco/mujoco'
import { Racer } from '../../../web/src/sim.js'
import { makeClaySkin } from '../../../web/src/clay-skin.js'
import { glbToScene } from './fit-lib.mjs'

const dir = process.argv[2] || '../rivals_skins'
const mj = await load({ locateFile: () => new URL('../node_modules/@mujoco/mujoco/mujoco.wasm', import.meta.url).pathname.replace(/^\/(\w:)/, '$1') })
for (const track of ['lake', 'ridge', 'peak', 'village']) {
  const rivals = JSON.parse(fs.readFileSync(new URL(`../../../web/public/fixtures/rivals-${track}.json`, import.meta.url)))
  for (const c of rivals) {
    const r = new Racer(mj, c)
    const skin = makeClaySkin(glbToScene(`${dir}/${c.guess}.glb`), r, { guess: c.guess })
    let worst = 0, bad = 0
    for (let i = 0; i < 300; i++) {
      r.update(1 / 60, { throttle: 1, steer: 0 })
      const t = performance.now(); skin.update(); worst = Math.max(worst, performance.now() - t)
      skin.object3D.updateMatrixWorld(true)
      skin.object3D.traverse((o) => { if (o.isMesh && !o.matrixWorld.elements.every(Number.isFinite)) bad++ })
    }
    const st = skin.report.metrics.stretch
    console.log(track.padEnd(7), c.guess.padEnd(7), (skin.report.mode + (skin.report.style ? '/' + skin.report.style : '')).padEnd(12),
      `fit ${skin.report.ms} ms`, st ? `p99 ${st.p99}` : '', skin.report.reason || '', `| worst update ${worst.toFixed(3)} ms, NaN ${bad}, x ${r.x.toFixed(1)}`)
    skin.dispose(); r.dispose()
  }
}
