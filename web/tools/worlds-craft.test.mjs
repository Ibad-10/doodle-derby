import assert from 'node:assert/strict'
import { readFile, readdir, stat } from 'node:fs/promises'
import { registerHooks } from 'node:module'
import test from 'node:test'
import * as T from 'three'
import { MeshBVH } from 'three-mesh-bvh/src/index.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { COURSES, PARTS, gap, pose, road } from '../src/course/course.js'
import { mix } from '../src/course/mix.js'

registerHooks({ resolve(id, context, next) {
  if (context.parentURL?.includes('/course/scene/') && /^\.\/\w+$/.test(id)) id += '.ts'
  return next(id, context)
} })
const scene = name => import(`../src/course/scene/${name}.ts`)
const assets = new URL('../public/assets/toys/', import.meta.url)
const finish = () => new T.MeshPhongMaterial({ vertexColors: true })
const kits = {}
let library
test('the complete toy library fits in 1.5 MB and has articulated models', async () => {
  const files = await readdir(assets)
  assert.ok(files.includes('course.glb'), 'missing course.glb')
  let bytes = 0
  for (const f of files) bytes += (await stat(new URL(f, assets))).size
  const verge = await readFile(new URL('../ground/verge.glb', assets))
  bytes += verge.length
  assert.ok(bytes < 1500000, `${bytes} bytes`)
  const data = await readFile(new URL('course.glb', assets))
  library = await (await scene('models')).decode(data.buffer.slice(data.byteOffset, data.byteOffset + data.length))
  const additions = await (await scene('models')).decode(verge.buffer.slice(verge.byteOffset, verge.byteOffset + verge.length))
  assert.deepEqual(Object.keys(additions).filter(name => library[name]).sort(), ['Blade','BladeLow','Boot','BootLow'])
  Object.assign(library, additions)
  for (const id of ['jungle', 'candy']) {
    kits[id] = { ...library, ...(await scene(id)).models }
    const parts = id === 'jungle' ? ['Shell', 'Head', 'Wing'] : ['Pail']
    for (const name of ['Tree', 'Border', 'Hill', 'Rock', 'Log', 'Pot', 'Jet', ...parts]) {
      assert.ok(kits[id][name]?.attributes.color && kits[id][name] !== library[name], `${id}: ${name}`)
    }
  }
  for (const name of ['Wheel', 'Sail', 'Pail', 'Collar', 'Spring', 'Wing', 'Rabbit', 'Bear', 'Frog', 'Leg', 'Motor', 'Beacon', 'Curl']) {
    assert.ok(library[name]?.attributes.color, name)
  }
  console.log(`${bytes} bytes`)
})

test('paint on one racer does not stain a shared material, and washes off', async () => {
  const { painted } = await scene('paint')
  const original = finish(), racer = new T.Mesh(new T.BoxGeometry(), original)
  original.color.set('orange')
  painted(racer, 2, 1)
  assert.notEqual(racer.material, original)
  assert.ok(racer.children.some(m => m.isInstancedMesh && m.count > 0))
  painted(racer, 2, 0)
  assert.equal(racer.material, original)
  assert.equal(original.color.getHexString(), 'ffa500')
  assert.equal(racer.children.length, 0)
})

function instances(group) {
  const parts = []
  for (const mesh of group.children) {
    for (let j = 0; j < mesh.count; j++) {
      const m = new T.Matrix4()
      mesh.getMatrixAt(j, m)
      const g = mesh.geometry
      if (!g.boundingBox) g.computeBoundingBox()
      parts.push({ name: mesh.name, i: mesh.userData.parts[j], m, g, box: g.boundingBox.clone().applyMatrix4(m) })
    }
  }
  return parts
}

test('loaded toys fit physics including wheels, moving cloth, boots and opened wings', async () => {
  const { rig } = await scene('rig')
  const failures = new Set()
  for (const [id, models] of Object.entries({ desert: library, ...kits }))
  for (const level of [0, 2]) for (const kind of id === 'desert' ? Object.keys(PARTS) : new Set(COURSES[id].obstacles.map(o => o.kind))) {
    const r = road({ ...COURSES[id], sections: [[40, 0, 0, COURSES[id].sections[0][3]]], obstacles: [{ kind, s: 20 }] })
    const o = r.obstacles[0], toys = rig(r, finish, level, models)
    for (let frame = -1; frame <= 96; frame++) {
      const time = frame / 12
      toys.update(time, new T.Vector3(11, 4, 0), new T.Vector3(1, 0, 0), () => {}, undefined, false, true)
      const parts = instances(toys.group.children[0])
      for (const [i, now] of pose(o, time).entries()) {
        const part = o.parts[i], [w, x, y, z] = now.quaternion
        if (part.role === 'show') continue
        const inverse = new T.Matrix4().makeRotationFromQuaternion(new T.Quaternion(x, y, z, w)).setPosition(...now.position).invert()
        const bounds = new T.Box3(), v = new T.Vector3()
        for (const { g, m, name, i: owner } of parts) if (i === owner) {
          const pos = g.attributes.position
          for (let j = 0; j < pos.count; j++) {
            v.fromBufferAttribute(pos, j).applyMatrix4(m)
            if (gap(part, now, ...v) > .10001) failures.add(`${name} protrudes`)
            bounds.expandByPoint(v.applyMatrix4(inverse))
          }
        }
        // A splash changes volume as it leaves the lip and soaks in.
        if (part.role === 'splash') {
          if (now.position[2] >= -1.05 && now.position[2] < 4.1 && bounds.isEmpty()) failures.add('missing paint')
          continue
        }
        const [a, b] = part.size
        const half = part.shape === 'box' ? part.size : [a, a, part.shape === 'capsule' ? b + a : b ?? a]
        half.forEach((h, axis) => {
          if (bounds.min.getComponent(axis) > .10001 - h || bounds.max.getComponent(axis) < h - .10001)
            failures.add(`${kind} short on ${axis}`)
        })
      }
    }
  }
  assert.deepEqual([...failures], [])
})

test('wheel turns by signed travel / radius; parked wheels stay still', async () => {
  const { rig } = await scene('rig')
  const r = road({ ...COURSES.desert, sections: [[40, 0, 0, 'sand']], obstacles: [{ kind: 'cart', s: 20 }] })
  const toys = rig(r, finish, 2, library)
  function wheel(t) {
    toys.update(t, new T.Vector3(11, 4, 0), new T.Vector3(1, 0, 0), () => {})
    return instances(toys.group.children[0]).find(p => p.name === 'Wheel')
  }
  const start = wheel(0), moved = wheel(2)
  assert.deepEqual(start.m.elements, wheel(1).m.elements)
  const radius = start.g.boundingBox.max.z
  const turn = -(moved.m.elements[13] - start.m.elements[13]) / radius
  const delta = moved.m.clone().multiply(start.m.clone().invert())
  assert.ok(Math.abs(delta.elements[6] - Math.sin(turn)) < .001)
  assert.ok(Math.abs(delta.elements[5] - Math.cos(turn)) < .001)
})

function intersects(a, b) {
  if (!a.box.intersectsBox(b.box)) return false
  for (const { g } of [a, b]) g.boundsTree ??= new MeshBVH(g)
  // Query the large static tree with the small moving box, not vice versa.
  return b.g.boundsTree.intersectsGeometry(a.g, b.m.clone().invert().multiply(a.m))
}

test('12 seconds of moving meshes clear scenery and other mechanisms on 20 seeds per world', async () => {
  const { rig } = await scene('rig'), { edging } = await scene('road')
  const { land } = await scene('land'), { spectators, seating } = await scene('festival')
  const failures = new Map(), kinds = new Set()
  for (const id in COURSES) for (let seed = 1; seed <= 20; seed++) {
    const r = road(mix(id, seed)), snow = id === 'mountain'
    const models = kits[id] ?? library
    const toys = rig(r, finish, 2, models)
    const hills = land(r, snow, 2, finish(), models)
    const people = spectators(r)
    for (const [j, a] of people.entries()) for (const b of people.slice(j + 1))
      assert.ok(Math.hypot(a.p.x - b.p.x, a.p.y - b.p.y) >= .45 * (a.size + b.size), `seats ${id} ${seed}`)
    // Bake every instance into road space, including those outside the camera.
    const fixed = [edging(r, snow, false), seating(r, snow, 2)]
    for (const mesh of hills.group.children) {
      if (mesh === hills.floor) continue
      if (!mesh.isInstancedMesh) fixed.push(mesh.geometry)
      else for (let i = 0; i < mesh.count; i++) {
        const m = new T.Matrix4()
        mesh.getMatrixAt(i, m)
        fixed.push(mesh.geometry.clone().applyMatrix4(m))
      }
    }
    const g = mergeGeometries(fixed.filter(g => g.index.count).map(g =>
      new T.BufferGeometry().setIndex(g.index).setAttribute('position', g.attributes.position)))
    g.computeBoundingBox()
    const scenery = { g, m: new T.Matrix4(), box: g.boundingBox, name: 'scenery' }
    for (let frame = 0; frame <= 240; frame++) {
      const t = frame / 20, others = [scenery]
      // Pose all groups, including those outside the player's view.
      toys.update(t, new T.Vector3(), new T.Vector3(1, 0, 0), () => {}, undefined, false, true)
      for (const [index, group] of toys.group.children.entries()) {
        const obstacle = r.obstacles[index], kind = obstacle.kind
        kinds.add(kind)
        for (const a of instances(group)) {
          if (a.name === 'Log') {
            const now = pose(obstacle, t)[a.i], [w,x,y,z] = now.quaternion
            const local = new T.Matrix4().makeRotationFromQuaternion(new T.Quaternion(x,y,z,w)).setPosition(...now.position).invert().multiply(a.m)
            const pos = a.g.attributes.position, v = new T.Vector3()
            let min = Infinity, max = -Infinity, protrusion = 0
            for (let k = 0; k < pos.count; k++) {
              v.fromBufferAttribute(pos,k).applyMatrix4(local)
              min = Math.min(min, v.z)
              max = Math.max(max, v.z)
              protrusion = Math.max(protrusion, Math.hypot(v.x, v.y, Math.max(0, Math.abs(v.z)-.9))-.4)
            }
            if (min > -1.19999 || max < 1.19999 || protrusion > .10001)
              failures.set('curved log fit', `${id} ${seed} ${t}: ${min} to ${max}, protrusion ${protrusion}`)
          }
          a.group = group
          for (const b of others) {
            if (a.group === b.group && joined(kind, a, b)) continue
            const key = `${a.name}/${b.name}`
            if (!failures.has(key) && intersects(a, b)) failures.set(key, `${id} ${seed} ${kind} ${t}s`)
          }
          others.push(a)
        }
      }
    }
  }
  assert.equal(kinds.size, 12)
  assert.deepEqual([...failures], [])
})

// Each numbered assembly has bonded detail, an axle, a pivot or a liquid surface.
// Negative ids group the hardware with its moving part, not with neighbouring units.
function joined(kind, a, b) {
  if (a.name === 'Rail' || b.name === 'Rail') {
    const other = a.name === 'Rail' ? b.name : a.name
    return ['Hook', 'Spring', 'Rope', 'Cabin'].includes(other)
  }
  if (kind === 'beetle') return a.name !== 'Wing' || b.name !== 'Wing'
  if (kind === 'lift') return [a.name, b.name].includes('Strap')
  const unit = i => i < 0 ? -1 - i : kind === 'buckets' ? i % 4 : kind === 'logs' ? i % 3 : i
  if (unit(a.i) !== unit(b.i)) return false
  if (kind === 'plough' && [a.name, b.name].sort().join() === 'Blade,Post') return false
  return true
}
