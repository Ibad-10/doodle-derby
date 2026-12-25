import loadMujoco from '../../../web/node_modules/@mujoco/mujoco/mujoco.js'
import { Racer } from '../../../web/src/sim.js'
import { COURSES, STARTS, road } from '../../../web/src/course/course.js'
import { makeRace } from '../../../web/src/course/race.js'
import { bots } from '../../../tests/bots.mjs'
const mujoco = await loadMujoco(), r = road(COURSES.mountain), racers = [...bots, bots[0]].map((c, i) => new Racer(mujoco, { ...c, race: { ...c.race, road: r, side: STARTS[i] } }))
const race = makeRace(racers, r, { seed: 5, bots: [0.8, 0.9, 0.7, 0.8, 0.6] }); race.reach = +(process.argv[2] ?? 6)
for (let clock = 0; clock < 60;) { const was = racers.map((a) => [a.s, a.side, a.speed, a.high, a.best]); const ev = race.step(clock += 1 / 60)
  racers.forEach((a, i) => { if (Math.abs(a.s - was[i][0]) > 0.2) console.log(clock.toFixed(2), i, bots[i % 4].name, was[i].map((x) => x.toFixed(2)).join(' '), '->', a.s.toFixed(2), a.side.toFixed(2), a.speed.toFixed(2), 'me', racers[0].s.toFixed(1), ev.filter((e) => e.i === i).map((e) => e.type + (e.kind ?? '')).join()) }) }
