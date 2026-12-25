// Three ways to build the ground, same road and same animals, no obstacles. Run: node tests/ground.mjs
import loadMujoco from '../web/node_modules/@mujoco/mujoco/mujoco.js'
import { Racer } from '../web/src/sim.js'
import { COURSES, facing, road } from '../web/src/course/course.js'
import { GRIP, onRoad } from '../web/src/course/ground.js'
import { bots } from './bots.mjs'
const mujoco = await loadMujoco(), N = (v) => v.map((x) => x.toFixed(5)).join(' ')
const flags = (w) => `contype="1" conaffinity="2" priority="1" friction="${GRIP[w].friction} 0.01 0.001" solref="${GRIP[w].solref.join(' ')}"`
/** A box each metre, 0.3 m of overlap at both ends. */
function boxes(r) {
  let out = ''
  for (let s = -5.5; s < r.length + 8; s++) {
    const p = r.at(s), c = 1 / Math.hypot(1, p.slope), up = [-Math.cos(p.yaw) * p.slope * c, -Math.sin(p.yaw) * p.slope * c, c]
    out += `<geom type="box" size="0.8 6 0.25" pos="${N([p.x, p.y, p.z].map((v, i) => v - 0.25 * up[i]))}" quat="${N(facing(p))}" ${flags(r.surface(s))}/>`
  }
  return out
}
/** Heights every 25 cm over the whole map. */
function field(r) {
  const X = r.points.map((p) => p.x), Y = r.points.map((p) => p.y), x0 = Math.min(...X) - 9, x1 = Math.max(...X) + 9, y0 = Math.min(...Y) - 9, y1 = Math.max(...Y) + 9
  const nc = Math.ceil((x1 - x0) / 0.25) + 1, nr = Math.ceil((y1 - y0) / 0.25) + 1, top = Math.max(...r.points.map((p) => p.z)), rows = []
  for (let j = 0; j < nr; j++) for (let i = 0; i < nc; i++) {
    const x = x0 + ((x1 - x0) * i) / (nc - 1), y = y0 + ((y1 - y0) * j) / (nr - 1); let best = Infinity, near = r.points[0]
    for (let k = 0; k < r.points.length; k += 4) { const p = r.points[k], d = (p.x - x) ** 2 + (p.y - y) ** 2; if (d < best) { best = d; near = p } }
    const f = r.find(x, y, near.s); rows.push(r.at(Math.min(r.length + 8, Math.max(-6, f.s))).z)
  }
  // MuJoCo stretches heights to 0..1, so the lowest and the highest cell must be the real ones.
  return { asset: `<asset><hfield name="h" nrow="${nr}" ncol="${nc}" size="${N([(x1 - x0) / 2, (y1 - y0) / 2, top, 0.5])}" elevation="${rows.map((v) => (v / top).toFixed(5)).join(' ')}"/></asset>`,
    geom: `<geom type="hfield" hfield="h" pos="${N([(x0 + x1) / 2, (y0 + y1) / 2, 0])}" ${flags('sand')}/>`, low: Math.min(...rows) }
}
for (const course of Object.values(COURSES)) {
  const r = road({ ...course, obstacles: [] }), h = field(r), kinds = { sheet: null, boxes: boxes(r), field: h.geom }
  for (const c of bots) for (const [kind, floor] of Object.entries(kinds)) {
    const race = onRoad(c.race, r, floor ?? undefined)
    if (kind === 'field') race.xml = race.xml.replace('<worldbody>', h.asset + '<worldbody>')
    // Already laid, so Racer is told to skip its own ground: the old floor is gone and the replacements below find nothing.
    const a = new Racer(mujoco, { ...c, race: { ...race, road: r, laid: true } })
    if (kind === 'field') { a.sheet = Array.from(a.model.geom_type).indexOf(1); a.grip(a.world) }
    let mark = 0, still = 0, worst = 0, off = 0; const t0 = performance.now()
    while (a.finishedAt === null && a.time < 120) {
      a.step({ throttle: 1 }); off = Math.max(off, Math.abs(a.side))
      if (a.s > mark + 0.3) { mark = a.s; still = 0 } else worst = Math.max(worst, (still += 0.005))
    }
    console.log(course.id.padEnd(8), c.name.padEnd(8), kind.padEnd(6), a.finishedAt === null ? 'NO FINISH' : `${a.time.toFixed(1)} s`.padEnd(9), `falls ${a.falls}  longest stall ${worst.toFixed(1)} s  widest ${off.toFixed(1)} m  ${((performance.now() - t0) / a.k).toFixed(3)} ms/step`)
    a.dispose()
  }
}
