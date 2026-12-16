import { useEffect, useState } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import type { Object3D } from 'three'
import { Racer } from './sim.js'
import { physics, type Creature } from './game'

type Toy = { object3D: Object3D; update: () => void; dispose: () => void }
type Module = { makeDoodleSkin: (png: string, plan: Creature['plan'], racer: Racer) => Promise<Toy | null> }
// The skin pipeline is optional; the standard clay body remains playable during handoff.
const [loadToy] = Object.values(import.meta.glob<Module>('./doodle-skin.js'))
export function useToy(c: Creature, r: Racer) {
  const [toy, set] = useState<Toy | null>(null)
  useEffect(() => {
    if (!loadToy || !c.doodle) return
    let stopped = false,
      attached: Toy | null = null
    async function attach() {
      try {
        const { makeDoodleSkin } = await loadToy()
        if (stopped) return
        const model = await makeDoodleSkin(c.doodle, c.plan, r)
        if (stopped) model?.dispose()
        else {
          attached = model
          set(model)
        }
      } catch {
        /* Keep the clay fallback if the drawing cannot be inflated. */
      }
    }
    void attach()
    return () => {
      stopped = true
      attached?.dispose()
    }
  }, [r, c])
  useFrame(() => toy?.update())
  return toy
}
function Preview({ c, r }: { c: Creature; r: Racer }) {
  const toy = useToy(c, r)
  return (
    <group rotation-x={-Math.PI / 2} position-y={-r.meta.z0 * 0.65}>
      {toy ? <primitive object={toy.object3D} /> : null}
    </group>
  )
}
export function HatchingToy({ c }: { c: Creature }) {
  const [rig, set] = useState<Racer>()
  useEffect(() => {
    if (!loadToy) return
    let stopped = false,
      r: Racer | undefined
    physics.then((mj) => {
      if (!stopped) {
        r = new Racer(mj, c)
        set(r)
      }
    })
    return () => {
      stopped = true
      r?.dispose()
    }
  }, [c])
  if (!rig) return null
  return (
    <div className="toy">
      <Canvas camera={{ position: [2, 1, 3], fov: 33 }} dpr={[1, 1.5]}>
        <ambientLight intensity={1.45} />
        <directionalLight position={[2, 4, 2]} intensity={2} />
        <Preview c={c} r={rig} />
      </Canvas>
      <div className="egg">
        <i />
        <i />
      </div>
    </div>
  )
}
