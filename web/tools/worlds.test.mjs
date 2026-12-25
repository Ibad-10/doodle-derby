import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { registerHooks } from 'node:module'
import test from 'node:test'
import * as T from 'three'
import { COURSES, gap, pose, road } from '../src/course/course.js'
import { mix } from '../src/course/mix.js'

registerHooks({ resolve(id, context, next) {
  if (context.parentURL?.includes('/course/scene/') && /^\.\/\w+$/.test(id)) id += '.ts'
  return next(id, context)
} })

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

test('every toy follows the physics, fills its part and stays within 10 cm', async () => {
  const { hazards } = await import('../src/course/scene/hazards.ts')
  const failures = new Set()
  for (const level of [0, 2]) for (const c of Object.values(COURSES)) {
    const r = road(c), toys = hazards(r, () => new T.MeshPhongMaterial(), level)
    for (const o of r.obstacles) for (const t of [-.2, 0, .9, 2.35, 4.7, 6.1]) {
      const p = r.at(o.s - 9)
      toys.update(t, new T.Vector3(p.x, 4, -p.y), new T.Vector3(Math.cos(p.yaw), 0, -Math.sin(p.yaw)), () => {})
      const matrices = []
      toys.group.traverse(m => {
        if (!m.isInstancedMesh) return
        for (let i = 0; i < m.instanceMatrix.count; i++) {
          const matrix = new T.Matrix4()
          m.getMatrixAt(i, matrix)
          matrices.push({ matrix, geometry: m.geometry, active: i < m.count, names: m.name.split(' ') })
        }
      })
      for (const [i, now] of pose(o, t).entries()) {
        const part = o.parts[i], [w, x, y, z] = now.quaternion
        const expected = new T.Matrix4().makeRotationFromQuaternion(new T.Quaternion(x, y, z, w)).setPosition(...now.position)
        const found = matrices.find(m => m.names.includes(part.name) &&
          m.matrix.elements.every((v, j) => Math.abs(v - expected.elements[j]) < .00001))
        if (!found) { failures.add(`${part.name}: pose`); continue }
        if (!found.active && !(part.role === 'splash' && now.position[2] - r.at(o.s).z > 4.19))
          failures.add(`${part.name}: missing`)
        const pos = found.geometry.attributes.position, point = new T.Vector3()
        const bounds = new T.Box3()
        for (let j = 0; j < pos.count; j++) {
          point.fromBufferAttribute(pos, j)
          bounds.expandByPoint(point)
          point.applyMatrix4(found.matrix)
          if (part.role !== 'show' && gap(part, now, ...point) > .10001) failures.add(`${part.name}: protrudes`)
        }
        const [a, b] = part.size
        const half = part.shape === 'box' ? part.size : [a, a, part.shape === 'capsule' ? b + a : b ?? a]
        half.forEach((v, axis) => {
          if (bounds.min.getComponent(axis) > .1 - v || bounds.max.getComponent(axis) < v - .1)
            failures.add(`${part.name}: short on ${axis}`)
        })
      }
    }
  }
  assert.deepEqual([...failures], [])
})

test('road and run-out clear of land and fans on 40 seeds per world', async () => {
  const { land } = await import('../src/course/scene/land.ts')
  const { spectators } = await import('../src/course/scene/festival.ts')
  const { decode } = await import('../src/course/scene/models.ts')
  const data = await readFile(new URL('../public/assets/ground/verge.glb', import.meta.url))
  const library = await decode(data.buffer.slice(data.byteOffset, data.byteOffset + data.length))
  const kits = { jungle: (await import('../src/course/scene/jungle.ts')).models, candy: (await import('../src/course/scene/candy.ts')).models }
  for (const id of Object.keys(COURSES)) for (let seed = 1; seed <= 40; seed++) {
    const r = road(mix(id, seed)), hills = land(r, id === 'mountain', 2, new T.MeshBasicMaterial(), kits[id] ?? library)
    assert.ok(hills.group.children.some(m => m.isInstancedMesh && m.count), 'no roadside instances')
    const ray = new T.Raycaster(new T.Vector3(), new T.Vector3(0, 0, -1))
    const samples = Array.from({ length: (r.length + 28) * 2 + 1 }, (_, i) => r.at(i / 2 - 14))
    function clear(x, y, radius) {
      for (const p of samples) {
        if (Math.abs(x - p.x) > 6 + radius) continue
        assert.ok((x - p.x) ** 2 + (y - p.y) ** 2 >= (4.95 + radius) ** 2, `${id} ${seed}: ${x},${y}`)
      }
    }
    for (const m of hills.group.children) {
      if (m === hills.floor) continue
      const pos = m.geometry.attributes.position
      const matrix = new T.Matrix4(), v = new T.Vector3()
      for (let i = 0; i < (m.isInstancedMesh ? m.count : 1); i++) {
        if (m.isInstancedMesh) m.getMatrixAt(i, matrix)
        for (let j = 0; j < pos.count; j += 5) {
          v.fromBufferAttribute(pos, j).applyMatrix4(matrix)
          clear(v.x, v.y, 0)
        }
      }
    }
    for (const fan of spectators(r)) {
      clear(fan.p.x, fan.p.y, fan.size * .55)
      assert.ok(Math.abs(fan.p.z - r.at(fan.s).z) < .01)
      ray.ray.origin.set(fan.p.x, fan.p.y, fan.p.z + 1)
      const ground = ray.intersectObject(hills.floor)[0]
      assert.ok(ground && Math.abs(ground.distance - 1.05) < .05, `${id} ${seed} unsupported verge`)
    }
  }
})

test('world positions recover progress on bends and beyond the line', async () => {
  const { locate } = await import('../src/course/scene/place.ts')
  const r = road(mix('desert', 16479))
  for (const s of [4, 48, r.length - .25, r.length, r.length + 5]) {
    const p = r.at(s, 3.6)
    assert.ok(Math.abs(locate(r, p.x, p.y).s - s) < .01)
  }
})

test('only the first crossing breaks the ribbon; a rewind arms it again', async () => {
  const { crossing } = await import('../src/course/scene/festival.ts')
  const tick = crossing(94)
  assert.equal(tick(93.99, 12), -1)
  assert.equal(tick(94, 13), 0)
  assert.equal(tick(95, 14), 1)
  assert.equal(tick(94, 16), 3)
  assert.equal(tick(0, 0), -1)
  assert.equal(tick(94.3, 2), 0)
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
