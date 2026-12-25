// Paint falls slowly, lies on the road for a while, and slows you down instead of throwing you. Run: node tests/paint.mjs
import assert from 'node:assert/strict'
import loadMujoco from '../web/node_modules/@mujoco/mujoco/mujoco.js'
import { Racer } from '../web/src/sim.js'
import { pose, road } from '../web/src/course/course.js'
import { bots } from './bots.mjs'
const flat = { id: 't', name: 't', width: 10, sections: [[60, 0, 0, 'sand']], obstacles: [] }
const r = road({ ...flat, obstacles: [{ kind: 'buckets', s: 20 }] }), o = r.obstacles[0]
const top = (t) => pose(o, t)[0].position[2] + 1.2, times = Array.from({ length: 600 }, (_, i) => i / 100)
const falling = times.filter((t) => top(t) > 0.3 && top(t) < 5), lying = times.filter((t) => top(t) > 0.05 && top(t) <= 0.3)
assert(falling.length > 110, `falls in ${falling.length / 100} s, too quick to read`)
assert(lying.length > 180, `lies on the road for ${lying.length / 100} s`)
const mujoco = await loadMujoco()
for (const c of bots) {
  const run = (paint) => {
    const a = new Racer(mujoco, { ...c, race: { ...c.race, road: road(flat), side: 0 } })
    while (a.time < 5) a.update(1 / 60, { throttle: 1 })
    if (paint) a.paint(1)
    const from = a.s; let last = a.s, still = 0
    while (a.time < 7.5) { a.update(1 / 60, { throttle: 1 }); still = a.s > last + 0.01 ? 0 : still + 1 / 60; last = Math.max(last, a.s); assert(still < 1.5, `${c.name} is stuck in paint`) }
    const out = { far: a.s - from, falls: a.falls }; a.dispose(); return out
  }
  const clean = run(false), wet = run(true)
  assert(wet.far < 0.85 * clean.far && wet.far > 0.3 * clean.far, `${c.name} goes ${wet.far.toFixed(1)} m in paint, ${clean.far.toFixed(1)} m clean`)
  assert(wet.falls <= clean.falls, `${c.name} falls over in paint`)
  console.log('ok', c.name, `${clean.far.toFixed(1)} m clean, ${wet.far.toFixed(1)} m painted`)
}
