import type { MainModule, MjModel, MjData } from '@mujoco/mujoco'
import type { Creature } from './game'
export type Obstacle = {
  id: number
  x: number
  side: number
  kind: 'bauble' | 'cane' | 'snowball'
  position: [number, number, number]
  quaternion: [number, number, number, number]
  size: number[]
}
export type Obstacle = {
  id: number
  kind: 'bauble' | 'snowball' | 'cane'
  x: number
  size: number[]
  side: number
}
export class Racer {
  constructor(m: MainModule, c: Creature)
  model: MjModel
  data: MjData
  x: number
  y: number
  time: number
  speed: number
  progress: number
  world: string
  finishX: number
  edges: number[]
  gears: Creature['gears']
  gear: number
  falls: number
  stamina: number
  ghost: number
  autopilot(seconds: number, skill: number): { throttle: number; gear: number }
  finishedAt: number | null
  meta: Creature['race']['meta']
  segment(): number
  reset(): void
  obstacles(): Obstacle[]
  threat(reach?: number): (Obstacle & { distance: number; clear: boolean }) | null
  push(vx: number, vy: number, vz: number): void
  shapes(): { geom: number; body: number; kind: string; radius: number; halfLength: number }[]
  update(
    dt: number,
    c: { throttle: number; gear: number; steer?: number; sprint?: boolean; jump?: boolean },
  ): { type: string; id?: number; kind?: Obstacle['kind'] }[]
  obstacles(): (Obstacle & {
    position: [number, number, number]
    quaternion: [number, number, number, number]
  })[]
  threat(reach?: number): (Obstacle & { distance: number; clear: boolean }) | null
  push(vx: number, vy: number, vz?: number): void
  autopilot(seconds: number, skill?: number): { throttle: number; gear: number }
  dazed: number
  ghost: number
  dispose(): void
}
