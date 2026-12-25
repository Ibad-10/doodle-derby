// The road is smooth, gentle enough to climb, never crosses itself, and finds places on it. Run: node tests/course.mjs
import assert from 'node:assert/strict'
import { COURSES, STARTS, road } from '../web/src/course/course.js'
for (const c of Object.values(COURSES)) {
  const r = road(c), P = r.points
  let steep = 0, tight = Infinity
  for (let i = 1; i < P.length; i++) {
    steep = Math.max(steep, Math.atan(Math.abs(P[i].z - P[i - 1].z) / 0.25) * 180 / Math.PI)
    tight = Math.min(tight, 0.25 / Math.max(1e-9, Math.abs(P[i].yaw - P[i - 1].yaw)))
  }
  assert(steep <= 12, `${c.id} has a ${steep.toFixed(1)} degree hill`)
  assert(tight >= c.width / 2 + 3, `${c.id} bends at ${tight.toFixed(1)} m`)
  for (let i = 0; i < P.length; i += 8) for (let j = i + 80; j < P.length; j += 8) assert(Math.hypot(P[i].x - P[j].x, P[i].y - P[j].y) > c.width + 2, `${c.id} meets itself`)
  for (let s = 0; s <= r.length; s += 0.7) for (const side of STARTS) { const p = r.at(s, side), f = r.find(p.x, p.y, s + 1); assert(Math.abs(f.s - s) < 0.3 && Math.abs(f.side - side) < 0.1, `${c.id} lost ${s} ${side}: ${f.s} ${f.side}`) }
  for (const s of [-9, -5, r.length + 3, r.length + 9]) for (const side of [-3, 2]) { const p = r.at(s, side), f = r.find(p.x, p.y, s); assert(Math.abs(f.s - s) < 0.1 && Math.abs(f.side - side) < 0.1, `${c.id} lost ${s} ${side} outside the race: ${f.s} ${f.side}`) }
  for (const o of c.obstacles) assert(o.s > 10 && o.s < r.length - 4)
  console.log('ok', c.id, `${r.length} m, steepest ${steep.toFixed(1)} degrees, tightest bend ${tight.toFixed(1)} m`)
}
