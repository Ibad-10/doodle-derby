// Follows the recorded player through a heat with thumb steering and prints where it goes. node back.mjs [way of steering]
import { readFileSync } from 'node:fs'
import loadMujoco from '../../../web/node_modules/@mujoco/mujoco/mujoco.js'
import { Racer } from '../../../web/src/sim.js'
import { COURSES, STARTS, road } from '../../../web/src/course/course.js'
import { makeHeat } from '../../../web/src/course/heat.ts'
import { foresee } from '../../../web/src/course/driver.js'
import { bots } from '../../../tests/bots.mjs'
const mujoco = await loadMujoco(), me = JSON.parse(readFileSync(new URL('../../../web/public/fixtures/workshop.json', import.meta.url))).creature
console.log(me.name, me.race.meta.legs, 'legs z0', me.race.meta.z0, me.gears.map((g) => g.world + g.distance).join(' '), 'mass', 'yaw', me.race.meta.yaw, 'upright', me.race.meta.upright)
for (const steer of [() => 0, (r) => foresee(r)?.way ?? 0]) {
  const r = road(COURSES.desert), racers = [me, ...bots].map((c, i) => new Racer(mujoco, { ...c, race: { ...c.race, road: r, side: STARTS[i] } })), heat = makeHeat(racers, r, { seed: 1 }), a = racers[0]
  let line = '', last = -9, way = 0, k = 0
  while (!heat.result) {
    if (k++ % 6 === 0) way = steer(a)
    const ev = heat.step(1 / 60, { steer: way }).filter((e) => e.i === 0 && !['land', 'gear', 'shove', 'place'].includes(e.type)).map((e) => e.type)
    if (heat.clock > last + 2 || ev.length) { last = heat.clock; line += ` ${heat.clock.toFixed(1)}:${a.s.toFixed(1)}/${a.side.toFixed(1)}v${a.speed.toFixed(1)}${way ? (way > 0 ? 'L' : 'R') : ''}${ev.join()}` }
  }
  console.log(line, '\n', JSON.stringify({ ...heat.result, splits: 0 })); racers.forEach((x) => x.dispose())
}
