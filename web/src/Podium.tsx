import { useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import type { Group } from 'three'
import { Clay } from './Track'
import { useModels, type Model } from './Toy'
import { lane } from './Snowplay'
import { ordinal, type Creature } from './game'
import { Recovery } from './Recovery'

const places = [1, 0, 2, 3]
const colors = ['#ffb822', '#95c4ca', '#ed8555', '#86ad7e']
const heights = [1.32, 0.92, 0.68, 0.44]
const hits = [-1, -1, -1, -1]

function Step({
  model,
  c,
  index,
  rank,
  slot,
  lit,
}: {
  model: Model
  c: Creature
  index: number
  rank: number
  slot: number
  lit:boolean
}) {
  const { r, skin } = model
  const root = useRef<Group>(null!),
    body = useRef<Group>(null!),
    pose = useRef<Group>(null!)
  const still = matchMedia('(prefers-reduced-motion:reduce)').matches
  const height = heights[rank]
  const { width, height: available } = useThree((s) => s.size)
  const spacing = width / (4 * Math.min(width / 9.6, available / 3.8))
  const t = useRef(0)
  useFrame((_, dt) => {
    const age = (t.current += Math.min(dt, 0.1))
    const phase = Math.max(0, age - 0.08 * (3 - rank))
    root.current.position.y = still ? 0 : -height * Math.cos(phase * 13) * Math.exp(-phase * 6)
    body.current.position.y=height+.08+(lit&&!still?.34*Math.abs(Math.sin(age*6)):0)
    pose.current.position.set(-r.x, -lane(r, index), 0)
    body.current.rotation.z = rank === 3 ? -0.24 : still ? 0 : 0.045 * Math.sin(age * 4 + rank)
    body.current.scale.y = rank === 3 ? 0.68 + (!still ? 0.04 * Math.cos(age * 3) : 0) : 1
  }, -1)
  return (
    <group ref={root} position-x={(slot - 1.5) * spacing}>
      <mesh position-y={height / 2}>
        <boxGeometry args={[spacing - 0.08, height, 1.65]} />
        <meshStandardMaterial color={colors[rank]} emissive={lit?'#ffc54a':'#000000'} emissiveIntensity={.9}/>
      </mesh>
      <mesh position-y={height}>
        <boxGeometry args={[spacing - 0.04, 0.09, 1.72]} />
        <meshStandardMaterial color="#fff7df" />
      </mesh>
      <group ref={body} position-y={height + 0.08} rotation-y={rank === 3 ? -0.34 : -0.54}>
        <group rotation-x={-Math.PI / 2} scale={Math.min(1, 0.93 / Math.max(0.7, r.meta.z0))}>
          <group ref={pose}>
          <Clay exhibition r={r} c={c} index={index} skin={skin} still={still} hits={hits} />
          </group>
        </group>
      </group>
    </group>
  )
}

function Stage({ team, order, spotlight }: { team: Creature[]; order: number[];spotlight:number }) {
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
          scale={Math.min(width / 9.6, height / 3.8) / 46}
          position-y={(-height * 0.435) / 46}
        >
          {places.map((rank, slot) => {
            const index = order[rank]
            return (
              <Step key={rank} model={models[index]} c={team[index]} index={index} slot={slot} rank={rank} lit={spotlight===rank}/>
            )
          })}
        </group>
      )}
    </>
  )
}

export function Podium({ team, order,spotlight,hear }: { team: Creature[]; order: number[];spotlight:number;hear?:()=>void }) {
  return (
    <div className="rostrum">
      <Recovery
        fallback={
          <div className="paper-stand">
            {places.map((rank) => (
              <img key={rank} src={team[order[rank]].doodle} alt={team[order[rank]].name} />
            ))}
          </div>
        }
      >
        <Canvas
          resize={{ offsetSize: true }}
          orthographic
          camera={{ position: [0, 0, 13], zoom: 46 }}
          dpr={1}
          frameloop={matchMedia('(prefers-reduced-motion: reduce)').matches ? 'demand' : 'always'}
        >
          <Stage team={team} order={order} spotlight={spotlight}/>
        </Canvas>
      </Recovery>
      {spotlight>=0&&<span className="solo" style={{left:`${12.5+25*places.indexOf(spotlight)}%`}}>
        {spotlight===3?'And from the back of the field...':`${ordinal[spotlight]}! ${team[order[spotlight]].name}`}
      </span>}
      {(team[0].call?.recorded||team[0].call?.generated)&&<button className="hear-again" disabled={!hear} onClick={hear}>Hear it again</button>}
      <div className="medals">
        {places.map((rank) => (
          <span key={rank}>
            <b style={{ background: colors[rank] }}>{ordinal[rank]}</b>{' '}
            {order[rank] === 0 ? 'You' : team[order[rank]].name}
          </span>
        ))}
      </div>
    </div>
  )
}
