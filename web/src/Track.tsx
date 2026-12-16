import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import { Environment, Html, useGLTF } from '@react-three/drei'
import * as T from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import type { Racer } from './sim.js'
import type { Creature } from './game'
import { Night } from './Night'
import { useToy } from './Toy'
import { lane } from './Snowplay'

const half = Math.PI / 2
const pose = new T.Matrix4()
function clayPrint() {
  const size = 128,
    bytes = new Uint8Array(size * size * 4)
  for (let i = 0; i < size * size; i++) {
    const x = (i % size) - size / 2,
      y = Math.floor(i / size) - size / 2
    const angle = Math.atan2(y, x),
      depth = Math.cos(Math.hypot(x, y * 1.3) * 1.15) * 18
    bytes.set(
      [
        120 + Math.cos(angle) * depth + Math.random() * 16,
        120 + Math.sin(angle) * depth + Math.random() * 16,
        252,
        255,
      ],
      i * 4,
    )
  }
  const t = new T.DataTexture(bytes, size, size)
  t.wrapS = t.wrapT = T.RepeatWrapping
  t.repeat.set(3, 2)
  t.magFilter = T.LinearFilter
  t.needsUpdate = true
  return t
}
function Face({ c, r, still }: { c: Creature; r: Racer; still: boolean }) {
  const eyes = useRef<T.Group>(null!)
  const bird = /bird|penguin|duck|chick/i.test(c.plan?.name ?? c.name)
  useFrame(({ clock }) => {
    if (still) return
    const blink = (clock.elapsedTime + r.meta.z0 * 3) % 3.1
    for (const eye of eyes.current.children) eye.scale.z = blink < 0.12 ? 0.09 : r.speed > 3 ? 0.76 : 1
  })
  return (
    <>
      <group ref={eyes}>
        {[-1, 1].map((s) => (
          <group key={s} position={[0.66, 0.56 * s, 0.48]}>
            <mesh>
              <sphereGeometry args={[0.48, 16, 12]} />
              <meshStandardMaterial color="white" />
            </mesh>
            <mesh position={[0.31, 0.18 * s, 0.05]}>
              <sphereGeometry args={[0.26, 12, 10]} />
              <meshStandardMaterial color="#201725" />
            </mesh>
            <mesh position={[0.5, 0.24 * s, 0.18]}>
              <sphereGeometry args={[0.072, 8, 6]} />
              <meshBasicMaterial />
            </mesh>
          </group>
        ))}
      </group>
      {bird ? (
        <mesh position-x={1} scale={[0.64, 0.57, 0.22]}>
          <sphereGeometry />
          <meshStandardMaterial color="orange" />
        </mesh>
      ) : (
        <mesh position={[0.94, 0, -0.1]} rotation={[0, half, -half]}>
          <torusGeometry args={[0.28, 0.055, 7, 18, Math.PI]} />
          <meshStandardMaterial color="#432032" />
        </mesh>
      )}
      {c.plan?.legs === 4 &&
        [-1, 1].map((s) => (
          <mesh key={s} position={[-0.4, 0.5 * s, 0.94]} rotation-x={-0.5 * s} scale={[0.26, 0.23, 0.51]}>
            <sphereGeometry args={[1, 12, 10]} />
            <meshStandardMaterial color={c.colors[0]} />
          </mesh>
        ))}
    </>
  )
}
function Bib({ url, radius, length }: { url: string; radius: number; length: number }) {
  const map = useMemo(() => new T.TextureLoader().load(url), [url])
  map.colorSpace = T.SRGBColorSpace
  useEffect(() => () => map.dispose(), [map])
  const w = Math.max(0.28, radius * 1.8)
  return (
    <group>
      <mesh position-z={length + radius + 0.01} rotation-z={-half}>
        <planeGeometry args={[w, w]} />
        <meshBasicMaterial map={map} side={T.DoubleSide} />
      </mesh>
      {[-1, 1].map((side) => (
        <mesh key={side} position-y={radius * side} rotation-x={-half * side} rotation-z={half}>
          <planeGeometry args={[w, w]} />
          <meshBasicMaterial map={map} side={T.DoubleSide} />
        </mesh>
      ))}
    </group>
  )
}
type ClaySkin = { object3D: T.Object3D; update: () => void; dispose: () => void }
// Handoff: replace this stub with the skin team's makeClaySkin import.
function makeClaySkin(_scene: T.Group, _racer: Racer): ClaySkin | null {
  return null
}
function useSkin(url: string | undefined, r: Racer) {
  const [skin, set] = useState<ClaySkin | null>(null)
  useEffect(() => {
    if (!url) return
    let stopped = false,
      adapter: ClaySkin | null = null
    new GLTFLoader().load(
      url,
      (gltf) => {
        if (!stopped) {
          adapter = makeClaySkin(gltf.scene, r)
          set(adapter)
        }
        if (!adapter)
          gltf.scene.traverse((obj) => {
            if (obj instanceof T.Mesh) {
              obj.geometry.dispose()
              for (const mat of [obj.material].flat()) {
                for (const value of Object.values(mat)) if (value instanceof T.Texture) value.dispose()
                mat.dispose()
              }
            }
          })
      },
      undefined,
      () => set(null),
    )
    return () => {
      stopped = true
      adapter?.dispose()
    }
  }, [url, r])
  useFrame(() => skin?.update())
  return skin
}
export function Clay({
  r,
  c,
  index,
  still,
  hits,
}: {
  r: Racer
  c: Creature
  index: number
  still: boolean
  hits: number[]
}) {
  const root = useRef<T.Group>(null!),
    body = useRef<T.Group>(null!),
    tag = useRef<T.Group>(null!)
  const shapes = useMemo(() => r.shapes(), [r])
  const normal = useMemo(clayPrint, [])
  useEffect(() => () => normal.dispose(), [normal])
  const scarf = useRef<T.Mesh>(null!)
  const label = useRef<HTMLDivElement>(null!)
  const toy = useToy(c, r)
  const glb = useSkin(toy ? undefined : c.skin_url, r)
  const skin = toy ?? glb
  const head = shapes.find((s) => s.body === 1 && s.kind === 'sphere') ?? shapes[0]
  const landing = useRef({ air: false, squash: 0 }).current
  useFrame(({ clock }, dt) => {
    const p = r.data.geom_xpos,
      m = r.data.geom_xmat
    const y = lane(r, index)
    root.current.visible = still || r.ghost <= 0 || r.ghost % 0.4 < 0.31
    if (!index && label.current)
      label.current.style.opacity = String(T.MathUtils.clamp((3 - r.time) * 3, 0, 1))
    if (scarf.current && !still) scarf.current.rotation.y = 0.28 + 0.2 * Math.sin(clock.elapsedTime * 9)
    if (!still) {
      if (r.data.qpos[2] > r.meta.z0 + 0.29) landing.air = true
      if (landing.air && r.data.qpos[2] < r.meta.z0 + 0.045) {
        landing.air = false
        landing.squash = 0.17
      }
      root.current.scale.z = 1 - Math.max(landing.squash, Math.max(0, hits[index] - r.time - 0.42) * 0.8)
      landing.squash *= Math.exp(-14 * dt)
    }
    root.current.position.y = y - r.y
    tag.current.position.set(r.x, y, 0)
    shapes.forEach(({ geom }, i) => {
      const g = body.current.children[i],
        j = geom * 9
      g.position.fromArray(p, geom * 3)
      pose.set(
        m[j],
        m[j + 1],
        m[j + 2],
        0,
        m[j + 3],
        m[j + 4],
        m[j + 5],
        0,
        m[j + 6],
        m[j + 7],
        m[j + 8],
        0,
        0,
        0,
        0,
        1,
      )
      g.quaternion.setFromRotationMatrix(pose)
    })
  })
  return (
    <>
      <group ref={root}>
        {/* Keep all poses in the simulator's z-up basis. */}
        {skin && <primitive object={skin.object3D} />}
        <group ref={body} visible={!skin}>
          {shapes.map((s, i) => {
            const radius = Math.max(0.077, s.radius * (s === head ? 1.92 : s.body === 1 ? 1.62 : 1.83))
            return (
              <group key={s.geom}>
                <mesh castShadow receiveShadow rotation-x={half}>
                  {s.kind === 'sphere' ? (
                    <sphereGeometry args={[radius, 20, 16]} />
                  ) : (
                    <capsuleGeometry args={[radius, s.halfLength * 2, 6, 14]} />
                  )}
                  <meshStandardMaterial
                    normalMap={normal}
                    normalScale={[0.54, 0.54]}
                    color={c.colors[i % c.colors.length] || '#df7042'}
                    roughness={0.84}
                  />
                </mesh>
                {s === head && (
                  <group scale={radius} rotation-y={s.kind === 'sphere' ? 0 : half}>
                    <Face r={r} c={c} still={still} />
                  </group>
                )}
                {i === 0 && !index && c.doodle && (
                  <Bib url={c.doodle} radius={radius} length={s.halfLength} />
                )}
                {i === 0 && s.radius > 0.12 && (
                  <group position-z={-s.halfLength * 0.7}>
                    <mesh>
                      <torusGeometry args={[radius, 0.052, 8, 24]} />
                      <meshStandardMaterial color={index ? '#fed475' : '#df1f37'} />
                    </mesh>
                    <mesh position-z={0.045}>
                      <torusGeometry args={[radius, 0.046, 8, 24]} />
                      <meshStandardMaterial color="#ffefbd" />
                    </mesh>
                    <mesh ref={scarf} position={[-radius, -radius * 0.56, 0.19]}>
                      <boxGeometry args={[0.05, 0.15, 0.45]} />
                      <meshStandardMaterial color={index ? '#fed475' : '#df1f37'} />
                    </mesh>
                  </group>
                )}
              </group>
            )
          })}
        </group>
      </group>
      <group ref={tag}>
        <Html
          center
          zIndexRange={[2, 1]}
          position={[index ? 0 : -0.48, 0, r.meta.z0 + (index ? 0.94 : 1.36)]}
          style={{ pointerEvents: 'none' }}
        >
          <div ref={label} className={index ? 'cpu' : 'cpu me'}>
            {index ? 'CPU ' + c.name : 'YOU'}
          </div>
        </Html>
      </group>
    </>
  )
}
// One fixed particle pool for every foot on the course. Only contact edges emit.
export function Playthings({ racers }: { racers: Racer[] }) {
  const dust = useRef<T.InstancedMesh>(null!),
    balls = useRef<T.InstancedMesh>(null!),
    marks = useRef<T.InstancedMesh>(null!)
  const flags = useRef<T.Group>(null!)
  const state = useMemo(() => {
    const feet = racers.flatMap((r, i) =>
      r
        .shapes()
        .filter((s) => s.kind === 'sphere' && s.body !== 1)
        .map((s) => ({ r, i, s, touch: false })),
    )
    const ornaments = Array.from({ length: Math.min(28, Math.floor(racers[0].finishX * 0.72)) }, (_, i) => ({
      x: 2 + Math.floor(i / 2) * 2.7,
      y: (i % 2 ? 1 : -1) * (1.68 + (i % 4 < 2 ? 0.4 : 0)),
      z: 0.16,
      vy: 0,
      vz: 0,
      hit: false,
    }))
    return {
      feet,
      ornaments,
      next: 0,
      traces: 0,
      m: new T.Object3D(),
      color: new T.Color(),
      puffs: Array.from({ length: 64 }, () => ({ x: 0, y: 0, z: 0, v: 0, life: 0, ice: false })),
    }
  }, [racers])
  useLayoutEffect(() => {
    state.ornaments.forEach((_, i) =>
      balls.current.setColorAt(i, state.color.set(i % 3 ? '#db1f36' : '#ffbc24')),
    )
    dust.current.count = marks.current.count = 0
  }, [state])
  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.08)
    const { feet, puffs, m, color, ornaments } = state
    for (const f of feet) {
      const p = f.r.data.geom_xpos,
        j = f.s.geom * 3
      const touching = p[j + 2] < f.s.radius + 0.018
      if (touching && !f.touch && f.r.speed > 0.2) {
        const ice = f.r.world === 'ice'
        m.position.set(p[j], lane(f.r, f.i) + p[j + 1] - f.r.y, 0.007)
        m.scale.set(ice ? 0.45 : 0.09, ice ? 0.014 : 0.055, 1)
        m.updateMatrix()
        marks.current.setMatrixAt(state.traces++ % 120, m.matrix)
        marks.current.count = Math.min(120, state.traces)
        marks.current.instanceMatrix.needsUpdate = true
        for (let i = 0; i < 3; i++) {
          const k = state.next++ % puffs.length,
            part = puffs[k]
          part.life = 0.32
          part.x = p[j]
          part.y = lane(f.r, f.i) + p[j + 1] - f.r.y
          part.z = 0.03
          part.v = Math.random() * 2 - 1
          part.ice = ice
          dust.current.setColorAt(
            k,
            color.set(f.r.world === 'sand' ? '#fcd388' : ice ? '#c3feff' : '#fcffff'),
          )
        }
        dust.current.instanceColor!.needsUpdate = true
        dust.current.count = Math.min(puffs.length, state.next)
      }
      f.touch = touching
    }
    let changed = false
    puffs.forEach((p, i) => {
      if (p.life <= 0) return
      p.life -= dt
      p.x -= dt * 0.72
      p.y += p.v * dt
      p.z += dt * (0.5 + Math.abs(p.v))
      m.position.set(p.x, p.y, p.z)
      m.scale.setScalar(Math.max(0, p.life) * 0.28)
      if (p.ice) m.scale.multiplyScalar(0.72 + Math.sin(52 * p.life) * 0.58)
      m.updateMatrix()
      dust.current.setMatrixAt(i, m.matrix)
      changed = true
    })
    if (changed) dust.current.instanceMatrix.needsUpdate = true
    ornaments.forEach((o, i) => {
      if (!o.hit && racers.some((r, j) => Math.abs(r.x - o.x) < 0.54 && Math.abs(lane(r, j) - o.y) < 0.54)) {
        o.hit = true
        o.vy = Math.sign(o.y) * 2.6
        o.vz = 3.6
      }
      if (o.hit && o.vy) {
        o.x += dt
        o.y += dt * o.vy
        o.vz -= dt * 10
        o.z += o.vz * dt
        if (o.z < 0.16) {
          o.z = 0.16
          o.vz *= -0.42
          o.vy *= 0.6
          if (o.vz < 0.42) o.vy = 0
        }
      }
      m.position.set(o.x, o.y, o.z)
      m.scale.setScalar(1)
      m.updateMatrix()
      balls.current.setMatrixAt(i, m.matrix)
    })
    balls.current.instanceMatrix.needsUpdate = true
    flags.current.children.forEach((flag, i) => (flag.rotation.x = 0.22 * Math.sin(racers[0].time * 7 + i)))
  })
  return (
    <>
      <instancedMesh args={[undefined, undefined, 120]} ref={marks} frustumCulled={false}>
        <circleGeometry args={[1, 10]} />
        <meshBasicMaterial color="#554038" transparent opacity={0.19} depthWrite={false} />
      </instancedMesh>
      <instancedMesh args={[undefined, undefined, 64]} ref={dust} frustumCulled={false}>
        <icosahedronGeometry />
        <meshBasicMaterial />
      </instancedMesh>
      <instancedMesh args={[undefined, undefined, state.ornaments.length]} ref={balls} frustumCulled={false}>
        <sphereGeometry args={[0.16, 12, 8]} />
        <meshStandardMaterial roughness={0.19} metalness={0.45} />
      </instancedMesh>
      <group ref={flags}>
        {[-1, 1].map((s) => (
          <group key={s} position={[racers[0].finishX, s * 4, 3.65]}>
            <mesh position-y={0.75 * s}>
              <boxGeometry args={[0.05, 1.5, 0.68]} />
              <meshStandardMaterial color="#dc2939" />
            </mesh>
          </group>
        ))}
      </group>
    </>
  )
}
type Placement = [number, number, number, number?, number?]
function Props({ name, spots }: { name: string; spots: Placement[] }) {
  const { scene } = useGLTF(`/assets/${name}.glb`)
  const batches = useMemo(() => {
    const list: T.InstancedMesh[] = []
    scene.updateMatrixWorld()
    scene.traverse((obj) => {
      if (!(obj instanceof T.Mesh)) return
      const batch = new T.InstancedMesh(obj.geometry, obj.material, spots.length)
      spots.forEach(([x, y, scale, turn = 0, z = 0], i) => {
        const m = new T.Matrix4().makeRotationZ(turn).multiply(new T.Matrix4().makeRotationX(half))
        batch.setMatrixAt(
          i,
          m
            .scale(new T.Vector3(scale, scale, scale))
            .setPosition(x, y, z)
            .multiply(obj.matrixWorld),
        )
      })
      list.push(batch)
    })
    return list
  }, [scene, spots])
  useEffect(() => () => batches.forEach((b) => b.dispose()), [batches])
  return batches.map((b) => <primitive key={b.uuid} object={b} />)
}
function floor(world: string) {
  const c = document.createElement('canvas')
  c.width = c.height = 512
  const g = c.getContext('2d')!
  g.fillStyle = world === 'ice' ? '#7cd6ec' : world === 'sand' ? '#ffbc61' : '#e8faff'
  g.fillRect(0, 0, 512, 512)
  for (let i = 0; i < 18000; i++) {
    g.fillStyle = i % 2 ? '#ffffff40' : '#6b4b491a'
    g.fillRect(Math.random() * 512, Math.random() * 512, Math.random() * 4, 2)
  }
  for (let i = 0; i < 32; i++) {
    const x = Math.random() * 512,
      y = Math.random() * 512
    g.strokeStyle = '#ffffff48'
    g.lineWidth = Math.random() * 5
    g.beginPath()
    g.moveTo(x, y)
    if (world === 'ice') g.lineTo(x + 80, y + 120)
    else g.quadraticCurveTo(x + 20, y + 24, x, y + 55)
    g.stroke()
  }
  g.setLineDash([35, 25])
  g.strokeStyle = '#ffffffd9'
  g.lineWidth = 5
  for (let i = 1; i < 4; i++) {
    g.beginPath()
    g.moveTo(0, i * 128)
    g.lineTo(512, i * 128)
    g.stroke()
  }
  const t = new T.CanvasTexture(c)
  t.wrapS = T.RepeatWrapping
  t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 4
  return t
}
function Ground({ world, x, length }: { world: string; x: number; length: number }) {
  const map = useMemo(() => floor(world), [world])
  useLayoutEffect(() => {
    map.repeat.x = length / 6
    return () => map.dispose()
  }, [length, map])
  return (
    <mesh receiveShadow position={[x + length / 2, 0, -0.15]}>
      <boxGeometry args={[length, 7.6, 0.3]} />
      <meshStandardMaterial
        map={map}
        roughness={world === 'ice' ? 0.18 : 0.97}
        metalness={world === 'ice' ? 0.28 : 0}
      />
    </mesh>
  )
}
function Peaks({ end }: { end: number }) {
  const ranges = useMemo(
    () =>
      Array.from({ length: 38 }, (_, i) => {
        const a = i * 2.4
        return [end * 0.5 + Math.cos(a) * (end * 0.5 + 19), 20 * Math.sin(a), 5 + 2.6 * Math.cos(i * 17)]
      }),
    [end],
  )
  const bases = useRef<T.InstancedMesh>(null!),
    snow = useRef<T.InstancedMesh>(null!)
  useLayoutEffect(() => {
    const matrix = new T.Matrix4()
    ranges.forEach(([x, y, h], i) => {
      bases.current.setMatrixAt(
        i,
        matrix
          .makeRotationX(half)
          .scale(new T.Vector3(7, h, 7))
          .setPosition(x, y, h * 0.5 - 0.4),
      )
      snow.current.setMatrixAt(
        i,
        matrix
          .makeRotationX(half)
          .scale(new T.Vector3(2.92, h * 0.41, 2.92))
          .setPosition(x, y, h * 0.8 - 0.4),
      )
    })
  }, [ranges])
  return (
    <>
      <instancedMesh ref={bases} args={[undefined, undefined, ranges.length]}>
        <coneGeometry args={[1, 1, 7]} />
        <meshStandardMaterial flatShading color="#4780a1" />
      </instancedMesh>
      <instancedMesh ref={snow} args={[undefined, undefined, ranges.length]}>
        <coneGeometry args={[1, 1, 7]} />
        <meshStandardMaterial flatShading color="#e2f6ff" />
      </instancedMesh>
    </>
  )
}
export function Track({ r }: { r: Racer }) {
  const end = r.finishX
  const scenery = useMemo(() => {
    const rows: Record<string, Placement[]> = {}
    function add(name: string, ...p: Placement) {
      ;(rows[name] ??= []).push(p)
    }
    for (const s of [-1, 1]) {
      for (let i = -8; i < end + 16; i++) {
        add('cabin-fence', i, 5 * s, 1, s < 0 ? Math.PI : 0)
        if (i % 2 === 0) add('snow-pile', i, 5.7 * s, 2.3)
        if (i % 3 === 0) add('tree-snow-a', i, (8 + Math.sin(i)) * s, 1.8 + Math.cos(i) * 0.7)
        if (i % 7 === 0) add('tree-decorated-snow', i, 5.6 * s, 1.12)
        if (i % 7 === 3) add('snowman-hat', i, 5 * s, 1, -s * 2.4)
        if (i % 5 === 0) add('lantern', i, 4.35 * s, 1)
        if (i % 4 === 0) add('present-a-cube', i + 0.7, 4.7 * s, 1.6)
      }
      for (let i = 0; i < 7; i++) add('tree-snow-a', end + 9 + i * 0.4, i * s, 1.4 + (i % 3))
    }
    return Object.entries(rows)
  }, [end])
  return (
    <>
      <fog attach="fog" args={['#113656', 4, 26]} />
      <Night r={r} />
      <Peaks end={end} />
      <Environment files="/assets/studio.hdr" environmentIntensity={0.28} />
      <mesh receiveShadow position-z={-0.19}>
        <planeGeometry args={[200, 200]} />
        <meshStandardMaterial color="#6e99b9" />
      </mesh>
      {scenery.map(([name, spots]) => (
        <Props key={name} name={name} spots={spots} />
      ))}
      {r.meta.track.map(([world, len], i) => (
        <Ground
          key={i}
          world={world}
          x={r.edges[i] - len - (i ? 0 : 8)}
          length={len + (i ? 0 : 8) + (r.edges[i] === end ? 6 : 0)}
        />
      ))}
      <FinishGate end={end} />
    </>
  )
}
function FinishGate({ end }: { end: number }) {
  const ref = useRef<T.InstancedMesh>(null!)
  useLayoutEffect(() => {
    const m = new T.Matrix4(),
      color = new T.Color(),
      mesh = ref.current
    let n = 0
    function brick(y: number, z: number, xSize: number, ySize: number, zSize: number, tint: string) {
      mesh.setColorAt(n, color.set(tint))
      mesh.setMatrixAt(n++, m.makeScale(xSize, ySize, zSize).setPosition(end, y, z))
    }
    for (let i = 0; i < 20; i++) {
      const y = (i - 9.5) * 0.4
      for (let j = 0; j < 2; j++) brick(y, 3.6 + j * 0.4, 0.12, 0.401, 0.4, (i + j) % 2 ? '#162b39' : 'white')
      brick(y, 0.01, 0.4, 0.4, 0.012, i % 2 ? '#162b39' : 'white')
    }
    for (const s of [-1, 1])
      for (let i = 0; i < 12; i++)
        brick(3.95 * s, 0.165 + i * 0.33, 0.23, 0.23, 0.33, i % 2 ? 'white' : '#cb2236')
  }, [end])
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, 84]}>
      <boxGeometry />
      <meshBasicMaterial />
    </instancedMesh>
  )
}
