// Every random course is as safe as the two hand-made ones, the same for everybody, and really different. Run: node tests/mix.mjs
import assert from 'node:assert/strict'
import { road } from '../web/src/course/course.js'
import { mix, REACH } from '../web/src/course/mix.js'
const seen = new Set(), kinds = { desert: new Set(), mountain: new Set() }
for (const world of ['desert', 'mountain']) for (let seed = 0; seed < 300; seed++) {
  const c = mix(world, seed), r = road(c), P = r.points, name = `${world} ${seed}`
  assert.deepEqual(mix(world, seed), c, `${name} changes`)
  assert(r.length >= 84 && r.length <= 110, `${name} is ${r.length} m`)
  for (let i = 1; i < P.length; i++) {
    assert(Math.abs(P[i].z - P[i - 1].z) / 0.25 < Math.tan(10 * Math.PI / 180), `${name} is too steep`)
    assert(0.25 / Math.max(1e-9, Math.abs(P[i].yaw - P[i - 1].yaw)) >= c.width / 2 + 3, `${name} bends too tightly`)
  }
  for (let i = 0; i < P.length; i += 8) for (let j = i + 80; j < P.length; j += 8) assert(Math.hypot(P[i].x - P[j].x, P[i].y - P[j].y) > c.width + 2, `${name} meets itself`)
  assert(c.obstacles.length >= 5, `${name} has ${c.obstacles.length} obstacles`)
  let end = 9
  c.obstacles.forEach((o, i) => {
    const [a, b] = REACH[o.kind]
    assert(o.s + a >= end, `${name}: ${o.kind} at ${o.s} overlaps`); end = o.s + b + 2
    assert(end <= r.length - 1, `${name}: ${o.kind} covers the finish`)
    assert(i === 0 || o.kind !== c.obstacles[i - 1].kind, `${name}: ${o.kind} twice in a row`)
    if (o.kind === 'zipper') assert(r.surface(o.s) === 'ice', `${name}: zipper off the ice`)
    if (o.kind === 'snowball') assert(r.at(o.s + b).z < r.at(o.s + a).z, `${name}: snowball rolls uphill`)
    kinds[world].add(o.kind)
  })
  seen.add(JSON.stringify([c.sections, c.obstacles.map((o) => o.kind)]))
}
assert(seen.size > 590, `only ${seen.size} different courses`)
console.log('ok', seen.size, 'different courses;', Object.entries(kinds).map(([w, k]) => `${w}: ${[...k].join(' ')}`).join('; '))
