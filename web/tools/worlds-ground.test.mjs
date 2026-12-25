import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { registerHooks } from 'node:module'
import test from 'node:test'
import * as T from 'three'
import { COURSES, road } from '../src/course/course.js'

registerHooks({ resolve(id, context, next) {
  if (context.parentURL?.includes('/course/scene/') && /^\.\/\w+$/.test(id)) id += '.ts'
  return next(id, context)
} })
const scene = name => import(`../src/course/scene/${name}.ts`)
const asset = path => readFile(new URL(`../public/assets/${path}`, import.meta.url))

test('each world has 512px packed detail and two normal maps inside 600 KB', async () => {
  for (const [id, a, b] of [['desert','sand','mud'], ['mountain','snow','ice']]) {
    let bytes = 0
    for (const name of [id, a, b]) {
      const data = await asset(`ground/${name}.webp`)
      assert.equal(data.toString('ascii', 12, 16), 'VP8 ')
      assert.equal(data.readUInt16LE(26), 512)
      assert.equal(data.readUInt16LE(28), 512)
      bytes += data.length
    }
    console.log(`${id} maps ${bytes} bytes`)
    assert.ok(bytes + (await asset('ground/verge.glb')).length <= 600000)
  }
})

test('raised drifts and ruts stay within 4 cm on bends and run-out at both levels', async () => {
  const { deckGeometry } = await scene('road')
  for (const course of Object.values(COURSES)) for (const low of [true, false]) {
    const r = road(course)
    const { position, lane } = deckGeometry(r, low).attributes
    let min = 0, max = 0
    for (let i = 0; i < position.count; i++) {
      const h = position.getZ(i) - r.at(lane.getX(i)).z
      assert.ok(Math.abs(h) <= .04)
      min = Math.min(min, h)
      max = Math.max(max, h)
    }
    assert.ok(min < -.006 && max > .009)
  }
})

test('boot cuff follows the foot and spring; snow only curls on the working stroke', async () => {
  const { rig } = await scene('rig')
  const data = await asset('toys/course.glb')
  const { decode } = await scene('models')
  const extra = await asset('ground/verge.glb')
  const library = { ...await decode(data.buffer.slice(data.byteOffset, data.byteOffset + data.length)),
    ...await decode(extra.buffer.slice(extra.byteOffset, extra.byteOffset + extra.length)) }
  const r = road({ ...COURSES.mountain, sections: [[80,0,0,'snow']], obstacles: [{kind:'boots',s:20},{kind:'plough',s:48}] })
  for (const level of [0,2]) {
    const toys = rig(r, () => new T.MeshPhongMaterial(), level, library)
    function step(t, still = false) {
      toys.update(t, new T.Vector3(), new T.Vector3(1,0,0), () => {}, undefined, still, true)
    }
    const [boots, plough] = toys.group.children
    for (const t of [0,.95,1.53]) {
      step(t)
      const leg = boots.getObjectByName('Leg'), spring = boots.getObjectByName('Spring')
      assert.equal(leg?.count, 4)
      leg.geometry.computeBoundingBox()
      assert.ok(leg.geometry.boundingBox.max.z > 1.25)
      for (let i = 0; i < 4; i++) {
        const m = new T.Matrix4(), n = new T.Matrix4()
        leg.getMatrixAt(i, m)
        spring.getMatrixAt(i, n)
        const anchor = new T.Vector3().setFromMatrixPosition(n).applyMatrix4(m.invert())
        assert.ok(Math.abs(anchor.z - leg.geometry.boundingBox.max.z) < .04)
      }
    }
    step(2.16)
    const spray = plough.getObjectByName('Curl')
    assert.ok(spray?.count > 0)
    step(2.16, true)
    assert.equal(spray.count, 0)
    step(3.12)
    assert.equal(spray.count, 0)
  }
})
