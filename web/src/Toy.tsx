import { useEffect, useState } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { Racer } from './sim.js'
import type { Creature } from './game'
import { physics } from './engine'
import type { DoodleSkin } from './doodle-skin.js'
import { useClay } from './Sculpture'

export type Model = { r: Racer; skin: DoodleSkin | null; dispose: () => void }
export async function makeModel(c: Creature): Promise<Model> {
  const r = new Racer(await physics, c)
  let skin: DoodleSkin | null = null
  try {
    const { makeDoodleSkin } = await import('./doodle-skin.js')
    skin = await makeDoodleSkin(c.doodle, c.plan, r)
  } catch {
    // A drawing that cannot bind still races with the physical clay shapes.
  }
  return {
    r,
    skin,
    dispose() {
      try {
        skin?.dispose()
      } finally {
        r.dispose()
      }
    },
  }
}

// Don't release WASM while the asynchronous skin builder still reads its poses.
export function useModels(team: Creature[]) {
  const [models, set] = useState<Model[]>()
  const [error, fail] = useState<Error>()
  useEffect(() => {
    let active = true
    const owned: Model[] = []
    Promise.all(
      team.map(async (c) => {
        const model = await makeModel(c)
        if (active) owned.push(model)
        else model.dispose()
        return model
      }),
    ).then(
      (result) => {
        if (active) set(result)
      },
      (err) => {
        if (active) fail(err)
      },
    )
    return () => {
      active = false
      owned.forEach((m) => m.dispose())
    }
  }, [team])
  if (error) throw error
  return models
}

function Preview({ model, c }: { model: Model; c: Creature }) {
  const skin = useClay(c, model.r) ?? model.skin
  useFrame(() => skin?.update())
  return (
    <group rotation-x={-Math.PI / 2} position-y={-model.r.meta.z0 * 0.72}>
      {skin && <primitive object={skin.object3D} dispose={null} />}
    </group>
  )
}

export function HatchingToy({ c }: { c: Creature }) {
  const [team] = useState(() => [c])
  const model = useModels(team)?.[0]
  if (!model?.skin) return <img src={c.doodle} alt="Your drawing" />
  return (
    <div className="hatchling" aria-label="Your drawing in 3D">
      <Canvas camera={{ position: [1.55, 0.6, 3.5], fov: 35 }} dpr={1} frameloop="demand">
        <ambientLight intensity={1.55} />
        <directionalLight position={[3, 4, 2]} intensity={2.1} />
        <Preview model={model} c={c} />
      </Canvas>
      <div className="egg">
        <i />
        <i />
      </div>
    </div>
  )
}
