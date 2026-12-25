import type { MainModule, MjModel, MjData } from '@mujoco/mujoco'
import type { Creature } from './game'
import type { Kind, Place, Road, Surface } from './course/course.js'
/** What is on the old straight track. The new road has its own obstacles: see course/course.d.ts. */
export type Obstacle = {
  id: number
  kind: 'bauble' | 'snowball' | 'cane'
  x: number
  size: number[]
  side: number
}
/** What a driver holds down. steer: 1 is left, -1 is right. On a road the gear changes by itself when left out. */
export type Buttons = { throttle?: number; gear?: number; steer?: number; sprint?: boolean; jump?: boolean }
export type RacerEvent = {
  type: 'gear' | 'jump' | 'terrain' | 'finish' | 'hit' | 'fall' | 'up' | 'boost' | 'launch' | 'paint'
  id?: number
  kind?: Obstacle['kind'] | Kind
  colour?: number // of paint: which bucket
  gear?: number
  world?: string
  time?: number
}
/** A creature with a road races on that road, from `side` metres left of the middle. Without one it runs on the old straight track. */
export type Entrant = Omit<Creature, 'race'> & { race: Creature['race'] & { road?: Road; side?: number } }
export class Racer {
  constructor(m: MainModule, c: Entrant)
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
  wind: number
  finishedAt: number | null
  meta: Creature['race']['meta'] & { dt: number; bodies: number; legs: number }
  segment(): number
  reset(): void
  shapes(): { geom: number; body: number; kind: string; radius: number; halfLength: number }[]
  step(c: Buttons): void
  update(dt: number, c: Buttons): RacerEvent[]
  obstacles(): (Obstacle & {
    position: [number, number, number]
    quaternion: [number, number, number, number]
  })[]
  threat(reach?: number): (Obstacle & { distance: number; clear: boolean }) | null
  push(vx: number, vy: number, vz?: number): void
  autopilot(seconds: number, skill?: number, seed?: number): { throttle: number; gear: number; steer?: number; sprint?: boolean }
  dazed: number
  downFor: number
  hitWait: number
  ghost: number
  hitsBy: Record<number, number>
  events: RacerEvent[]
  dispose(): void
  /** Metres along the road and metres left of its middle. */
  s: number
  side: number

  // Below: only on a road.
  road?: Road
  /** The road under the body: p is the place, f along, l left, n up. */
  g: { p: Place; fx: number; fy: number; fz: number; lx: number; ly: number; nx: number; ny: number; nz: number }
  /** Metres from the road up to the middle of the body. */
  high: number
  girth: number
  half: number
  pace: number
  /** Seconds that fresh paint still sticks, and which bucket it came from. */
  painted: number
  dye: number
  steer: number
  boost: number
  sprinting: boolean
  /** Race second of the last change of ground. */
  borderAt: number
  best: number
  nudge: [number, number]
  passes: Record<number, number>
  remote: boolean
  poseOut(index?: number): ArrayBuffer
  poseIn(buffer: ArrayBuffer): boolean
  show(t: number): void
  takeOver(): void
  glide(ticks: number): void
}
export type { Surface }
