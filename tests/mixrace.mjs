// Real animals race random courses: everybody finishes, nobody sticks or leaves the road. Run: node tests/mixrace.mjs [desert|mountain] [first seed] [how many]
import loadMujoco from '../web/node_modules/@mujoco/mujoco/mujoco.js'
import { Racer } from '../web/src/sim.js'
import { road } from '../web/src/course/course.js'
import { mix } from '../web/src/course/mix.js'
import { bots } from './bots.mjs'
const mujoco = await loadMujoco(), [world, first, count] = [process.argv[2] ?? 'desert', +(process.argv[3] ?? 0), +(process.argv[4] ?? 20)], times = []
let bad = 0
for (let seed = first; seed < first + count; seed++) for (const [i, c] of bots.entries()) for (const mode of ['blind', 'careful']) {
  const r = road(mix(world, seed)), a = new Racer(mujoco, { ...c, race: { ...c.race, road: r, side: [0, 1.8, -1.8, 3.6][i] } })
  let mark = 0, still = 0, worst = 0, where = 0, off = 0, hits = 0
  while (a.finishedAt === null && a.time < 150) {
    for (const e of a.update(1 / 60, mode === 'careful' ? a.autopilot(1 / 60, 0.9, seed) : { throttle: 1 })) if (e.type === 'hit') hits++
    off = Math.max(off, Math.abs(a.side))
    if (a.s > mark + 0.3) { mark = a.s; still = 0 } else if ((still += 1 / 60) > worst) { worst = still; where = a.s }
  }
  if (a.finishedAt === null || worst >= 4 || off > r.width / 2) { bad++; console.log('FAIL', world, seed, c.name, mode, a.time.toFixed(1), 's, falls', a.falls, 'stall', worst.toFixed(1), 'at', where.toFixed(0), 'widest', off.toFixed(1), r.obstacles.map((o) => o.kind + o.s).join(' ')) }
  times.push(a.time); a.dispose()
}
times.sort((a, b) => a - b)
console.log(world, first, '+', count, ':', times.length, 'races', bad, 'bad; fastest', times[0].toFixed(0), 'middle', times[times.length >> 1].toFixed(0), 'slowest', times.at(-1).toFixed(0), 's')
process.exit(bad ? 1 : 0)
