// Where the physics time goes: node profile.mjs
import loadMujoco from '../../../web/node_modules/@mujoco/mujoco/mujoco.js'
import { Racer } from '../../../web/src/sim.js'
import { COURSES, STARTS, road } from '../../../web/src/course/course.js'
import { bots } from '../../../tests/bots.mjs'
const mujoco = await loadMujoco(), r = road(COURSES.desert)
for (const c of bots) {
  const a = new Racer(mujoco, { ...c, race: { ...c.race, road: r, side: 0 } }), { mj, model, data } = a, N = 4000
  while (a.s < 13) a.step({ throttle: 1 })
  let t = performance.now(); for (let i = 0; i < N; i++) mj.mj_step(model, a.raw); const engine = (performance.now() - t) / N
  t = performance.now(); let s = 0; for (let i = 0; i < 1e5; i++) s += data.qpos[0]; const view = (performance.now() - t) / 1e5
  a.reset(); t = performance.now(); for (let i = 0; i < N; i++) a.step({ throttle: 1 }); const all = (performance.now() - t) / N
  a.reset(); t = performance.now(); for (let i = 0; i < N; i++) a.step(a.autopilot(0.005, 0.9, 1)); const bot = (performance.now() - t) / N
  console.log(c.name.padEnd(8), `whole step ${(all * 1000).toFixed(0)} us, with a bot's thinking ${(bot * 1000).toFixed(0)}, engine alone ${(engine * 1000).toFixed(0)}, one look at data.qpos ${(view * 1000).toFixed(2)}; contacts ${data.ncon}, bodies ${model.nbody}, solver ${model.opt.solver} ${model.opt.iterations} cone ${model.opt.cone}`)
  a.dispose()
}
