// Whole races on both courses with every bot, blind and careful, from each start place. Run: node tests/race.mjs [desert|mountain]
// Everybody must finish, nobody may stand still for 4 s or leave the road, and every obstacle must touch somebody and trap nobody.
import loadMujoco from '../web/node_modules/@mujoco/mujoco/mujoco.js'
import { Racer } from '../web/src/sim.js'
import { COURSES, STARTS, road } from '../web/src/course/course.js'
import { bots } from './bots.mjs'
const mujoco = await loadMujoco(), sum = (a) => a.reduce((x, y) => x + y, 0)
let bad = 0
const fail = (text) => { bad++; console.log('FAIL', text) }
for (const course of Object.values(COURSES).filter((c) => !process.argv[2] || c.id === process.argv[2])) {
  const r = road(course), touched = {}, cost = {}, careful = []
  for (const c of bots) for (const mode of ['blind', 'careful']) for (const [i, side] of STARTS.entries()) {
    const a = new Racer(mujoco, { ...c, race: { ...c.race, road: r, side } }), met = {}; let mark = 0, still = 0, worst = 0, where = 0, off = 0
    while (a.finishedAt === null && a.time < 150) {
      for (const e of a.update(1 / 60, mode === 'careful' ? a.autopilot(1 / 60, 0.9, i) : { throttle: 1 })) if (['hit', 'paint', 'launch'].includes(e.type)) {
        const key = `${e.kind}@${r.obstacles[e.id].s}`; met[key] = (met[key] ?? 0) + 1; (touched[key] ??= new Set()).add(c.name)
      }
      off = Math.max(off, Math.abs(a.side))
      if (a.s > mark + 0.3) { mark = a.s; still = 0 } else if ((still += 1 / 60) > worst) { worst = still; where = a.s }
    }
    const text = `${course.id.padEnd(8)} ${c.name.padEnd(8)} ${mode.padEnd(7)} from ${String(side).padStart(4)}  ${a.time.toFixed(1).padStart(5)} s  falls ${a.falls}  stall ${worst.toFixed(1)} s at ${where.toFixed(0)} m  widest ${off.toFixed(1)}  ${Object.entries(met).map(([k, n]) => `${k}x${n}`).join(' ')}`
    if (a.finishedAt === null || worst >= 4 || off > r.width / 2) fail(text); else console.log('ok  ', text)
    if (mode === 'careful') careful.push(a.time)
    for (const [k, n] of Object.entries(met)) cost[k] = Math.max(cost[k] ?? 0, n)
    a.dispose()
  }
  for (const o of r.obstacles) {
    const key = `${o.kind}@${o.s}`
    if (!touched[key]) fail(`${course.id} ${key} never touches anyone`); else console.log('    ', course.id, key.padEnd(12), 'touched', [...touched[key]].join(', '), ' most in one race', cost[key])
    if (cost[key] > 4) fail(`${key} holds on to a racer: ${cost[key]} hits`)
  }
  const inside = careful.filter((t) => t >= 30 && t <= 60).length
  console.log(`${course.id}: careful finishes ${Math.min(...careful).toFixed(1)} to ${Math.max(...careful).toFixed(1)} s, mean ${(sum(careful) / careful.length).toFixed(1)} s, ${inside} of ${careful.length} between 30 and 60 s`)
  if (inside < careful.length * 0.6) fail(`${course.id} has too few races of 30 to 60 s`)
}
process.exit(bad ? 1 : 0)
