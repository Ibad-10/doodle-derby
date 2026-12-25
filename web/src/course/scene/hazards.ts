import * as T from 'three'
import type { Kind, Road } from '../course.js'
import { Clay, gold, ink, red, teal, type Model } from './clay'
import { pose } from './pose'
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

export function hazards(r: Road, finish: () => T.MeshPhongMaterial) {
  const group = new T.Group()
  const supports = new Clay()
  const obstacles = r.course.obstacles.map(o => {
    const { kind, s } = o
    const material = finish()
    if (kind === 'lift' || kind === 'beetle') {
      supports.at(r, s)
      const cabin = kind === 'lift'
      const h = cabin ? 6.28 : 4.1
      for (const d of [-1, 1]) {
        const y = d * (r.width / 2 + .48)
        supports.tube(cabin ? ink : '#a94730', [0, y, h / 2 - .24], cabin ? .2 : .63, cabin ? .14 : .46, h + .6)
        supports.box(cabin ? red : gold, [0, y, h], [1.28, 1.34, .32], .15)
        if (!cabin) supports.box(teal, [0, y, h - .42], [1.1, 1.12, .2])
        else supports.box(ink, [d * .28, 0, h], [.056, 17, .056])
      }
    }
    const parts = pose(o, 0).map((_, i) => {
      const k = new Clay()
      models[kind](k, i)
      const mesh = new T.Mesh(k.geometry(), material)
      mesh.receiveShadow = true
      group.add(mesh)
      return mesh
    })
    return { o, parts, material }
  })
  group.add(new T.Mesh(supports.geometry(), finish()))
  function update(time: number, eye: T.Vector3, dir: T.Vector3, contact: Contact) {
    for (const { o, parts, material } of obstacles) {
      const positions = pose(o, time)
      const center = r.at(positions[0].s)
      const depth = (center.x - eye.x) * dir.x - (center.y + eye.z) * dir.z
      // Keep ground paint visible while passing under a wing or a cabin.
      const fade = T.MathUtils.smoothstep(depth, 3.7, 5.3) * (1 - T.MathUtils.smoothstep(depth, 31, 40))
      material.opacity = fade
      if (material.transparent !== (fade < 1)) material.needsUpdate = true
      material.transparent = fade < 1
      material.depthWrite = fade === 1
      if (o.kind === 'lift' || o.kind === 'beetle')
        for (const d of [-1, 1]) contact(o.s, d * (r.width / 2 + .48), 2.7, 2.7)
      for (const [i, mesh] of parts.entries()) {
        mesh.visible = fade > 0
        if (!mesh.visible) continue
        const { s, side, z, roll, tilt } = positions[i]
        const p = r.at(s, side)
        mesh.position.set(p.x, p.y, p.z + z)
        mesh.rotation.set(roll, tilt - Math.atan(p.slope), p.yaw, 'ZYX')
        mesh.castShadow = depth < 16 && fade === 1
        if (o.kind === 'beetle' && i !== 3) continue
        const wide = ['beetle', 'lift', 'logs', 'plough', 'cart'].includes(o.kind)
        contact(s, side, o.kind === 'pots' ? 1.8 : 3.3, wide ? 5.5 : o.kind === 'pots' ? 1.8 : 3.2)
      }
    }
  }
  return { group, update }
}
