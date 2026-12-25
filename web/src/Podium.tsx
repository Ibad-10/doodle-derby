import { useRef, type RefObject } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import type { Group } from 'three'
import { Clay } from './Track'
import { useModels, type Model } from './Toy'
import { lane } from './Snowplay'
import { ordinal, type Creature } from './game'
import { Recovery } from './Recovery'

export const places = (n: number) => [3, 1, 0, 2, 4].filter(rank => rank < n)
export const reveal = (n: number) => [2, 1, 0, 3, 4].filter(rank => rank < n)
export const placeName = (rank: number) => ordinal[rank] ?? `${rank + 1}th`
const colors = ['#ffb822', '#95c4ca', '#ed8555', '#86ad7e', '#dc9fc1']
const heights = [1.32, 0.92, 0.68, 0.44, 0.32]
const hits = [-1, -1, -1, -1, -1]

function Step({
  model,
  c,
  index,
  rank,
  slot,
  lit,
  count,
  visible,
}: {
  model: Model
  c: Creature
  index: number
  rank: number
  slot: number
  lit:boolean
  count: number
  visible: boolean
}) {
  const { r, skin } = model
  const root = useRef<Group>(null!),
    body = useRef<Group>(null!),
    pose = useRef<Group>(null!)
  const still = matchMedia('(prefers-reduced-motion:reduce)').matches
  const height = heights[rank]
  const { width, height: available } = useThree((s) => s.size)
  const spacing = width / (count * Math.min(width / (count * 2.5), available / 3.8))
  // The old race has four physical lanes. Exhibition models cancel their lane offset.
  const laneIndex = index % 4
  const t = useRef(0)
  useFrame((_, dt) => {
    const age = (t.current += Math.min(dt, 0.1))
    const phase = Math.max(0, age - 0.08 * (3 - rank))
    root.current.position.y = still ? 0 : -height * Math.cos(phase * 13) * Math.exp(-phase * 6)
    body.current.position.y = height + .08 + (lit && !still ? .34 * Math.abs(Math.sin(age * 6)) : 0)
    pose.current.position.set(-r.x, -lane(r, laneIndex), 0)
    body.current.rotation.z = rank === 3 ? -0.24 : still ? 0 : 0.045 * Math.sin(age * 4 + rank)
    body.current.scale.y = rank === 3 ? 0.68 + (!still ? 0.04 * Math.cos(age * 3) : 0) : 1
  }, -1)
  return (
    <group ref={root} position-x={(slot - (count - 1) / 2) * spacing}>
      <mesh position-y={height / 2}>
        <boxGeometry args={[spacing - 0.08, height, 1.65]} />
        <meshStandardMaterial color={colors[rank]} emissive={lit?'#ffc54a':'#000000'} emissiveIntensity={.9}/>
      </mesh>
      <mesh position-y={height}>
        <boxGeometry args={[spacing - 0.04, 0.09, 1.72]} />
        <meshStandardMaterial color="#fff7df" />
      </mesh>
      <group visible={visible} ref={body} position-y={height + 0.08} rotation-y={rank === 3 ? -0.34 : -0.54}>
        <group rotation-x={-Math.PI / 2} scale={Math.min(1, 0.93 / Math.max(0.7, r.meta.z0))}>
          <group ref={pose}>
          <Clay exhibition r={r} c={c} index={laneIndex} skin={skin} still={still} hits={hits} />
          </group>
        </group>
      </group>
    </group>
  )
}

type StageProps = { team: Creature[]; order: number[]; spotlight: number; shown: number }
function Stage({ team, order, spotlight, shown }: StageProps) {
  const models = useModels(team)
  const { width, height } = useThree((s) => s.size)
  return (
    <>
      <hemisphereLight args={['#fff8df', '#ffd5b5', 1.9]} />
      <directionalLight position={[4, 6, 5]} intensity={2.1} />
      <directionalLight position={[-2, 2, -4]} intensity={2} color="#b0e6ff" />
      {models && (
        <group
          rotation-x={0.12}
          scale={Math.min(width / (order.length * 2.5), height / 3.8) / 46}
          position-y={(-height * 0.435) / 46}
        >
          {places(order.length).map((rank, slot) => {
            const index = order[rank]
            return (
              <Step key={rank} model={models[index]} c={team[index]} index={index} slot={slot} rank={rank} lit={spotlight===rank}
                count={order.length} visible={reveal(order.length).indexOf(rank) < shown}/>
            )
          })}
        </group>
      )}
    </>
  )
}

export function Podium({ team, order,spotlight,hear, shown, labels, frame, points }: StageProps & {
  hear?:()=>void; labels?:string[]; frame: RefObject<HTMLCanvasElement | null>; points?: number[]
}) {
  const slots = places(order.length)
  const gridTemplateColumns = `repeat(${slots.length}, minmax(0, 1fr))`
  return (
    <div className="rostrum">
      <Recovery
        fallback={
          <div className="paper-stand" style={{gridTemplateColumns}}>
            {slots.map((rank) => (
              <img key={rank} src={team[order[rank]].doodle} alt={team[order[rank]].name} />
            ))}
          </div>
        }
      >
        <Canvas
          ref={frame}
          gl={{preserveDrawingBuffer:true}}
          resize={{ offsetSize: true }}
          orthographic
          camera={{ position: [0, 0, 13], zoom: 46 }}
          dpr={2}
          frameloop={matchMedia('(prefers-reduced-motion: reduce)').matches ? 'demand' : 'always'}
        >
          <Stage team={team} order={order} spotlight={spotlight} shown={shown}/>
        </Canvas>
      </Recovery>
      <div className="medals" style={{gridTemplateColumns}}>
        {slots.map(rank => {
          const i = order[rank]
          return <span key={rank} className={spotlight === rank ? 'lit' : ''}
            style={{visibility: reveal(order.length).indexOf(rank) < shown ? 'visible' : 'hidden'}}>
            <img src={team[i].doodle} alt="Original drawing"/>
            <b style={{ background: colors[rank] }}>{placeName(rank)}</b>
            <span>{labels?.[i] ?? (i === 0 ? 'You' : team[i].name)}</span>
            {points && <strong>+{points[rank]}</strong>}
          </span>
        })}
      </div>
      {(team[0].call?.recorded||team[0].call?.generated)&&<button className="hear-again" disabled={!hear} onClick={hear}>Hear it again</button>}
    </div>
  )
}
