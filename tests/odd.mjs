// Bodies nobody trained, with the gait of the nearest bot, on both courses. All must finish. Run: node tests/odd.mjs
import { readFileSync } from 'node:fs'
import loadMujoco from '../web/node_modules/@mujoco/mujoco/mujoco.js'
import { Racer } from '../web/src/sim.js'
import { COURSES, road } from '../web/src/course/course.js'
import { bots } from './bots.mjs'
const mujoco = await loadMujoco(), bot = (name) => bots.find((b) => b.name === name)
/** The bot with the most similar legs, its gait dealt out again joint by joint. */
function dress(c) {
  const near = bot(['Snake', 'Penguin', 'Penguin', 'Camel', 'Camel', 'Camel', 'Spider', 'Spider', 'Spider'][c.plan.legs]), from = near.race.meta.joints
  const pick = c.race.meta.joints.map((j) => { const same = from.map((k, i) => [k, i]).filter(([k]) => k.kind === j.kind); return same[j.i % same.length][1] })
  const deal = (list) => pick.map((i) => list[i])
  return { ...c, gears: near.gears.map((g) => ({ ...g, gait: { ...g.gait, amp: deal(g.gait.amp), phase: deal(g.gait.phase), offset: deal(g.gait.offset) } })) }
}
let bad = 0
for (const course of Object.values(COURSES)) for (const raw of JSON.parse(readFileSync(new URL('./odd.json', import.meta.url)))) for (const mode of ['blind', 'careful']) {
  const c = dress(raw), r = road(course), a = new Racer(mujoco, { ...c, race: { ...c.race, road: r } }); let mark = 0, still = 0, worst = 0, where = 0, hits = 0, off = 0
  while (a.finishedAt === null && a.time < 180) {
    for (const e of a.update(1 / 60, mode === 'careful' ? a.autopilot(1 / 60, 0.9, 1) : { throttle: 1 })) hits += e.type === 'hit'
    off = Math.max(off, Math.abs(a.side))
    if (a.s > mark + 0.3) { mark = a.s; still = 0 } else if ((still += 1 / 60) > worst) { worst = still; where = a.s }
  }
  const ok = a.finishedAt !== null && worst < 4 && off <= r.width / 2; if (!ok) bad++
  console.log(ok ? 'ok  ' : 'FAIL', course.id.padEnd(8), c.name.padEnd(10), mode.padEnd(7), `${a.time.toFixed(1)} s  falls ${a.falls}  hits ${hits}  stall ${worst.toFixed(1)} s at ${where.toFixed(0)} m  widest ${off.toFixed(1)}`)
  a.dispose()
}
process.exit(bad ? 1 : 0)
