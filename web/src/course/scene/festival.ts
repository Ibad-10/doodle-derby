import * as T from 'three'
import type { Road } from '../course.js'
import { Clay, cream, gold, half, ink, paint, random, red, teal } from './clay'
import type { Contact } from './hazards'
import type { Library } from './models'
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
  const rand = random(164)
  const people: { s: number; side: number; sign: number; p: ReturnType<Road['at']>; row: number; size: number; phase: number }[] = []
  for (const sign of [-1, 1]) {
    for (let i = -3; i <= 5; i++) for (const row of [0, 1]) {
      const s = r.length + i * 1.28 + .16 * row
      const side = sign * (r.width / 2 + 1.74 + row * 1.35)
      if (!verge(r, s, side, .81) || busy(r, s, 2.65)) continue
      people.push({ s, side, sign, p: r.at(s, side), row, size: 1.14 + rand() * .22, phase: rand() * 6 })
    }
    for (let s = -1; s < r.length - 9; s += 1.51) {
      if (s > 4 && (s + 3 * sign + 16) % 14 > 5 || busy(r, s)) continue
      const side = sign * (r.width / 2 + 1.21 + rand() * .17), p = r.at(s, side)
      if (verge(r, s, side, .91) && people.every(a => Math.hypot(a.p.x-p.x, a.p.y-p.y) > 1.34))
        people.push({ s, side, sign, p, row: -1, size: 1.05 + rand() * .34, phase: rand() * 6 })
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

export function seating(r: Road, snow: boolean, level: Level) {
  const seats = new Clay(!level)
  for (const { s, side, sign, row } of spectators(r)) if (row >= 0) {
    seats.at(r, s, side)
    const z = .49 + .72 * row
    seats.box(snow ? red : teal, [0, 0, z/2-.12], [1.275, 1.28, z+.12])
    seats.box(cream, [0, 0, z-.053], [1.24, 1.23, .106], .044)
    seats.box(ink, [0, sign*.54, z+.161], [1.06, .117, .458], .04)
  }
  return seats.geometry()
}

function medal(arch: Clay) {
  arch.tube(gold, [-.5, 0, 4.65], 1.29, 1.29, .4, [0, half, 0], 24)
  arch.tube('#fa7520', [-.73, 0, 4.65], 1.08, 1.08, .14, [0, half, 0], 24)
  const star = new T.Shape()
  for (let i = 0; i < 10; i++) {
    const a = i * Math.PI / 5, rad = i % 2 ? .5 : .99
    star[i ? 'lineTo' : 'moveTo'](Math.sin(a) * rad, Math.cos(a) * rad)
  }
  arch.add(new T.ExtrudeGeometry(star, { depth: .1, bevelThickness: .04, bevelSize: .034, bevelSegments: 1 }),
    cream, [-.81, 0, 4.65], [half, 0, -half])
}

export function festival(r: Road, snow: boolean, mat: T.MeshPhongMaterial, level: Level, models?: Library) {
  const group = new T.Group(), arch = new Clay(!level), rand = random(44)
  const accent = r.course.id === 'candy' ? '#e7337e' : r.course.id === 'jungle' ? '#196943' : snow ? red : teal, w = r.width / 2
  arch.at(r, r.length)
  for (const d of [-1, 1]) {
    const y = (w + .56) * d
    arch.tube(accent, [0, y, 2.3], .46, .37, 5.15)
    for (let j = 0; j < 5; j++) arch.tube(cream, [0, y, .65 + j * .88], .48, .48, .28)
    arch.ball(gold, [0, y, 5], [.51, .51, .51])
    for (let i = 0; i < 4; i++) {
      const z = 1.95 + rand() * 2.2
      arch.tube(ink, [i * 1.2, y + d * 3.6, z / 2], .015, .015, z, undefined, 4)
      arch.ball([gold, red, teal, '#ff7585'][i], [i * 1.2, y + d * 3.6, z], [.51, .53, .71])
    }
  }
  arch.box(accent, [0, 0, 4.6], [.84, r.width + .47, 1.31], .29)
  for (let j = -10; j < 10; j++) for (let i = 0; i < 2; i++)
    arch.box((j + i) % 2 ? ink : cream, [-.42, (j + .5) * .5, 4.35 + .5 * i], [.062, .5, .5])
  if (models?.Cake) {
    arch.add(models[level ? 'Cake' : 'CakeLow'].clone().scale(.62,.62,.62), '#ffffff', [-1.6,0,3.69])
  } else medal(arch)

  const finish = new T.Mesh(arch.geometry(), mat.clone())
  finish.material.userData.fades = true // Prepare.tsx readies both looks
  finish.material.onBeforeCompile = mat.onBeforeCompile
  finish.material.customProgramCacheKey = mat.customProgramCacheKey
  const stands = new T.Mesh(seating(r, snow, level), mat)
  group.add(finish, stands)

  const people = spectators(r)
  const crowd = new T.Group()
  const frustum = new T.Frustum(), projection = new T.Matrix4(), bounds = new T.Sphere()
  const clock = { value: 0 }, bounce = { value: 0 }
  const fans = ['Paper', ...models ? ['Bear', 'Rabbit', 'Frog'] : []].map((name, j) => {
    const g = j ? models![name] : new T.PlaneGeometry(1, 1)
    const m = mat.clone()
    if (!j) {
      m.vertexColors = false
      m.map = paper()
      m.alphaTest = .4
      m.side = T.DoubleSide
    }
    m.customProgramCacheKey = () => mat.customProgramCacheKey() + (j ? '-fans' : '-paper')
    m.onBeforeCompile = (shader, renderer) => {
      mat.onBeforeCompile(shader, renderer)
      Object.assign(shader.uniforms, { clock, bounce })
      shader.vertexShader = 'uniform float clock, bounce;\n' + shader.vertexShader
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          float wave = sin(clock + dot(instanceMatrix[3].xy, vec2(7.2,9.3)));
          transformed.x += .07 * bounce * wave * ${j ? 'position.z' : '(position.y+.5)'};
          transformed.${j ? 'z' : 'y'} += max(0.,wave) * bounce;`)
      if (!j) shader.vertexShader = shader.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
        vMapUv.x = (vMapUv.x + mod(float(gl_InstanceID),4.)) * .25;`)
    }
    const mesh = new T.InstancedMesh(g, m, people.length)
    mesh.name = name
    mesh.receiveShadow = true
    mesh.frustumCulled = false
    crowd.add(mesh)
    return mesh
  })
  const dummy = new T.Object3D()
  const tape = new Clay()
  tape.box(red, [0, 0, 0], [.043, 1, .23])
  for (const d of [-1, 1]) tape.box(cream, [0, 0, d * .076], [.053, 1, .026])
  const ribbon = new T.InstancedMesh(tape.geometry(), mat, 2)
  ribbon.frustumCulled = false
  group.add(crowd, ribbon)
  const flakes = new T.InstancedMesh(new T.PlaneGeometry(.14, .26),
    new T.MeshBasicMaterial({ side: T.DoubleSide, toneMapped: false }), 88)
  flakes.frustumCulled = false
  for (let i = 0; i < flakes.count; i++) flakes.setColorAt(i, new T.Color([gold, red, teal, cream][i % 4]))
  group.add(flakes)
  const line = r.at(r.length)
  let last = 0, shout = -Infinity
  return { group, update(lead: number, time: number, contact: Contact, age: number, cheer: number, still: boolean, view: number, camera: T.Camera) {
    if (cheer > last) shout = time
    last = cheer
    const noise = !still && (time >= shout && time - shout < 1.35 || age >= 0 && age < 2.4)
    const opacity = T.MathUtils.smoothstep(r.length - view, .8, 4)
    stands.visible = r.length - view < (level ? 45 : 34)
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
    clock.value = time * (noise ? 11 : 5)
    bounce.value = still ? 0 : noise ? .36 : .063
    frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    for (const m of fans) m.count = 0
    for (const [i, { p, size, s, side, sign, row }] of people.entries()) {
      if (s - view > 29 || s - view < -2) continue
      const floor = p.z + (row < 0 ? -.05 : .49 + row * .72)
      bounds.center.set(p.x, floor + .62 * size, -p.y)
      bounds.radius = size * .89
      if (!frustum.intersectsSphere(bounds)) continue
      if (row < 0) contact(s, side, 1.51, 1.08)
      const j = models && s - view < (level ? 14 : 8) ? 1 + i % 3 : 0
      const yaw = p.yaw + sign * T.MathUtils.clamp(Math.atan2(lead - s, Math.abs(side)), -.78, .6)
      dummy.position.set(p.x, p.y, floor + (j ? 0 : size * .49))
      dummy.rotation.set(j ? 0 : half, 0, yaw + (sign < 0 ? Math.PI : 0), 'ZYX')
      dummy.scale.setScalar(size)
      dummy.updateMatrix()
      fans[j].setMatrixAt(fans[j].count++, dummy.matrix)
    }
    for (const m of fans) m.instanceMatrix.needsUpdate = true
  } }
}
