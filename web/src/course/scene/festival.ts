import * as T from 'three'
import type { Road } from '../course.js'
import { Clay, cream, gold, half, ink, paint, random, red, teal } from './clay'
import type { Contact } from './hazards'

function paper() {
  return paint(768, 256, c => {
    for (let j = 0; j < 3; j++) {
      c.save()
      c.translate(128 + j * 256, 148)
      c.lineWidth = 7
      c.lineCap = 'round'
      c.strokeStyle = ink
      function oval(x: number, y: number, a: number, b: number, angle: number, color: string) {
        c.beginPath()
        c.ellipse(x, y, a, b, angle, 0, Math.PI * 2)
        c.fillStyle = color
        c.fill()
        c.stroke()
      }
      const fur = ['#ffc64f', '#fcf2df', '#8ee1c0'][j]
      for (const d of [-1, 1]) {
        oval(90 * d, 12, 18, 41, d * .6, fur)
        oval(50 * d, -62, 26, j === 1 ? 73 : 33, d * .32, fur)
      }
      oval(0, 65, 57, 51, -.04, [red, teal, gold][j])
      oval(0, -7, 85, 70, .07, fur)
      for (const d of [-1, 1]) {
        oval(33 * d, -17, 6, 11, .1, ink)
        c.fillStyle = '#ff8875'
        c.fillRect(55 * d - 10, 5, 18, 9)
      }
      oval(0, 2, 8, 4, .04, ink)
      c.beginPath()
      c.arc(0, 7, 18, .19, 3)
      c.stroke()
      c.restore()
    }
  })
}

export function festival(r: Road, snow: boolean, mat: T.Material) {
  const group = new T.Group(), arch = new Clay(), rand = random(44)
  const accent = snow ? red : teal, w = r.width / 2
  arch.at(r, r.length + 6)
  for (const d of [-1, 1]) {
    const y = (w + .26) * d
    arch.tube(accent, [0, y, 2.3], .46, .37, 5.15)
    for (let j = 0; j < 5; j++) arch.tube(cream, [0, y, .65 + j * .88], .48, .48, .28)
    arch.ball(gold, [0, y, 5], [.51, .51, .51])
    for (let i = 0; i < 4; i++) {
      const z = 1.95 + rand() * 2.2
      arch.tube(ink, [i - 3, y + d * 1.34, z / 2], .015, .015, z, undefined, 4)
      arch.ball([gold, red, teal, '#ff7585'][i], [i - 3, y + d * 1.34, z], [.51, .53, .71])
    }
  }
  arch.box(accent, [0, 0, 4.6], [.84, r.width + .47, 1.31], .29)
  for (let j = -10; j < 10; j++) for (let i = 0; i < 2; i++)
    arch.box((j + i) % 2 ? ink : cream, [-.42, (j + .5) * .5, 4.35 + .5 * i], [.062, .5, .5])
  arch.tube(gold, [-.5, 0, 4.65], 1.29, 1.29, .4, [0, half, 0], 24)
  arch.tube('#fa7520', [-.73, 0, 4.65], 1.08, 1.08, .14, [0, half, 0], 24)
  const star = new T.Shape()
  for (let i = 0; i < 10; i++) {
    const a = i * Math.PI / 5, rad = i % 2 ? .5 : .99
    star[i ? 'lineTo' : 'moveTo'](Math.sin(a) * rad, Math.cos(a) * rad)
  }
  arch.add(new T.ExtrudeGeometry(star, { depth: .1, bevelThickness: .04, bevelSize: .034, bevelSegments: 1 }),
    cream, [-.81, 0, 4.65], [half, 0, -half])
  const finish = new T.Mesh(arch.geometry(), mat)
  group.add(finish)

  const print = new T.MeshBasicMaterial({ map: paper(), alphaTest: .4, side: T.DoubleSide, toneMapped: false })
  const crowd = new T.Group()
  const fans = Array.from({ length: 3 }, (_, j) => {
    const g = new T.PlaneGeometry(1, 1)
    const uv = g.attributes.uv
    for (let i = 0; i < 4; i++) uv.setX(i, (j + uv.getX(i)) / 3)
    const mesh = new T.InstancedMesh(g, print, 20)
    mesh.frustumCulled = false
    crowd.add(mesh)
    return mesh
  })
  const dummy = new T.Object3D()
  const people: { p: ReturnType<Road['at']>; size: number; s: number; side: number; sign: number; j: number; phase: number }[] = []
  for (const end of [0, r.length]) for (const sign of [-1, 1]) for (let i = 0; i < 12; i++) {
    const s = end - 3 + i * .86
    const side = sign * (w + .57 + rand() * .74)
    const p = r.at(s, side)
    const size = 1.14 + rand() * .74
    people.push({ p, size, s, side, sign, j: people.length % 3, phase: rand() * 6 })
  }
  group.add(crowd)
  const flakes = new T.InstancedMesh(new T.PlaneGeometry(.14, .26),
    new T.MeshBasicMaterial({ side: T.DoubleSide, toneMapped: false }), 88)
  flakes.frustumCulled = false
  for (let i = 0; i < flakes.count; i++) flakes.setColorAt(i, new T.Color([gold, red, teal, cream][i % 4]))
  group.add(flakes)
  const line = r.at(r.length)
  return { group, update(x: number, time: number, contact: Contact) {
    finish.visible = Math.abs(x - line.x) < 42
    if (finish.visible) for (const d of [-1, 1]) contact(r.length + 6, (w + .26) * d, 2.7, 2.7)
    flakes.visible = Math.abs(x - line.x) < 16
    if (flakes.visible) {
      for (let i = 0; i < flakes.count; i++) {
        const p = r.at(r.length + Math.sin(i * 84) * 2.5, w * Math.sin(i * 42 + time * .47))
        dummy.position.set(p.x, p.y, p.z + 6 - (i * .72 + time * 1.6) % 6)
        dummy.rotation.set(time + i, time * 3 + i, i)
        dummy.scale.setScalar(1)
        dummy.updateMatrix()
        flakes.setMatrixAt(i, dummy.matrix)
      }
      flakes.instanceMatrix.needsUpdate = true
    }
    for (const m of fans) m.count = 0
    for (const { p, size, s, side, sign, j, phase } of people) {
      if (Math.abs(p.x - x) > 32) continue
      contact(s, side, 1.51, 1.08)
      const hop = Math.sin(time * 6 + phase)
      dummy.position.set(p.x, p.y, p.z + size * .5 + .11 * hop)
      dummy.rotation.set(half, .11 * hop, p.yaw - half + sign * .79, 'ZYX')
      dummy.scale.setScalar(size)
      dummy.updateMatrix()
      fans[j].setMatrixAt(fans[j].count++, dummy.matrix)
    }
    for (const m of fans) m.instanceMatrix.needsUpdate = true
  } }
}
