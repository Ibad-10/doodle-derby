import assert from 'node:assert/strict'
import test from 'node:test'
import { GROUND, RIDDLES, worldFor } from '../../shared/worlds.ts'
import { COURSES, road } from '../src/course/course.js'
import { chooseCourse } from '../src/course/heat.ts'
import { mix, REACH } from '../src/course/mix.js'
import { setting } from '../src/camp/replay.ts'

test('grass needs a majority, but even a short jelly patch wins', () => {
  assert.equal(worldFor([['grass', 14], ['mud', 12]]), 'jungle')
  assert.equal(worldFor([['grass', 14], ['mud', 14]]), 'desert')
  assert.equal(worldFor([['grass', 30], ['jelly', 1]]), 'candy')
  assert.equal(worldFor([['ice', 30], ['jelly', 1]]), 'candy')
})

test('camp matches the whole course, not only the first stretch', () => {
  assert.equal(setting({ id: 'garden', track: [['grass', 14], ['mud', 12]] }), 'jungle')
  assert.equal(setting({ id: 'party', track: [['sand', 10], ['jelly', 10]] }), 'candy')
  assert.equal(setting({ id: 'ridge', track: [['sand', 10], ['snow', 12], ['ice', 10]] }), 'snow')
})

for (const [id, surfaces] of Object.entries({ jungle: ['grass', 'mud'], candy: ['jelly', 'sand'] })) {
  test(`${id}: fixed route and 300 safe, repeatable courses`, () => {
    assert.deepEqual(GROUND[id], surfaces)
    assert.equal(new Set(RIDDLES[id]).size, 10)
    assert.equal(chooseCourse(new URLSearchParams({ course: id }), 'desert', undefined, true), COURSES[id])
    const seen = new Set()
    for (let seed = -1; seed < 300; seed++) {
      const c = seed < 0 ? COURSES[id] : mix(id, seed), r = road(c), p = r.points
      const name = `${id} ${seed}`
      if (seed >= 0) {
        assert.deepEqual(chooseCourse(new URLSearchParams({ course: id, seed }), 'mountain'), c, name)
        seen.add(JSON.stringify([c.sections, c.obstacles]))
      }
      assert.equal(c.id, id)
      assert.deepEqual([...new Set(r.surfaces.map(s => s.world))], surfaces)
      assert.ok(r.length >= 84 && r.length <= 110, name)
      assert.ok(new Set(c.obstacles.map(o => o.kind)).size >= 5, name)
      let end = 9
      for (const [i, o] of c.obstacles.entries()) {
        const [a, b] = REACH[o.kind]
        assert.notEqual(o.kind, c.obstacles[i - 1]?.kind, name)
        assert.ok(o.s + a >= end && o.s + b <= r.length - 3, name)
        end = o.s + b + 2
      }
      for (let i = 1; i < p.length; i++) {
        assert.ok(Math.abs(p[i].z - p[i-1].z) < .25 * Math.tan(Math.PI / 18), name)
        assert.ok(Math.abs(p[i].yaw - p[i-1].yaw) <= .25 / (c.width / 2 + 3), name)
      }
      for (let i = 0; i < p.length; i += 8) for (let j = i + 80; j < p.length; j += 8)
        assert.ok(Math.hypot(p[i].x - p[j].x, p[i].y - p[j].y) > c.width + 2, name)
    }
    assert.equal(seen.size, 300)
  })
}
