// What five racers cost: a whole race in 60 pictures a second, physics, bots and shoves together. Run: node tests/cost.mjs
import loadMujoco from '../web/node_modules/@mujoco/mujoco/mujoco.js'
import { Racer } from '../web/src/sim.js'
import { COURSES, STARTS, road } from '../web/src/course/course.js'
import { makeRace } from '../web/src/course/race.js'
import { mix } from '../web/src/course/mix.js'
import { bots } from './bots.mjs'
const mujoco = await loadMujoco(), LIMIT = 6
let bad = 0
for (const course of [COURSES.desert, COURSES.mountain, mix('desert', 7), mix('mountain', 7)]) {
  const r = road(course), team = [...bots, bots[0]], racers = team.map((c, i) => new Racer(mujoco, { ...c, race: { ...c.race, road: r, side: STARTS[i] } }))
  const race = makeRace(racers, r, { me: 0, bots: [0.9, 0.9, 0.7, 0.8, 0.6], seed: 3 }), frames = []
  for (let clock = 0; clock < 90 && racers.some((a) => a.finishedAt === null);) { clock += 1 / 60; const t = performance.now(); race.step(clock); frames.push(performance.now() - t) }
  frames.sort((a, b) => a - b)
  const mean = frames.reduce((a, b) => a + b, 0) / frames.length, at = (q) => frames[Math.floor(frames.length * q)].toFixed(2), ok = mean < LIMIT; if (!ok) bad++
  console.log(ok ? 'ok  ' : 'FAIL', `${course.id} ${course.seed ?? ''}`.padEnd(11), `mean ${mean.toFixed(2)} ms  middle ${at(0.5)}  p95 ${at(0.95)}  worst ${at(0.9999)}  finished ${racers.filter((a) => a.finishedAt !== null).length} of 5`)
  racers.forEach((a) => a.dispose())
}
process.exit(bad ? 1 : 0)
