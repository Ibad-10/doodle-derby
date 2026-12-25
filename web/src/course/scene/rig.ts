import * as T from 'three'
import { pose, type Obstacle, type Pose, type Road } from '../course.js'
import { Clay, gold, ink, red } from './clay'
import type { Level } from './follow'
import type { Contact } from './hazards'
import type { Library } from './models'
import { dyes } from './paint'
import { locate } from './place'

const up = new T.Vector3(0, 0, 1)
const ease = T.MathUtils.smoothstep
const cycle = (t: number, period: number) => ((t % period) + period) % period
const shift = (x: number, y: number, z: number) => new T.Matrix4().makeTranslation(x, y, z)
const point = (m: T.Matrix4, x = 0, y = 0, z = 0) => new T.Vector3(x, y, z).applyMatrix4(m)
function transform({ position, quaternion: [w, x, y, z] }: Pose) {
  return new T.Matrix4().makeRotationFromQuaternion(new T.Quaternion(x, y, z, w)).setPosition(...position)
}
function join(a: T.Vector3, b: T.Vector3) {
  const d = b.clone().sub(a), length = d.length()
  return new T.Matrix4().compose(a, new T.Quaternion().setFromUnitVectors(up, d.normalize()), new T.Vector3(1, 1, length))
}

// Inside a bend neighbouring physics capsules can overlap. Give the clay
// logs parallel slanted ends as they pass. Keep both tips, and keep the
// strap at the centre. The three (radius, length) pairs are the end profile.
function logFaces(matrices: T.Matrix4[]) {
  const logs = matrices.slice(0, 3)
  for (let i = 0; i < 2; i++) {
    const pair = matrices.slice(i, i+2)
    const delta = point(pair[1]).sub(point(pair[0]))
    if (delta.lengthSq() > 2.65**2) continue
    const axis = up.clone().transformDirection(pair[0]).add(up.clone().transformDirection(pair[1])).normalize()
    const along = axis.dot(delta)
    const offset = delta.clone().addScaledVector(axis, -along)
    if (offset.length() > .95) continue
    if (offset.lengthSq() < 1e-8) offset.setFromMatrixColumn(pair[0], 0)
    offset.normalize()
    for (let step = 0; step <= 32; step++) {
      const n = axis.clone().addScaledVector(offset, step * .05)
      let span = 0
      const faces = pair.map(m => {
        const local = n.clone().transformDirection(m.clone().transpose())
        const x = -.93*local.x/local.z, y = -.93*local.y/local.z, k = Math.hypot(x, y)
        const length = Math.min(1, (1.229-.192*k)/1.212, (1.229-.35*k)/1.04, (1.229-.398*k)/.92)
        span += length*1.23*n.dot(up.clone().transformDirection(m))
        const cut = new T.Matrix4().makeScale(.93,.93,length)
        cut.elements[2] = x
        cut.elements[6] = y
        return m.clone().multiply(cut)
      })
      if (span > n.dot(delta) - .016) continue
      logs[i] = faces[0]
      logs[i+1] = faces[1]
      break
    }
  }
  return logs
}

function gantry(r: Road, o: Obstacle, level: Level) {
  const k = new Clay(!level)
  const beam = r.course.id === 'candy' ? '#a44575' : r.course.id === 'jungle' ? '#47663a' : ink
  const span = o.kind === 'lift' ? 9.24 : 5.86
  const h = o.kind === 'lift' ? 6.27 : o.kind === 'logs' ? 5.6 : o.kind === 'boots' ? 5.18 : 5.55
  const bars = o.kind === 'logs' ? [-2.6, 0, 2.6] : o.kind === 'boots' ? [.245, 1.845] : [0]
  for (const ds of bars) {
    k.at(r, o.s + ds, o.side)
    k.tube(beam, [0, 0, h], .085, .085, 2 * span, [Math.PI / 2, 0, 0], 8)
    for (const d of [-1, 1]) {
      k.tube(beam, [0, d * span, h / 2 - .14], .121, .092, h + .28, undefined, 6)
      k.box(red, [0, d * span, h], [.38, .39, .29], .074)
      k.tube(gold, [0, d * span, .36], .192, .159, .81, undefined, 6)
    }
  }
  return k.geometry()
}

type Batch = T.InstancedMesh<T.BufferGeometry, T.MeshPhongMaterial>
type Put = (name: string, owner: number, matrix: T.Matrix4, color?: T.Color) => void
const water = new T.Color('#6be9ff'), steam = new T.Color('#e4faff')
const chocolate = new T.Color('#983925'), vanilla = new T.Color('#ffdfae')
const white = new T.Color(), berry = new T.Color('#c8b3ff')

function pour(put: Put, i: number, m: T.Matrix4, floor: T.Matrix4, h: number, t: number, still: boolean) {
  const dye = dyes[i], u = cycle(t - i % 2 * 3, 6)
  if (u > .39 && u < 2.4) {
    // Pin the tail to the low lip until the glob breaks free. Its bottom
    // follows the collider to the deck; compress rather than sink through it.
    const swell = ease(u, .39, 1.33)
    const bottom = Math.max(.035, h - .88 - .32 * swell)
    const top = Math.min(3.59, h + 1.2)
    const width = (.14 + .86 * swell) * (1 - ease(u, 2, 2.4))
    if (top > bottom && width > 0) {
      const lip = .26 * (1 - ease(u, 1.49, 1.83))
      const stretch = new T.Matrix4().makeScale(width, width, (top - bottom) / 2.4)
      stretch.elements[8] = lip / 2.4
      stretch.setPosition(lip / 2, 0, (top + bottom) / 2 - h)
      put('Glob', i, m.clone().multiply(stretch), dye)
    }
  }
  if (u < 2 || u >= 5 || h <= -1.2) return
  const age = u - 2
  const size = (.23 + .77 * ease(age, 0, .48)) * (1 - ease(age, 2.19, 2.71))
  put('Pool', i, floor.clone().scale(new T.Vector3(size, size, size)), dye)
  if (still || age >= .59) return
  const radius = .44 + .53 * ease(age, 0, .45)
  put('Crown', -1-i, floor.clone().scale(new T.Vector3(radius, radius, 1.4 * Math.sin(Math.PI * age / .59))), dye)
  for (let j = 0; j < 8; j++) {
    const d = .27 + 1.09 * age, a = j * 2.4, s = (.057 + .041 * (j % 3)) * (1 - age / .59)
    const drop = shift(d * Math.cos(a), d * Math.sin(a), .08 + age * (.59 - age) * (6 + j % 5))
    put('Drop', -1-i, floor.clone().multiply(drop).scale(new T.Vector3(s, s, 1.43*s)), dye)
  }
}

function mechanism(r: Road, o: Obstacle, poses: Pose[], t: number, put: Put, still: boolean, models: Library) {
  const { kind, s, side = 0 } = o
  const matrices = poses.map(transform)
  const logs = kind === 'logs' ? logFaces(matrices) : []
  function anchor(ds: number, y: number, z: number) {
    const p = r.at(s + ds, side + y)
    return new T.Matrix4().makeRotationZ(p.yaw).setPosition(p.x, p.y, p.z + z)
  }
  if (['lift', 'boots', 'logs', 'buckets'].includes(kind)) put('Rail', -99, new T.Matrix4())
  const beat = still ? 0 : t
  for (const [i, m] of matrices.entries()) {
    const h = m.elements[14] - r.at(s).z
    const base = m.clone()
    base.elements[14] -= h
    switch (kind) {
      case 'pots': put('Pot', i, m); break
      case 'snowball': put('Snow', i, m); break
      case 'boulder': put('Rock', i, m); break
      case 'cart': {
        const p = r.at(s + 2.6*i, side)
        const travel = (m.elements[13] - p.y) * Math.cos(p.yaw) - (m.elements[12] - p.x) * Math.sin(p.yaw)
        const lean = still ? 0 : .047 * Math.sin(travel * .53) + .016 * Math.sin(beat * 7)
        const hull = m.clone().multiply(shift(0, 0, -.35 + .016 * Math.sin(beat * 9)))
          .multiply(new T.Matrix4().makeRotationX(lean)).multiply(shift(0, 0, .35))
        put('Axles', i, m)
        put('Hull', i, hull)
        put('Sail', i, hull.clone().multiply(new T.Matrix4().makeTranslation(models.Sail.userData.origin)))
        const pivot = models.Wheel.userData.origin
        for (const x of [pivot.x, -pivot.x]) for (const y of [pivot.y, -pivot.y])
          put('Wheel', i, m.clone().multiply(shift(x, y, pivot.z)).multiply(new T.Matrix4().makeRotationX(-travel / .27)))
        break
      }
      case 'buckets':
        if (i < 4) pour(put, i, m, base, h, t, still)
        else {
          put('Pail', i, m)
          put('Dye', i, m, dyes[i-4])
          put('Hook', i, anchor(0, 3.6 - (i-4)*2.4, 4.2))
        }
        break
      case 'boots': {
        put('Boot', i, m, i % 2 ? berry : white)
        const mount = anchor(.245 + (i % 2)*1.6, 3.6-i*2.4, 5.18)
        if (models.Leg) put('Leg', -1-i, m, i % 2 ? berry : white)
        put('Spring', -1-i, join(point(m, .225, 0, models.Leg ? 1.47 : .55), point(mount)))
        break
      }
      case 'logs':
        if (i < 3) {
          put('Log', i, logs[i])
          put('Rope', i+3, join(point(m), point(anchor((i-1)*2.6, 0, 5.6))))
        }
        break
      case 'lift':
        if (i) m.makeRotationZ(r.at(s).yaw).setPosition(...poses[i].position)
        put(i ? 'Cabin' : 'Bag', i, m)
        if (i) for (const d of [-1, 1])
          put('Strap', -1, join(point(matrices[0], 0, d*.918, 1), point(m, 0, d*.918, -1)))
        break
      case 'plough': {
        const sign = i ? -1 : 1
        // On a bend the endpoint slides relative to the verge. Seat the
        // telescoping spindle under the actual hinge, not a tangent estimate.
        const pin = m.clone().multiply(shift(0, sign * 2.697, 0))
        if (i) pin.multiply(new T.Matrix4().makeRotationZ(Math.PI))
        const top = point(pin, 0, 0, .35)
        const bottom = point(pin, 0, 0, r.at(s + i * 3.2).z - top.z - .44)
        put('Post', -1-i, join(bottom, top))
        put('Collar', -1-i, pin)
        put('Blade', i, m)
        if (!models.Motor) break
        put('Motor', -1-i, pin)
        put('Beacon', -1-i, pin)
        const stroke = cycle(t - 3.2*i, 6.4)
        if (still || stroke <= 1.2 || stroke >= 3.1) break
        const sweep = Math.sin(Math.PI*(stroke-1.2)/1.9)
        for (let j = 0; j < 5; j++) {
          const u = cycle(t*2.7 + j*.37, 1)
          const size = sweep*(.84+.19*Math.sin(u*Math.PI))
          const curl = shift(.02+u*.23, sign*(1.62-j*.81), .18+u*u*.44)
          put('Curl', -1-i, m.clone().multiply(curl).scale(new T.Vector3(size,1.39*size,1.32*size)), white)
        }
        break
      }
      case 'beetle':
        if (i < 2) put(i ? 'Head' : 'Shell', i, m)
        else {
          const wing = m.clone().multiply(shift(0, i === 2 ? -.65 : .65, 0))
          if (i === 3) wing.multiply(new T.Matrix4().makeRotationZ(Math.PI))
          // The shared centre seam stays above the pin as the curved shells
          // unfold. Rotate their span, keeping the thickness upright.
          const normal = up.clone().transformDirection(matrices[0])
          wing.elements[8] = normal.x
          wing.elements[9] = normal.y
          wing.elements[10] = normal.z
          put('Wing', i, wing)
        }
        break
      case 'geyser':
      case 'zipper': {
        const geyser = kind === 'geyser', d = i ? -1 : 1
        if (geyser) {
          put('Vent', -1-i, base)
          put('Jet', i, m)
        } else put('Floe', i, i ? m.clone().multiply(new T.Matrix4().makeRotationZ(Math.PI)) : m)
        const burst = geyser ? ease(h, -1, 1) : ease(4.6 - Math.abs(r.find(m.elements[12], m.elements[13], s).side), 0, 1.52)
        if (still || burst < .01) break
        for (let j = 0; j < 9; j++) {
          const u = cycle(beat * 1.7 + j * .381, 1)
          const mist = geyser && j % 3 === 0
          const a = j * 2.4, radius = (.41 + .56 * u)
          const puff = geyser ? shift(radius*Math.cos(a), radius*Math.sin(a), h + .74 + (mist ? 1.33*u : 3*u*(1-u))) :
            shift(.62*Math.cos(a), -d*(2 + u*.49), .61 + (1.7 + j*.15)*u*(1-u))
          const scale = burst * Math.sin(u*Math.PI) * (mist ? .33 : .104)
          const color = r.course.id === 'candy' ? mist ? vanilla : chocolate : mist ? steam : water
          put('Drop', -1-i, base.clone().multiply(puff).scale(new T.Vector3(scale, scale, scale*(mist ? .92 : 1.71))), color)
        }
        break
      }
    }
  }
}

export function rig(r: Road, finish: () => T.MeshPhongMaterial, level: Level, models: Library) {
  const group = new T.Group()
  const clock = { value: 0 }, motion = { value: 0 }
  const obstacles = r.obstacles.map(o => {
    const root = new T.Group(), batches = new Map<string, Batch>()
    group.add(root)
    let low = !level
    const put: Put = (name, i, matrix, color) => {
      let batch = batches.get(name)
      if (!batch) {
        const material = finish()
        material.userData.fades = true // Prepare.tsx readies both looks
        if (name === 'Curl') material.emissive.set('#879eb7')
        const snap = name === 'Pot' && r.course.id === 'jungle'
        if (name === 'Sail' || name === 'Shell' || snap) {
          const light = material.onBeforeCompile, key = material.customProgramCacheKey()
          material.customProgramCacheKey = () => key + name
          material.onBeforeCompile = (shader, renderer) => {
            light.call(material, shader, renderer)
            Object.assign(shader.uniforms, { clock, motion })
            shader.vertexShader = 'uniform float clock, motion;\n' + shader.vertexShader.replace(
              '#include <begin_vertex>', `#include <begin_vertex>
              ${snap ? `float bite = smoothstep(.05,.38,sin(clock*6. + float(gl_InstanceID)*2.));
                float lip = smoothstep(.26,.45,-position.x)*(1.-smoothstep(.14,.22,abs(position.z-.16)));
                transformed.z += motion * lip * bite * (.16-position.z)*.87;`
                : name === 'Sail' ? `float loose = smoothstep(.0,.4,-position.y)*smoothstep(.0,.15,position.z);
                transformed.x += motion * loose * .092 * sin(clock*9. + position.y*6. + position.z*5.);`
                : `if (abs(position.y) > .84 && position.z < -.08) {
                  float phase = sign(position.y) * (abs(position.x) < .32 ? 1. : -1.);
                  transformed.z += motion * .105 * max(0.,phase*sin(clock*11.));
                }`}`)
          }
        }
        if (['Glob', 'Dye', 'Drop', 'Crown', 'Pool', 'Jet', 'Blade'].includes(name)) {
          material.specular.set('#afdbef')
          material.shininess = 79
        }
        const geometry = name === 'Rail' ? gantry(r, o, level) : models[name]
        batch = new T.InstancedMesh(geometry, material, name === 'Drop' ? 32 : 8)
        batch.frustumCulled = false
        batch.name = name
        batch.userData.parts = []
        batch.receiveShadow = true
        batch.count = 0
        batches.set(name, batch)
        root.add(batch)
      }
      // Both levels use the same end profile where neighbouring logs can touch.
      if (name !== 'Rail') batch.geometry = models[name + (low && name !== 'Log' ? 'Low' : '')]
      batch.userData.parts[batch.count] = i
      if (color) batch.setColorAt(batch.count, color)
      batch.setMatrixAt(batch.count++, matrix)
    }
    const down = o.parts.map(() => false)
    return (time: number, eye: T.Vector3, dir: T.Vector3, contact: Contact, impact?: (s: number, side: number) => void, still = false, all = false) => {
      const poses = pose(o, time)
      const p = r.at(o.s)
      const far = level ? 31 : 21
      const depth = (p.x - eye.x)*dir.x - (p.y + eye.z)*dir.z
      const travel = o.kind === 'snowball' || o.kind === 'boulder' || o.kind === 'plough'
      const distance = travel ? (poses[0].position[0]-eye.x)*dir.x - (poses[0].position[1]+eye.z)*dir.z : depth
      const fade = ease(distance, 1, 3.8) * (1 - ease(distance, far - 4, far))
      root.visible = fade > 0
      if (!root.visible && !all) return
      low = !level || !all && distance > 15
      for (const batch of batches.values()) batch.count = 0
      mechanism(r, o, poses, time, put, still, models)
      if (!root.visible) return
      for (const batch of batches.values()) {
        batch.visible = batch.count > 0
        if (batch.name === 'Beacon') {
          batch.material.emissive.set('#ff6506')
          batch.material.emissiveIntensity = still ? .7 : .28 + 1.9 * Math.max(0, Math.sin(time*8))
        }
        batch.instanceMatrix.needsUpdate = true
        if (batch.instanceColor) batch.instanceColor.needsUpdate = true
        batch.castShadow = level > 0 && distance < 14 && fade === 1 && batch.name !== 'Drop'
        batch.material.opacity = fade
        if (batch.material.transparent !== (fade < 1)) batch.material.needsUpdate = true
        batch.material.transparent = fade < 1
        batch.material.depthWrite = fade === 1
      }
      for (const [i, { position: [x,y,z] }] of poses.entries()) {
        const part = o.parts[i]
        if (part.role === 'show') continue
        const { s, side } = locate(r, x, y), h = z - r.at(s).z
        const splash = part.role === 'splash'
        const landed = h < (splash ? 1.21 : .54)
        if (landed && !down[i] && (splash || ['boots','pots','plough'].includes(o.kind))) impact?.(s, side)
        down[i] = landed
        if (splash && (h < -1.19 || h > 4.19)) continue
        const [a,b] = part.size, scale = 1.6 + 1.76 * (1 - ease(h, .48, 4.2))
        contact(s, side, part.shape === 'capsule' ? 3.3 : scale * a, scale * (part.shape === 'box' ? b : a))
      }
    }
  })
  return { group, update(time: number, eye: T.Vector3, dir: T.Vector3, contact: Contact,
    impact?: (s: number, side: number) => void, still = false, all = false) {
    clock.value = time
    motion.value = still ? 0 : 1
    for (const animate of obstacles) animate(time, eye, dir, contact, impact, still, all)
  } }
}
