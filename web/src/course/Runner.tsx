// The animals on the road, and what belongs to them: stretch and squash, rings, jump shadows, dizzy stars, thrown balls and bursts.
import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as T from 'three'
import type { Creature } from '../game'
import type { Racer } from '../sim.js'
import type { Model } from '../Toy'
import { useClay } from '../Sculpture'
import type { Bursts } from './bursts'
import type { Feel } from './feel'
import type { Film } from './finish'
import type { Heat } from './heat'
import { painted } from './scene/paint'

/** Clay balls and tubes, only for an animal whose drawing could not be read. */
function plain(r: Racer, colors: string[]) {
  const object3D = new T.Group(), shapes = r.shapes(), at = new T.Matrix4(), spot = new T.Vector3(), turn = new T.Quaternion(), one = new T.Vector3(1, 1, 1), { geom_pos: P, geom_quat: Q } = r.model
  const rest = shapes.map(({ geom: g }) => new T.Matrix4().compose(spot.fromArray(P, 3 * g), turn.set(Q[4 * g + 1], Q[4 * g + 2], Q[4 * g + 3], Q[4 * g]), one))
  for (const [i, s] of shapes.entries()) {
    const radius = Math.max(0.08, s.radius * 1.7)
    const mesh = new T.Mesh((s.kind === 'sphere' ? new T.SphereGeometry(radius, 16, 12) : new T.CapsuleGeometry(radius, s.halfLength * 2, 5, 12)).rotateX(Math.PI / 2),
      new T.MeshStandardMaterial({ color: colors[i % colors.length] || '#df7042', roughness: 0.85 }))
    mesh.castShadow = true
    mesh.matrixAutoUpdate = false
    object3D.add(mesh)
  }
  return {
    object3D,
    update() {
      const { xpos: X, xquat: Q } = r.data
      shapes.forEach(({ body: b }, i) => {
        at.compose(spot.fromArray(X, 3 * b), turn.set(Q[4 * b + 1], Q[4 * b + 2], Q[4 * b + 3], Q[4 * b]), one)
        object3D.children[i].matrix.multiplyMatrices(at, rest[i])
        object3D.children[i].matrixWorldNeedsUpdate = true
      })
    },
    dispose() { for (const m of object3D.children as T.Mesh[]) { m.geometry.dispose(); (m.material as T.Material).dispose() } },
  }
}

const ahead = new T.Vector3(), way = new T.Vector3()
/** live: clay that comes during the race is put on at once. */
export function Runner({ heat, feel, film, i, c, doodle, still, live = false }: { heat: Heat; feel: Feel; film: Film; i: number; c: Creature; doodle: Model['skin']; still: boolean; live?: boolean }) {
  const r = heat.racers[i], root = useRef<T.Group>(null!), clay = useClay(c, r, live)
  const spare = useMemo(() => (doodle ? null : plain(r, c.colors)), [doodle, r, c])
  useEffect(() => () => spare?.dispose(), [spare])
  const skin = clay ?? doodle ?? spare!
  useEffect(() => () => painted(skin.object3D, 0, 0), [skin])
  useEffect(() => { if (clay && heat.clock > 0) feel.bodies[i].v += 7 }, [clay, feel, heat, i]) // a new coat: a happy wobble
  useEffect(() => { if (i === heat.me) console.info('Player body:', skin === clay ? 'clay sculpture' : skin === doodle ? 'puffed drawing' : 'plain clay') }, [skin, clay, doodle, i, heat])
  useFrame(({ camera }) => {
    // In the photo finish everybody is where the film has them.
    const g = root.current, a = film.on ? film.cast[i] : undefined, ground = a ? heat.road.at(a.s, a.side).z : r.g.p.z, v = r.data.qvel, lead = r.finishedAt === null && !r.remote && !a ? heat.lead : 0
    const q = a ? a.xpos.subarray(3, 6) : r.data.qpos
    painted(skin.object3D, r.dye, (a ?? r).painted / 2.5)
    // Nobody sees an animal behind the camera, or one far down the road.
    const far = way.set(q[0], q[2], -q[1]).sub(camera.position).dot(camera.getWorldDirection(ahead))
    g.visible = far > -1.5 && far < 70
    if (!g.visible) return
    // The sun's shadows reach about 20 m. Further off, the soft spot on the road is enough and the animal is drawn once instead of twice.
    const casts = far < 20
    if (g.userData.casts !== casts || g.userData.skin !== skin) {
      Object.assign(g.userData, { casts, skin })
      skin.object3D.traverse((m) => { if (m instanceof T.Mesh) m.castShadow = casts })
    }
    const tall = 1 + (a ?? feel.bodies[i]).stretch, wide = 1 / Math.sqrt(tall), since = r.finishedAt === null ? 0 : (a ? film.time : heat.clock) - r.finishedAt
    const hop = since > 1.3 && !still ? 0.42 * Math.abs(Math.sin(since * 6.2 + i)) : 0
    g.scale.set(wide, wide, tall)
    g.position.set(q[0] * (1 - wide) + v[0] * lead, q[1] * (1 - wide) + v[1] * lead, ground + hop)
    // The skins keep themselves above height 0. Here that is the road under the animal, so they get its height taken off for a moment.
    function dress() {
      const bodies = r.data.xpos
      for (let k = 5; k < 3 * r.meta.bodies; k += 3) bodies[k] -= ground
      skin.update()
      for (let k = 5; k < 3 * r.meta.bodies; k += 3) bodies[k] += ground
    }
    if (a) film.wear(i, dress)
    else dress()
  })
  return <group ref={root}><primitive object={skin.object3D} dispose={null} /></group>
}

/** The arch fades for a camera that runs under it. From beside the line it stays. Goes after the scenery. */
export function Arch({ film }: { film: Film }) {
  useFrame(({ scene }) => {
    if (film.on) scene.traverse((o) => {
      const m = (o as T.Mesh).material as T.Material
      if (m?.userData?.fades && !(o instanceof T.InstancedMesh)) { // the instanced ones are obstacles
        o.visible = true
        m.opacity = 1
        m.depthWrite = true
      }
    })
  })
  return null
}

const STARS = 5
function soft() {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')!, fade = g.createRadialGradient(32, 32, 4, 32, 32, 32)
  fade.addColorStop(0, '#000000b0')
  fade.addColorStop(0.55, '#00000070')
  fade.addColorStop(1, '#00000000')
  g.fillStyle = fade
  g.fillRect(0, 0, 64, 64)
  return new T.CanvasTexture(c)
}
/** Everything around the animals, in at most five draw calls. */
export function Extras({ heat, feel, film, bursts, still, low }: { heat: Heat; feel: Feel; film: Film; bursts: Bursts; still: boolean; low: boolean }) {
  const n = heat.racers.length
  const kit = useMemo(() => {
    const group = new T.Group(), dummy = new T.Object3D(), flat = { transparent: true, depthWrite: false, toneMapped: false } as const
    const ring = new T.InstancedMesh(new T.RingGeometry(0.72, 0.86, 36), new T.MeshBasicMaterial({ ...flat, opacity: 0.92 }), n)
    const shade = new T.InstancedMesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ ...flat, map: soft(), color: '#2a1d3a' }), n)
    const stars = new T.InstancedMesh(new T.OctahedronGeometry(0.13), new T.MeshBasicMaterial({ toneMapped: false }), n * STARS)
    const balls = new T.InstancedMesh(new T.SphereGeometry(0.17, 12, 8), new T.MeshLambertMaterial({ color: heat.road.course.id === 'mountain' ? '#ffffff' : '#ffb45e' }), n)
    const all = [ring, shade, stars, balls]
    for (const m of all) { m.frustumCulled = false; group.add(m) }
    shade.renderOrder = 1
    ring.renderOrder = 2
    for (let i = 0; i < n; i++) ring.setColorAt(i, new T.Color(i === heat.me ? '#ffce46' : '#ffffff'))
    for (let i = 0; i < n * STARS; i++) stars.setColorAt(i, new T.Color(i % 2 ? '#ffe14d' : '#ff4f6d'))
    return { group, dummy, ring, shade, stars, balls, all }
  }, [heat, n])
  useEffect(() => {
    kit.group.add(bursts.points)
    return () => { for (const m of kit.all) { m.geometry.dispose(); (m.material as T.MeshBasicMaterial).map?.dispose(); (m.material as T.Material).dispose(); m.dispose() } }
  }, [kit, bursts])
  useFrame((_, dt) => {
    const { dummy: d, ring, shade, stars, balls } = kit, { road, racers, clock, lead } = heat
    function put(m: T.InstancedMesh, i = m.count++) { d.updateMatrix(); m.setMatrixAt(i, d.matrix) }
    function lay(s: number, side: number, up: number, size: number) {
      const p = road.at(s, side)
      d.position.set(p.x, p.y, p.z + up)
      d.rotation.set(0, -Math.atan(p.slope), p.yaw, 'ZYX')
      d.scale.setScalar(size)
    }
    shade.count = stars.count = balls.count = 0
    kit.group.visible = !film.on
    if (film.on) return bursts.update(Math.min(dt, 0.05))
    racers.forEach((r, i) => {
      const { dizzy } = feel.bodies[i], along = r.s + (r.remote ? 0 : r.pace * lead), blink = r.ghost > 0 && (still || r.ghost % 0.36 < 0.24)
      lay(along, r.side, 0.045, (i === heat.me && r.finishedAt === null) || blink ? Math.max(0.8, r.girth + 0.35) : 0)
      put(ring, i)
      const up = r.high - r.meta.z0
      if (up > 0.3) { lay(along, r.side, 0.035, Math.max(1.1, 2.3 * r.girth + 1 - 0.35 * up)); put(shade) }
      if (dizzy > 0) for (let j = 0; j < STARS; j++) {
        const a = (still ? 0 : clock * 6) + (j / STARS) * Math.PI * 2, q = r.data.qpos
        d.position.set(q[0] + 0.5 * Math.cos(a), q[1] + 0.5 * Math.sin(a), Math.max(q[2], r.g.p.z + r.meta.z0) + 0.85 + 0.06 * Math.sin(a * 2))
        d.rotation.set(a, a, 0)
        d.scale.setScalar(Math.min(1, dizzy * 3))
        put(stars)
      }
      const flight = heat.flights[i]
      if (flight) {
        const o = racers[flight.target], t = Math.min(1, flight.t), a = r.data.qpos, b = o.data.qpos
        d.position.set(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + 0.4 + (b[2] - a[2]) * t + 6 * t * (1 - t))
        d.rotation.set(clock * 9, clock * 7, 0)
        d.scale.setScalar(1)
        put(balls)
      }
      if (!still && !low && (r.boost > 0 || r.sprinting) && Math.random() < dt * 34) bursts.add('trail', r.boost > 0 ? 'gold' : road.surface(r.s), r.s - 0.4, r.side + (Math.random() - 0.5) * 0.6, 0.15)
    })
    for (const m of [ring, shade, stars, balls]) { m.instanceMatrix.needsUpdate = true; m.visible = m.count > 0 }
    bursts.update(Math.min(dt, 0.05))
  })
  return <primitive object={kit.group} />
}
