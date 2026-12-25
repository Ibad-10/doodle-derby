import type { Racer, RacerEvent } from '../sim.js'
import type { Road } from './course.js'
/** i: the racer it happened to. A shove also says with whom. */
export type RaceEvent = (RacerEvent | { type: 'shove'; with: number }) & { i: number }
export type Input = { steer?: number; jump?: boolean; sprint?: boolean }
export type Race = {
  racers: Racer[]
  road: Road
  me: number
  /** Race seconds simulated so far. */
  readonly time: number
  /** Slow phones: computer racers this many metres from me or more run on without physics. Infinity: none. */
  reach: number
  step(clock: number, input?: Input): RaceEvent[]
  order(): number[]
  adopt(i: number, level?: number): void
}
export function shove(a: Racer, b: Racer, tie?: number): [number, number]
export function makeRace(racers: Racer[], road: Road, options?: { me?: number; bots?: (number | undefined)[]; seed?: number }): Race
