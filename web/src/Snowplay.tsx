import { useRef, useMemo, useEffect } from 'react'
import { useFrame } from '@react-three/fiber'
import * as T from 'three'
import type { Racer, Obstacle } from './sim.js'
import { sound } from './game'

export const lanes = [-0.95, 0.95, -2.85, 2.85]
export const lane = (r: Racer, i: number) => lanes[i] + 0.74 * Math.tanh(r.y)
type Flight = { start: T.Vector3; target: number; t: number }
export function snowplay(racers: Racer[], onHit: (target: number, thrower?: number) => void, silent = false) {
  const balls = racers.map(() => 3)
  const hits = racers.map(() => -1)
  const flights: (Flight | null)[] = racers.map(() => null)
  const gifts = racers[0].edges.slice(0, -1).map((x) => ({ x: x - 1.6, taken: racers.map(() => false) }))
  let cpuAt = 4 + Math.random() * 2
  function hit(i: number, thrower?: number) {
    hits[i] = racers[i].time + 0.66
    onHit(i, thrower)
  }
  function toss(i: number) {
    const source = racers[i]
    if (!balls[i] || source.finishedAt || flights[i] || !source.time) return
    let target = -1,
      d = Infinity
    racers.forEach((r, j) => {
      const gap = r.x - source.x
      if (!r.finishedAt && gap > 0 && gap < d) {
        target = j
        d = gap
      }
    })
    if (target < 0) return
    balls[i]--
    flights[i] = { target, t: 0, start: new T.Vector3(source.x, lane(source, i), source.meta.z0 + 0.3) }
    if (!silent) sound('click')
  }
  function step(dt: number) {
    if (racers[0].time > cpuAt) {
      toss(1 + Math.floor(Math.random() * 3))
      cpuAt += 5 + Math.random() * 4
    }
    racers.forEach((r, i) => {
      for (const g of gifts) {
        if (!g.taken[i] && r.x >= g.x) {
          g.taken[i] = true
          if (!i && !silent && balls[i] < 3) sound('confirmation')
          balls[i] = 3
        }
      }
      const flight = flights[i]
      if (!flight) return
      flight.t += dt / 0.65
      if (flight.t < 1) return
      flights[i] = null
      const other = racers[flight.target]
      if (other.finishedAt) return
      const side = Math.sign(lanes[flight.target] - lanes[i])
      other.push(-1.8, side * 0.45, 1.5)
      hit(flight.target, i)
    })
  }
  return { racers, balls, hits, flights, gifts, step, toss, hit }
}
function Hazard({ o }: { o: Obstacle }) {
  const [radius, half] = o.size
  if (o.kind === 'cane')
    return (
      <>
        {Array.from({ length: 9 }, (_, i) => (
          <mesh key={i} position-z={((i - 4) * half * 2) / 9} rotation-x={Math.PI / 2}>
            <cylinderGeometry args={[radius, radius, (half * 2) / 9, 12]} />
            <meshStandardMaterial color={i % 2 ? 'white' : '#de1637'} />
          </mesh>
        ))}
      </>
    )
  return (
    <>
      <mesh castShadow>
        <sphereGeometry args={[radius, 24, 16]} />
        <meshStandardMaterial
          color={o.kind === 'bauble' ? '#e91d39' : '#e8faff'}
          roughness={o.kind === 'bauble' ? 0.12 : 0.72}
        />
      </mesh>
      {o.kind === 'bauble' ? (
        <>
          <mesh rotation-x={Math.PI / 2} position-z={1.2}>
            <cylinderGeometry args={[0.023, 0.023, 2.4, 7]} />
            <meshStandardMaterial color="#f0bc68" />
          </mesh>
          <mesh rotation-x={Math.PI / 2} position-z={radius}>
            <cylinderGeometry args={[0.105, 0.11, 0.11, 10]} />
            <meshStandardMaterial color="#ffc344" />
          </mesh>
          <mesh>
            <torusGeometry args={[radius, 0.035, 6, 20]} />
            <meshStandardMaterial color="#ffc344" />
          </mesh>
        </>
      ) : (
        <mesh position-y={radius * 0.94}>
          <sphereGeometry args={[0.081, 8, 6]} />
          <meshStandardMaterial color="#95c6ed" />
        </mesh>
      )}
    </>
  )
}
function LaneObjects({
  i,
  r,
  game,
  still,
}: {
  i: number
  r: Racer
  game: ReturnType<typeof snowplay>
  still: boolean
}) {
  const shot = useRef<T.Mesh>(null!),
    spark = useRef<T.Group>(null!),
    hazards = useRef<T.Group>(null!)
  const pickups = useRef<T.Group>(null!)
  const wind = useRef<T.Group>(null!)
  const obstacles = useMemo(() => r.obstacles(), [r])
  useFrame(({ camera }) => {
    wind.current.visible = r.wind > 0.5
    if (wind.current.visible) {
      wind.current.position.set(r.x, lane(r, i), r.meta.z0)
      wind.current.children.forEach((streak, j) => {
        const phase = still ? 0.5 : (r.time * 2 + j * 0.23) % 1
        streak.position.x = -1.3 + phase * 0.64
        streak.scale.x = (0.18 + r.wind * 0.17) * Math.sin(phase * Math.PI)
      })
    }
    const flight = game.flights[i]
    shot.current.visible = !!flight
    if (flight) {
      const { target, t, start } = flight
      const other = game.racers[target]
      shot.current.position.set(other.x, lane(other, target), other.meta.z0).lerp(start, 1 - t)
      shot.current.position.z += 5 * t * (1 - t)
    }
    spark.current.visible = !still && r.time < game.hits[i]
    spark.current.position.set(r.x, lane(r, i), Math.max(r.data.qpos[2],r.meta.z0)+1.18)
    spark.current.rotation.z = r.time * 8
    pickups.current.children.forEach((g, j) => {
      g.visible = !game.gifts[j].taken[i]
    })
    hazards.current.position.y = lane(r, i) - r.y
    r.obstacles().forEach((o, j) => {
      const group = hazards.current.children[j]
      if (!group) return
      const [w, x, y, z] = o.quaternion
      group.position.fromArray(o.position)
      group.quaternion.set(x, y, z, w)
      // Once a neighbouring lane's hazard passes the player, it can only obscure the chase view.
      const player = game.racers[0]
      const dx = o.position[0] - player.x
      const dz = -o.position[1] - hazards.current.position.y + lane(player, 0)
      const depth = (dx * (player.x - camera.position.x) - dz * (camera.position.z + lane(player, 0))) / 5
      const scale = i ? T.MathUtils.smoothstep(depth, 0, 1.2) : T.MathUtils.smoothstep(depth, -0.65, 0.08)
      group.visible = scale > 0
      group.scale.setScalar(scale)
    })
  })
  return (
    <>
      <group ref={wind}>
        {[-1, 1, -0.65, 0.65].map((v, j) => (
          <mesh key={v} position={[0, 0.37 * v, j * 0.16 - 0.22]}>
            <boxGeometry args={[1, 0.026, 0.026]} />
            <meshBasicMaterial color="#e1fffe" transparent opacity={0.84} depthWrite={false} />
          </mesh>
        ))}
      </group>
      <mesh visible={false} ref={shot}>
        <sphereGeometry args={[0.19, 14, 10]} />
        <meshStandardMaterial color="white" />
      </mesh>
      <group ref={spark} visible={false}>
        {[0, 1, 2, 3, 4].map((j) => (
          <mesh key={j} position={[0.44 * Math.cos(j * 1.257), 0.44 * Math.sin(j * 1.257), 0]}>
            <octahedronGeometry args={[0.04]} />
            <meshBasicMaterial color="#ffd134" />
          </mesh>
        ))}
      </group>
      <group ref={pickups}>
        {game.gifts.map((g) => (
          <group key={g.x} position={[g.x, lanes[i], 0.46]}>
            <mesh>
              <sphereGeometry args={[0.19, 14, 10]} />
              <meshBasicMaterial color="#f4ffff" />
            </mesh>
            <mesh rotation-y={Math.PI / 2}>
              <torusGeometry args={[0.33, 0.035, 6, 22]} />
              <meshBasicMaterial color="#ffcc39" />
            </mesh>
          </group>
        ))}
      </group>
      <group ref={hazards}>
        {obstacles.map((o) => (
          <group key={o.id}>
            <Hazard o={o} />
          </group>
        ))}
      </group>
      {obstacles
        .filter((o) => o.kind === 'cane')
        .map((o) => (
          <mesh key={o.id} position={[o.x, lanes[i] + o.side, 0.31]} rotation-x={Math.PI / 2}>
            <cylinderGeometry args={[0.13, 0.18, 0.62, 12]} />
            <meshStandardMaterial color="#d72f42" />
          </mesh>
        ))}
    </>
  )
}
function CourseGates({ r, lift }: { r: Racer; lift?: Racer[] }) {
  const arches = useRef<(T.Group | null)[]>([])
  // Seen from high up, an arch would cover the runners, so it rises out of the way as they arrive.
  useFrame(() => {
    if (!lift) return
    const front = Math.max(...lift.map((x) => x.x))
    arches.current.forEach((arch, i) => {
      if (arch) arch.position.z = 7 * T.MathUtils.smoothstep(front - obstacles[i].x, -2.6, -0.6)
    })
  })
  const obstacles = useMemo(() => r.obstacles(), [r])
  const tape = useMemo(() => {
    const c = document.createElement('canvas')
    c.width = c.height = 64
    const g = c.getContext('2d')!
    g.fillStyle = '#fcb431'
    g.fillRect(0, 0, 64, 64)
    g.fillStyle = '#222538'
    g.transform(1, 0.4, 0, 1, 0, 0)
    g.fillRect(0, 0, 64, 32)
    g.fillRect(0, -64, 64, 32)
    const texture = new T.CanvasTexture(c)
    texture.wrapT = T.RepeatWrapping
    texture.repeat.y = 19
    texture.colorSpace = T.SRGBColorSpace
    return texture
  }, [])
  useEffect(() => () => tape.dispose(), [tape])
  return obstacles.map((o, i) => (
    <group key={o.id} position-x={o.x}>
      <mesh position={[-1, 0, 0.013]}>
        <planeGeometry args={[0.26, 7.6]} />
        <meshBasicMaterial map={tape} />
      </mesh>
      <group ref={(g) => { arches.current[i] = g }}>
        <group position-y={3.83}>
          <mesh rotation-x={Math.PI / 2} position-z={1.54}>
            <capsuleGeometry args={[0.17, 3.08, 5, 10]} />
            <meshStandardMaterial color="#cf2040" />
          </mesh>
          <mesh rotation-x={Math.PI / 2} position-z={0.36}>
            <capsuleGeometry args={[0.29, 0.5, 6, 10]} />
            <meshStandardMaterial color="#ffbe46" />
          </mesh>
        </group>
      <mesh position={[0,3.83,3.67]} rotation-x={Math.PI/2}>
        <cylinderGeometry args={[.068,.08,1.34,8]}/>
        <meshStandardMaterial color="#ffc64c"/>
      </mesh>
      <mesh position={[0,0,3.74]} rotation-x={.157}>
        <cylinderGeometry args={[.023,.023,7.77,6]}/>
        <meshBasicMaterial color="#ffdb8b"/>
      </mesh>
      <mesh position-z={3.14}>
        <capsuleGeometry args={[0.16, 7.64, 5, 10]} />
        <meshStandardMaterial color="#ec343d" />
      </mesh>
      </group>
    </group>
  ))
}
export function Snowplay({ game, still, lift = false }: { game: ReturnType<typeof snowplay>; still: boolean; lift?: boolean }) {
  return (
    <>
      <CourseGates r={game.racers[0]} lift={lift ? game.racers : undefined} />
      {game.racers.map((r, i) => (
        <LaneObjects key={i} r={r} i={i} game={game} still={still} />
      ))}
    </>
  )
}
