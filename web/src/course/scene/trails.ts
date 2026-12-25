import * as T from 'three'
import type { Road } from '../course.js'
import { Clay, half, paint, random } from './clay'
import type { Level } from './follow'
import { busy, flagSites, locate } from './place'
import { relief } from './road'

export type Runner = { s?: number; side?: number; x?: number; y?: number }

export function trails(r: Road, snow: boolean, quality: Level, mat: T.Material) {
  const jungle = r.course.id === 'jungle', candy = r.course.id === 'candy', desert = r.course.id === 'desert'
  const group = new T.Group(), dummy = new T.Object3D(), rand = random(99)
  const flags = flagSites(r, !quality)
  const shadow = paint(64, 64, c => {
    const gradient = c.createRadialGradient(32, 32, 0, 32, 32, 32)
    gradient.addColorStop(0, '#ffffffb0')
    gradient.addColorStop(.5, '#ffffff68')
    gradient.addColorStop(1, '#ffffff00')
    c.fillStyle = gradient
    c.fillRect(0, 0, 64, 64)
  })
  const blobs = new T.InstancedMesh(new T.PlaneGeometry(), new T.MeshBasicMaterial({
    map: shadow, transparent: true, depthWrite: false, color: jungle ? '#164437' : snow ? '#233779' : '#6e2832',
  }), 200)
  const paw = paint(64, 64, c => {
    c.fillStyle = '#ffffff'
    c.beginPath()
    c.ellipse(22,32,18,23,0,0,Math.PI*2)
    c.fill()
    for (const d of [-1,0,1]) {
      c.beginPath()
      c.arc(d ? 45 : 53,32+19*d,8,0,Math.PI*2)
      c.fill()
    }
  })
  const tracks = new T.InstancedMesh(new T.PlaneGeometry(2,2), new T.MeshBasicMaterial({
    map: paw, transparent: true, depthWrite: false, opacity: .42, color: candy ? '#ae2763' : jungle ? '#347033' : snow ? '#417cb9' : '#995033',
  }), 100)
  const grains = desert && !quality ? 40 : 0
  const dust = new T.InstancedMesh(quality ? new T.IcosahedronGeometry(1) : new T.OctahedronGeometry(1), new T.MeshBasicMaterial({
    transparent: true, depthWrite: false, opacity: .52, color: snow ? '#ffffff' : '#ffe1a1',
  }), 108 + grains)
  for (const m of [blobs, tracks, dust]) {
    m.frustumCulled = false
    group.add(m)
  }
  function stamp(mesh: T.InstancedMesh, s: number, side: number, l: number, w: number) {
    const p = r.at(s, side)
    dummy.position.set(p.x, p.y, p.z + (Math.abs(side) > r.width / 2 ? .017 : .029 + relief(s,side)))
    dummy.rotation.set(0, -Math.atan(p.slope), p.yaw, 'ZYX')
    dummy.scale.set(l, w, 1)
    dummy.updateMatrix()
    mesh.setMatrixAt(mesh.count++, dummy.matrix)
  }
  const contact = (s: number, side: number, l: number, w: number) => stamp(blobs, s, side, l, w)
  const weed = new Clay()
  if (desert) for (let i = 0; i < 5; i++)
    weed.add(new T.TorusGeometry(.51, .045, 3, 9), i % 2 ? '#af5425' : '#dd8433', [0, 0, 0], [i, i * .4, half])
  const tumble = new T.Mesh(weed.geometry(), mat)
  group.add(tumble)
  const points = new T.BufferGeometry()
  const coords = new Float32Array((jungle ? 46 : grains || 100 + quality * 110) * 3)
  for (let i = 0; i < coords.length; i++) coords[i] = rand() * 18
  points.setAttribute('position', new T.BufferAttribute(coords, 3))
  const flakes = new T.Points(points, new T.PointsMaterial({ size: snow ? .068 : .046,
    color: snow ? '#ffffff' : '#ffe8b3', transparent: true, opacity: snow ? .86 : .63 }))
  if (jungle) {
    flakes.material.map = shadow
    flakes.material.size = .18
    flakes.material.color.set('#fff969')
    flakes.material.opacity = 1
    flakes.material.blending = T.AdditiveBlending
    flakes.material.depthWrite = false
  }
  flakes.frustumCulled = false
  group.add(flakes)
  const feet = Array.from({ length: 5 }, () => ({ s: -Infinity, side: 0, left: 1 }))
  const prints = Array.from({ length: tracks.instanceMatrix.count }, () => ({ s: 0, side: 0, t: -Infinity }))
  const impacts = Array.from({ length: 4 }, () => ({ s: 0, side: 0, t: -Infinity }))
  let previous = 0, next = 0, burst = 0, last = 0
  function impact(s: number, side: number) {
    Object.assign(impacts[burst++ % impacts.length], { s, side, t: previous })
  }
  function update(racers: readonly Runner[], time: number, still: boolean, eye: T.Vector3, cheer: number) {
    blobs.count = tracks.count = dust.count = 0
    if (time < previous) {
      for (const p of [...prints, ...impacts]) p.t = -Infinity
      for (const foot of feet) foot.s = -Infinity
    }
    const dt = Math.min(.08, Math.max(0, time - previous))
    previous = time
    flakes.visible = !still && !grains && !candy
    if (!still && !candy) {
      const focusZ = snow ? 0 : r.at(locate(r, eye.x, -eye.z).s + 8).z
      for (let i = 0; i < coords.length; i += 3) {
        coords[i] = (coords[i] + 20 - eye.x + dt * .6) % 18 + eye.x - 2
        coords[i + 1] = (coords[i + 1] + 27 + eye.z + dt * (jungle ? .42 : snow ? 1 : 3.2)) % 18 - eye.z - 9
        coords[i + 2] = snow ? (coords[i + 2] + 18 - dt * (1.6 + i % 5 * .27)) % 18 :
          focusZ + (jungle ? .77+i%9*.31 : .42) + .36*Math.sin(time*2 + i*47)
        if (grains) {
          dummy.position.fromArray(coords, i)
          dummy.scale.set(.018,.067,.018)
          dummy.updateMatrix()
          dust.setMatrixAt(dust.count++, dummy.matrix)
        }
      }
      points.attributes.position.needsUpdate = true
    }
    tumble.visible = desert && !busy(r, 36, 5.1)
    if (tumble.visible) {
      const s = 36 + (still ? 0 : 4 * Math.sin(time * .62)), side = -r.width / 2 - .82
      const p = r.at(s, side)
      tumble.position.set(p.x, p.y, p.z + .49)
      tumble.rotation.set(.3, s * 2, p.yaw)
      contact(s, side, 1.43, 1.2)
    }
    let lead = -Infinity
    for (let i = 0; i < Math.min(racers.length, feet.length); i++) {
      const a = racers[i], foot = feet[i]
      const { s, side } = a.s !== undefined ? { s: a.s, side: a.side ?? 0 }
        : locate(r, a.x ?? 0, a.y ?? 0)
      lead = Math.max(lead, s)
      if (!i && cheer > last && !still) impact(s, side)
      contact(s, side, 1.88, 1.45)
      if (Math.abs(foot.s - s) + Math.abs(foot.side - side) < .37) continue
      if (!still && Math.abs(foot.s - s) < 1.9) {
        Object.assign(prints[next++ % prints.length], { s: s - .24, side: side + foot.left * .19, t: time })
      }
      foot.s = s
      foot.side = side
      foot.left *= -1
    }
    for (const print of prints) {
      const age = time - print.t
      if (age > 5 || still) continue
      const size = Math.min(1, 5 - age), slide = r.surface(print.s) === 'ice'
      stamp(tracks, print.s, print.side, size * (slide ? .56 : .185), size * (slide ? .047 : .142))
      if (age > .46 || slide || dust.count >= dust.instanceMatrix.count - 48) continue
      const p = r.at(print.s - age * .72, print.side + Math.sin(print.s * 5) * age * .58)
      dummy.position.set(p.x, p.y, p.z + .1 + age * .91)
      dummy.scale.setScalar(.17 * Math.sin(age * 6.8))
      dummy.updateMatrix()
      dust.setMatrixAt(dust.count++, dummy.matrix)
    }
    last = cheer
    if (!still) for (const hit of impacts) {
      const age = time - hit.t
      if (age < 0 || age >= .52) continue
      for (let i = 0; i < 12; i++) {
        const radius = .24 + age * 2.5
        const p = r.at(hit.s + Math.cos(i * 2.4) * radius, hit.side + Math.sin(i * 2.4) * radius)
        dummy.position.set(p.x, p.y, p.z + .13 + age * (.52 - age) * (5 + i % 5))
        dummy.scale.setScalar(.23 * (1 - age / .52))
        dummy.updateMatrix()
        dust.setMatrixAt(dust.count++, dummy.matrix)
      }
    }
    for (const s of flags)
      for (const d of [-1, 1]) contact(s, d * (r.width / 2 + .1), .8, .54)
    for (const m of [blobs, tracks, dust]) m.instanceMatrix.needsUpdate = true
    return lead
  }
  return { group, contact, impact, update }
}
