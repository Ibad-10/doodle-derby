// Obstacles move smoothly, match their part lists, and always leave a way past that needs no jump. Run: node tests/obstacles.mjs
import assert from 'node:assert/strict'
import { COURSES, PARTS, area, gap, pose, road } from '../web/src/course/course.js'
const BODY = 0.42, HEIGHTS = [0.25, 0.7], close = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
for (const course of Object.values(COURSES)) {
  const r = road(course)
  for (const o of r.obstacles) {
    const [from, to] = area(o), parts = PARTS[o.kind]
    assert.deepEqual(pose(o, 3.21), pose(o, 3.21), 'same time, same place')
    let fastest = 0, reach = [Infinity, -Infinity]
    for (let t = -3; t < 60; t += 0.02) {
      const now = pose(o, t), next = pose(o, t + 0.02)
      assert.equal(now.length, parts.length, `${o.kind} parts`)
      now.forEach((p, i) => {
        assert(Math.abs(Math.hypot(...p.quaternion) - 1) < 1e-6 && p.position.every(Number.isFinite))
        if (parts[i].role === 'show') return
        const f = r.find(...p.position.slice(0, 2), o.s + (from + to) / 2 - o.s), ground = r.at(f.s, f.side).z, high = p.position[2] - ground, top = parts[i].shape === 'sphere' ? parts[i].size[0] : parts[i].size.at(-1)
        if (high < -top || next[i].position[2] - ground < -top || high > 3) return // hidden under the road or up in a bucket: may jump back
        fastest = Math.max(fastest, close(p.position, next[i].position) / 0.02)
        reach = [Math.min(reach[0], f.s - parts[i].size[0]), Math.max(reach[1], f.s + parts[i].size[0])]
      })
    }
    assert(fastest < 15, `${o.kind} jumps at ${fastest.toFixed(1)} m/s`)
    assert(reach[0] > from - 0.7 && reach[1] < to + 0.7, `${o.kind} reaches ${reach.map((v) => v.toFixed(1))}, says ${from} to ${to}`)
    // Walk through it on a grid of place and time: hold still, go on, or step sideways. Good things may be touched.
    const DT = 0.25, SIDES = Array.from({ length: 19 }, (_, i) => (i - 9) * 0.45), bad = parts.map((p, i) => [p, i]).filter(([p]) => p.role === 'solid' || p.role === 'splash')
    const free = (p, s, side) => { const g = r.at(s, side); return bad.every(([part, i]) => HEIGHTS.every((h) => gap(part, p[i], g.x, g.y, g.z + h) > BODY)) }
    let longest = 0, blocked = 0
    for (const v of [1.2, 2.4]) for (let t0 = 0; t0 < 24; t0 += 1.1) {
      const begin = from - 1.5, cells = Math.ceil((to - from + 3) / (v * DT)); let ways = SIDES.map((_, i) => [0, i]), n = 0, seen = new Set()
      if (!bad.length) break
      for (; n < cells + 40 && ways.length; n++) {
        if (ways.some(([k]) => k >= cells)) break
        const p = pose(o, t0 + (n + 1) * DT), next = new Map()
        for (const [k, i] of ways) for (const [dk, di] of [[1, 0], [1, 1], [1, -1], [0, 0]]) { const a = k + dk, b = i + di; if (SIDES[b] !== undefined && free(p, begin + a * v * DT, SIDES[b])) next.set(a * 100 + b, [a, b]) }
        ways = [...next.values()]
      }
      if (n === cells + 40 || !ways.length) blocked++; else longest = Math.max(longest, (n - cells) * DT)
    }
    assert.equal(blocked, 0, `${course.id} ${o.kind} at ${o.s} has no safe way`)
    assert(longest <= 2.5, `${o.kind} makes you wait ${longest} s`)
    console.log('ok', course.id.padEnd(8), o.kind.padEnd(8), `at ${o.s} m, fastest ${fastest.toFixed(1)} m/s, longest wait on the safe way ${longest.toFixed(2)} s`)
  }
}
