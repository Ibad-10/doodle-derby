import assert from 'node:assert/strict'
import test from 'node:test'
import { COURSES, road } from '../src/course/course.js'

test('follow camera uses deck height, not world zero, and follows the bend', async () => {
  const { follow } = await import('../src/course/scene/follow.ts')
  const r = road(COURSES.desert)
  const start = follow(r, 0, true)
  assert.ok(start.eye[0] === -5.4 && start.eye[1] === 4.15 && start.eye[2] === 0)
  assert.equal(start.target[0], 5)
  assert.equal(start.fov, 65)
  const crest = follow(r, 34, false)
  assert.equal(crest.fov, 60)
  assert.ok(Math.abs(crest.eye[1] - 5.35) < 1e-6)
  assert.ok(crest.target[2] > crest.eye[2])
})

test('all moving parts are repeatable, finite and keep their identity across a cycle', async () => {
  const { pose } = await import('../src/course/scene/pose.ts')
  for (const c of Object.values(COURSES)) for (const o of c.obstacles) {
    const first = pose(o, 0)
    assert.ok(first.length, o.kind)
    const samples = Array.from({ length: 121 }, (_, i) => pose(o, i / 10))
    for (const parts of samples) {
      assert.equal(parts.length, first.length)
      for (const p of parts) assert.ok([p.s, p.side, p.z, p.roll, p.tilt].every(Number.isFinite))
    }
    assert.deepEqual(pose(o, 0), first)
    assert.notDeepEqual(samples[7], first)
    if (o.kind === 'snowball') assert.ok(samples.some(([p]) => p.s > o.s))
  }
})

test('a stutter is ignored, sustained slow frames step down, recovery cannot oscillate', async () => {
  const { pace } = await import('../src/course/scene/follow.ts')
  const frame = pace()
  let level = 2
  function run(n, ms) {
    for (let i = 0; i < n; i++) level = frame(ms, level)
    return level
  }
  run(50, 16)
  run(1, 150)
  assert.equal(run(60, 16), 2)
  assert.equal(run(200, 32), 0)
  assert.equal(run(800, 16), 1)
  assert.equal(run(180, 32), 0)
  assert.equal(run(800, 16), 0)
})
