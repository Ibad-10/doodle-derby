import * as T from 'three'
import { PARTS, pose, type Kind, type Road } from '../course.js'
import { Clay, cream, gold, ink, red, type Model } from './clay'
import type { Level } from './follow'
import { locate } from './place'
import { pots } from './pots'
import { cart } from './cart'
import { boulder } from './boulder'
import { geyser } from './geyser'
import { beetle } from './beetle'
import { buckets } from './buckets'
import { boots } from './boots'
import { logs } from './logs'
import { lift } from './lift'
import { zipper } from './zipper'
import { plough } from './plough'
import { snowball } from './snowball'

const models: Record<Kind, Model> = { pots, cart, boulder, geyser, beetle, buckets, boots, logs, lift, zipper, plough, snowball }
export type Contact = (s: number, side: number, length: number, width: number) => void

export function hazards(r: Road, finish: () => T.MeshPhongMaterial, level: Level) {
  const group = new T.Group()
  const supports = new Clay(!level)
  const matrix = new T.Matrix4(), rotation = new T.Quaternion()
  const warning = new Clay()
  for (const d of [-1, 1]) {
    warning.box(ink, [0, 0, 0], [.98, .22, .014], 0, [0, 0, d * .78])
    warning.box(cream, [0, 0, .01], [.84, .115, .016], 0, [0, 0, d * .78])
  }
  const marks = new T.InstancedMesh(warning.geometry(), finish(), r.obstacles.length * 4)
  marks.frustumCulled = false
  group.add(marks)
  const obstacles = r.obstacles.map(o => {
    const { kind, s } = o
    const offset = o.side ?? 0
    if (kind === 'lift' || kind === 'logs' || kind === 'buckets') {
      const h = kind === 'lift' ? 6.27 : kind === 'logs' ? 5.6 : 4.2
      const span = kind === 'lift' ? 9.2 : r.width / 2 + .5
      for (const ds of kind === 'logs' ? [-2.6, 0, 2.6] : [0]) {
        supports.at(r, s + ds, offset)
        supports.box(ink, [0, 0, h], [.108, span * 2, .108])
        for (const d of [-1, 1]) {
          const y = d * span
          supports.tube(ink, [0, y, h / 2 - .3], .135, .105, h + .6, undefined, 6)
          supports.box(red, [0, y, h], [.48, .47, .26], .1)
        }
      }
    }
    if (kind === 'plough') for (const d of [1, -1]) {
      supports.at(r, s + (d < 0 ? 3.2 : 0), offset + d * 5.2)
      supports.tube(ink, [0, 0, 1.7], .17, .16, 3.94)
      supports.ball(gold, [0, 0, 3.67], [.21, .21, .21])
    }
    // Repeated bodies share one draw; boots and jaws come in left/right pairs.
    const batches = new Map<string, number[]>()
    PARTS[kind].forEach((part, i) => {
      const key = kind === 'zipper' || kind === 'boots' ? String(i % 2) : part.name.replace(/\d+$/, '')
      if (!batches.has(key)) batches.set(key, [])
      batches.get(key)!.push(i)
    })
    const parts = Array.from(batches.values(), ids => {
      const k = new Clay(!level)
      models[kind](k, ids[0])
      const mesh = new T.InstancedMesh(k.geometry(), finish(), ids.length)
      mesh.name = ids.map(i => o.parts[i].name).join(' ')
      mesh.frustumCulled = false
      mesh.receiveShadow = true
      group.add(mesh)
      // Only the six feet get a short alternating stride. The back stays rigid.
      const feet: { i: number; z: number; phase: number }[] = []
      if (kind === 'beetle' && !ids[0]) {
        const pos = mesh.geometry.attributes.position
        for (let i = 0; i < pos.count; i++) {
          const y = pos.getY(i), x = pos.getX(i)
          if (Math.abs(y) > .88 && pos.getZ(i) < -.04 && Math.abs(x) < .94)
            feet.push({ i, z: pos.getZ(i), phase: Math.sign(y) * (Math.abs(x) < .34 ? 1 : -1) })
        }
      }
      return { mesh, ids, feet }
    })
    return { o, parts, down: o.parts.map(() => false) }
  })
  if (supports.indices.length) group.add(new T.Mesh(supports.geometry(), finish()))
  function update(time: number, eye: T.Vector3, dir: T.Vector3, contact: Contact, impact?: (s: number, side: number) => void,
    runner = -Infinity, speed = 2.5) {
    const far = level ? 33 : 23
    marks.count = 0
    for (const { o, parts, down } of obstacles) {
      const positions = pose(o, time)
      // Mark only low, harmful parts at estimated arrival. Keep the launch lane clear.
      const eta = (o.s - runner) / speed
      if (eta > .2 && eta <= 2.5 && o.parts[0].role !== 'launch') {
        for (const [i, { position: [x, y, z] }] of pose(o, time + eta).entries()) {
          const part = o.parts[i]
          if (part.role === 'show') continue
          const { s, side } = locate(r, x, y), p = r.at(s, side)
          if (Math.abs(side) > r.width / 2 || z - p.z > 1.85 || z < p.z - .9) continue
          matrix.makeRotationFromEuler(new T.Euler(0, -Math.atan(p.slope), p.yaw, 'ZYX'))
          marks.setMatrixAt(marks.count++, matrix.setPosition(x, y, p.z + .052))
        }
      }
      for (const { mesh, ids, feet } of parts) {
        let depth = -Infinity
        mesh.count = 0
        let parked = ids.length
        for (const i of ids) {
          const { position, quaternion } = positions[i]
          const [x, y, z] = position, [w, a, b, c] = quaternion
          matrix.makeRotationFromQuaternion(rotation.set(a, b, c, w)).setPosition(x, y, z)
          const part = o.parts[i]
          // The water body resets inside the pail between pours. Don't draw a
          // second cylinder through the pail while the simulation holds it there.
          if (part.role === 'splash' && z >= r.at(o.s).z + 4.199) {
            mesh.setMatrixAt(--parked, matrix)
            down[i] = false
            continue
          }
          mesh.setMatrixAt(mesh.count++, matrix)
          const forward = (x - eye.x) * dir.x - (y + eye.z) * dir.z
          if (Math.hypot(x - eye.x, y + eye.z) > far + 4 || forward < 2) continue
          depth = Math.max(depth, forward)
          if (part.role === 'show') continue
          const { s, side } = locate(r, x, y)
          const height = z - r.at(s).z
          if (o.kind === 'boots' || o.kind === 'pots' || o.kind === 'plough' || part.role === 'splash') {
            const landed = height < (part.role === 'splash' ? 1.24 : .54)
            if (landed && !down[i]) impact?.(s, side)
            down[i] = landed
          }
          if (part.role === 'splash' && (height > 4.19 || height < -1.2)) continue
          const [l, width] = part.size
          contact(s, side, part.shape === 'capsule' ? 3.3 : 3 * l, 3 * (part.shape === 'box' ? width : l))
        }
        mesh.instanceMatrix.needsUpdate = true
        const fade = T.MathUtils.smoothstep(depth, 2, 5) * (1 - T.MathUtils.smoothstep(depth, far, far + 4))
        mesh.visible = fade > 0 && mesh.count > 0
        if (feet.length && mesh.visible) {
          const pos = mesh.geometry.attributes.position
          for (const f of feet) pos.setZ(f.i, f.z + .103 * Math.max(0, f.phase * Math.sin(time * 11)))
          pos.needsUpdate = true
        }
        mesh.castShadow = level > 0 && depth < 14 && fade === 1 && o.parts[ids[0]].role !== 'show'
        const material = mesh.material
        material.opacity = fade
        if (material.transparent !== (fade < 1)) material.needsUpdate = true
        material.transparent = fade < 1
        material.depthWrite = fade === 1
      }
    }
    marks.instanceMatrix.needsUpdate = true
  }
  return { group, update }
}
