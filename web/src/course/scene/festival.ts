import * as T from 'three'
import type { Road } from '../course.js'
import { Clay, cream, gold, half, ink, paint, random, red, teal } from './clay'
import type { Contact } from './hazards'
import { busy, verge } from './place'
import type { Level } from './follow'

function paper() {
  return paint(1024, 256, c => {
    for (let j = 0; j < 4; j++) {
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
      const fur = ['#ffc64f', '#fcf2df', '#8ee1c0', '#fc9467'][j]
      for (const d of [-1, 1]) {
        oval(91 * d, d < 0 ? 14 : -9, 18, 44, d * .39, fur)
        oval(50 * d, -62, j === 2 ? 41 : 26, j === 1 ? 73 : 33, d * .32, fur)
        oval(50 * d, -65, 12, j === 1 ? 55 : 18, d * .32, '#ff9a98')
      }
      oval(0, 65, 57, 51, -.04, [red, teal, gold, '#3775dc'][j])
      oval(0, -7, 85, 70, .07, fur)
      if (j === 3) for (const d of [-1, 1]) oval(d * 36, -14, 30, 23, d * -.37, cream)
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

export function spectators(r: Road) {
  const rand = random(164), people = []
  const shortStand = busy(r, r.length - 4)
  for (const sign of [-1, 1]) {
    for (let i = 0; i < 11; i++) for (const row of [0, 1]) {
      const s = r.length - 4.5 + i * 1.05 + .38 * row
      const side = sign * (r.width / 2 + 1.44 + row * 1.31)
      if ((shortStand && s < r.length) || !verge(r, s, side, .96) || busy(r, s)) continue
      people.push({ s, side, sign, p: r.at(s, side), row, size: 1.18 + rand() * .55, phase: rand() * 6 })
    }
    for (let s = -1; s < r.length - 9; s += 1.38) {
      if (s > 4 && (s + 3 * sign + 16) % 14 > 5 || busy(r, s)) continue
      const side = sign * (r.width / 2 + 1.12 + rand() * .38)
      if (verge(r, s, side, .96))
        people.push({ s, side, sign, p: r.at(s, side), row: -1, size: 1.05 + rand() * .63, phase: rand() * 6 })
    }
  }
  return people
}

export function crossing(length: number) {
  let when = Infinity
  return (lead: number, time: number) => {
    if (lead < length - 1 || time < when) when = Infinity
    if (lead >= length && when === Infinity) when = time
    return when === Infinity ? -1 : time - when
  }
}

export function festival(r: Road, snow: boolean, mat: T.Material, level: Level) {
  const group = new T.Group(), arch = new Clay(!level), rand = random(44)
  const stands = new Clay(!level)
  const accent = snow ? red : teal, w = r.width / 2
  arch.at(r, r.length)
  stands.at(r, r.length)
  for (const d of [-1, 1]) {
    const y = (w + .56) * d
    arch.tube(accent, [0, y, 2.3], .46, .37, 5.15)
    for (let j = 0; j < 5; j++) arch.tube(cream, [0, y, .65 + j * .88], .48, .48, .28)
    arch.ball(gold, [0, y, 5], [.51, .51, .51])
    for (let i = 0; i < 4; i++) {
      const z = 1.95 + rand() * 2.2
      arch.tube(ink, [i - 3, y + d * 3.23, z / 2], .015, .015, z, undefined, 4)
      arch.ball([gold, red, teal, '#ff7585'][i], [i - 3, y + d * 3.23, z], [.51, .53, .71])
    }
    for (const row of [0, 1]) {
      const side = d * (w + 1.44 + row * 1.31)
      const trim = busy(r, r.length - 4) ? 4.7 : 0
      stands.box(accent, [1 + trim / 2, side, row * .36], [12.3 - trim, 1.31, .85 + row * .72], .1)
      stands.box(cream, [1 + trim / 2, side, .42 + row * .72], [12.4 - trim, 1.32, .12], .05)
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
  const finish = new T.Mesh(arch.geometry(), mat.clone())
  finish.material.onBeforeCompile = mat.onBeforeCompile
  finish.material.customProgramCacheKey = mat.customProgramCacheKey
  group.add(finish, new T.Mesh(stands.geometry(), mat))

  const print = new T.MeshBasicMaterial({ map: paper(), alphaTest: .4, side: T.DoubleSide, toneMapped: false })
  const people = spectators(r)
  const crowd = new T.Group()
  const fans = Array.from({ length: 4 }, (_, j) => {
    const g = new T.PlaneGeometry(1, 1)
    const uv = g.attributes.uv
    for (let i = 0; i < 4; i++) uv.setX(i, (j + uv.getX(i)) / 4)
    const mesh = new T.InstancedMesh(g, print, Math.ceil(people.length / 4))
    mesh.frustumCulled = false
    crowd.add(mesh)
    return mesh
  })
  const dummy = new T.Object3D()
  const flag = new Clay()
  flag.box(ink, [0, .5, 0], [.034, .87, .034])
  flag.box(red, [.21, .81, 0], [.45, .31, .044])
  flag.box(cream, [.21, .81, 0], [.1, .32, .05])
  const flags = new T.InstancedMesh(flag.geometry(), mat, Math.ceil(people.length / 5))
  flags.frustumCulled = false
  const tape = new Clay()
  tape.box(red, [0, 0, 0], [.043, 1, .23])
  for (const d of [-1, 1]) tape.box(cream, [0, 0, d * .076], [.053, 1, .026])
  const ribbon = new T.InstancedMesh(tape.geometry(), mat, 2)
  ribbon.frustumCulled = false
  group.add(crowd, flags, ribbon)
  const flakes = new T.InstancedMesh(new T.PlaneGeometry(.14, .26),
    new T.MeshBasicMaterial({ side: T.DoubleSide, toneMapped: false }), 88)
  flakes.frustumCulled = false
  for (let i = 0; i < flakes.count; i++) flakes.setColorAt(i, new T.Color([gold, red, teal, cream][i % 4]))
  group.add(flakes)
  const line = r.at(r.length)
  let last = 0, shout = -Infinity
  return { group, update(lead: number, time: number, contact: Contact, age: number, cheer: number, still: boolean, view: number) {
    if (cheer > last) shout = time
    last = cheer
    const noise = !still && (time >= shout && time - shout < 1.35 || age >= 0 && age < 2.4)
    const opacity = T.MathUtils.smoothstep(r.length - view, .8, 4)
    finish.visible = r.length - view < (level ? 45 : 29) && opacity > 0
    finish.material.opacity = opacity
    if (finish.material.transparent !== (opacity < 1)) finish.material.needsUpdate = true
    finish.material.transparent = opacity < 1
    finish.material.depthWrite = opacity === 1
    ribbon.visible = finish.visible && (age < 0 || !still && age < .47)
    if (ribbon.visible) {
      const snap = T.MathUtils.smoothstep(age, 0, .47), length = (w + .56) * (1 - snap)
      for (const d of [-1, 1]) {
        const p = r.at(r.length + Math.sin(snap * Math.PI) * .69, d * (w + .56 - length / 2))
        dummy.position.set(p.x, p.y, p.z + .76 + snap * .41)
        dummy.rotation.set(d * snap * .41, 0, line.yaw + d * snap * .78, 'ZYX')
        dummy.scale.set(1, length, 1)
        dummy.updateMatrix()
        ribbon.setMatrixAt(d < 0 ? 0 : 1, dummy.matrix)
      }
      ribbon.instanceMatrix.needsUpdate = true
    }
    flakes.visible = !still && age >= 0 && age < 2
    if (flakes.visible) {
      for (let i = 0; i < flakes.count; i++) {
        const p = r.at(r.length + age * (2.8 + Math.sin(i * 84) * 2), (i % 2 ? 1 : -1) * (w - (1 - Math.exp(-3 * age)) * (5 + Math.sin(i) * 4)))
        dummy.position.set(p.x, p.y, p.z + .95 + (5.3 + 3.2 * Math.sin(i * 23)) * age - 4.6 * age * age)
        dummy.rotation.set(age * 6 + i, age * 11 + i, i)
        dummy.scale.setScalar(Math.min(1, (2 - age) * 3))
        dummy.updateMatrix()
        flakes.setMatrixAt(i, dummy.matrix)
      }
      flakes.instanceMatrix.needsUpdate = true
    }
    flags.count = 0
    for (const m of fans) m.count = 0
    for (const [i, { p, size, s, side, sign, row, phase }] of people.entries()) {
      if (Math.abs(s - view) > 29) continue
      if (row < 0) contact(s, side, 1.51, 1.08)
      const wave = still ? 0 : Math.sin(time * (noise ? 11 : 5) + phase)
      const hop = Math.max(0, wave) * (noise ? .65 : Math.abs(s - lead) < 6 ? .21 : 0)
      const yaw = p.yaw + sign * T.MathUtils.clamp(Math.atan2(lead - s, Math.abs(side)), -1.1, .6)
      dummy.position.set(p.x, p.y, p.z + size * .49 + hop + (row < 0 ? -.05 : .48 + row * .72))
      dummy.rotation.set(half, .14 * wave, yaw + (sign < 0 ? Math.PI : 0), 'ZYX')
      dummy.scale.setScalar(size)
      dummy.updateMatrix()
      const j = i % 4
      fans[j].setMatrixAt(fans[j].count++, dummy.matrix)
      if (i % 5 === 0) {
        dummy.translateX(size * .34)
        dummy.rotateZ(.43 * wave)
        dummy.updateMatrix()
        flags.setMatrixAt(flags.count++, dummy.matrix)
      }
    }
    flags.instanceMatrix.needsUpdate = true
    for (const m of fans) m.instanceMatrix.needsUpdate = true
  } }
}
