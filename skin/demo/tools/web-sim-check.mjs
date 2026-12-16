// Runs clay-skin against the game's own sim.js (obstacles, dazed) for a few seconds of racing, in MuJoCo axes.
import fs from 'node:fs'
import load from '@mujoco/mujoco'
import { Racer } from '../../../web/src/sim.js'
import { makeClaySkin } from '../../../web/src/clay-skin.js'
import { glbToScene } from './fit-lib.mjs'

const mj = await load({ locateFile: () => new URL('../node_modules/@mujoco/mujoco/mujoco.wasm', import.meta.url).pathname.replace(/^\/(\w:)/, '$1') })
const rivals = JSON.parse(fs.readFileSync(process.argv[2] || new URL('../../reference/rivals-lake.json', import.meta.url)))
const files = { camel: 'public/modal/cpu-camel-lake.glb', penguin: 'public/modal/cpu-penguin-lake.glb', spider: 'public/objects/test-car.glb', snake: 'public/modal/cpu-snake-lake.glb' }
for (const c of rivals) {
  const key = Object.keys(files).find((k) => c.id.includes(k))
  if (!key) continue
  const r = new Racer(mj, c)
  const skin = makeClaySkin(glbToScene(files[key]), r, { guess: key === 'spider' ? 'car' : c.guess })
  let worst = 0, bad = 0
  for (let i = 0; i < 240; i++) {
    r.update(1 / 60, { throttle: 1, steer: i > 120 ? 0.5 : 0 })
    if (i === 100) r.dazed = 0.7
    const t = performance.now(); skin.update(); worst = Math.max(worst, performance.now() - t)
    skin.object3D.updateMatrixWorld(true)
    skin.object3D.traverse((o) => { if (o.isMesh && !o.matrixWorld.elements.every(Number.isFinite)) bad++ })
  }
  console.log(c.id, skin.report.mode, skin.report.style, 'fit', skin.report.ms, 'ms; worst update', worst.toFixed(3), 'ms; NaN meshes', bad, '; meta.bodies', c.race.meta.bodies, 'nbody', r.model.nbody)
  skin.dispose(); r.dispose()
}
