import type { Racer, RacerEvent } from '../sim.js'
import type { Pose } from '../room'
import type { Road } from './course.js'
/** i: the racer it happened to. A shove also says with whom. again: an animal taken over after the line; only the room needs to hear it. */
export type RaceEvent = (RacerEvent | { type: 'shove'; with: number } | { type: 'snow'; by: number } | { type: 'finish'; time: number; again: true }) & { i: number }
export type Input = { throttle?: number; steer?: number; jump?: boolean; sprint?: boolean }
/** A race shared with other phones. RoomClient has all of these but `late`; party/link.ts puts them together. */
export type Net = {
  /** The race was already on when this phone came. */
  late?: boolean
  /** Does this phone simulate that animal? It may change at any moment. */
  drives(i: number): boolean
  /** Where to draw an animal driven elsewhere, and its newest pose. */
  pose(i: number): Pose | undefined
  latest(i: number): Pose | undefined
  /** Seconds since its driver was heard. */
  quiet(i: number): number
}
export type Race = {
  racers: Racer[]
  road: Road
  me: number
  /** Race seconds simulated so far. */
  readonly time: number
  /** Slow phones: computer racers this many metres from me or more run on without physics. Infinity: none. */
  reach: number
  step(clock: number, input?: Input): RaceEvent[]
  others(seconds: number): RaceEvent[]
  order(): number[]
  out(i: number): Pose
  tell(i: number, type: string, colour?: number): void
  deafen(i: number): void
}
export function shove(a: Racer, b: Racer, tie?: number): [number, number]
export function makeRace(racers: Racer[], road: Road, options?: { me?: number; bots?: (number | undefined)[]; seed?: number; net?: Net }): Race
