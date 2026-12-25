// One heat from the countdown to the result: the clock, places, landings, throws and splits. No pictures and no sound here.
import type { Finish } from '../game'
import type { Racer } from '../sim.js'
import { COURSES, type CourseDef, type Road } from './course.js'
import { dice } from './driver.js'
import { mix } from './mix.js'
import { makeRace, type Input, type Net, type RaceEvent } from './race.js'

export type World = 'desert' | 'mountain'
export const LIMIT = 120, AFTER = 4 // seconds until the course closes, and from the line to the result
const FLIGHT = 0.65, BALLS = 3, REACH = 14

/** land: power 0 to 1. toss: i throws at `at`. snow: the ball hits i. miss: it lands beside i. place: i is me. */
export type HeatEvent =
  | RaceEvent
  | { i: number; type: 'land'; power: number }
  | { i: number; type: 'toss'; at: number }
  | { i: number; type: 'ammo' }
  | { i: number; type: 'snow' | 'miss'; by: number }
  | { i: number; type: 'place'; from: number; to: number }
type Flight = { target: number; t: number }

/** The world that suits the ground a creature was trained for. */
export function worldFor(track: [string, number][]): World {
  const cold = track.reduce((sum, [world, metres]) => sum + (world === 'snow' || world === 'ice' ? metres : -metres), 0)
  return cold > 0 ? 'mountain' : 'desert'
}
/** ?course= and ?seed= win. fixed: without a seed, the hand-made course instead of a random one. */
export function chooseCourse(query: URLSearchParams, world: World, random = Math.random, fixed = false): CourseDef & { seed?: number } {
  const asked = query.get('course'), seed = query.get('seed') ?? '', id = asked === 'desert' || asked === 'mountain' ? asked : world
  if (fixed && !seed) return COURSES[id]
  try { return mix(id, /^\d{1,9}$/.test(seed) ? +seed : Math.floor(random() * 1e6)) } catch { return COURSES[id] }
}

/** net: a race in a room. It has no result of its own, as the room decides that, and it goes on after my finish. start: the clock, below 0 before GO. */
export function makeHeat(racers: Racer[], road: Road, { me = 0, bots, seed = 1, limit = LIMIT, net, start = -3 }: {
  me?: number; bots?: (number | undefined)[]; seed?: number; limit?: number; net?: Net; start?: number
} = {}) {
  const skills = bots ?? racers.map((_, i) => (i === me ? undefined : [0.92, 0.7, 0.54, 0.8][(i + 3) % 4]))
  const race = makeRace(racers, road, { me, bots: skills, seed, net }), mine = racers[me], rand = dice(seed + 77)
  const top = racers.map(() => 0), ammo = racers.map(() => BALLS), flights: (Flight | null)[] = racers.map(() => null)
  const splits: Finish['splits'] = []
  let clock = start, order = race.order(), place = order.indexOf(me) + 1, world = mine.world, from = 0, botThrow = Math.max(0, start) + 5 + 3 * rand(), result: Finish | undefined

  /** The nearest racer ahead that is worth a throw. */
  function target(i: number) {
    const r = racers[i]
    let best = -1
    racers.forEach((o, j) => {
      const ahead = o.s - r.s
      if (j !== i && o.finishedAt === null && ahead > 0.4 && ahead < REACH && (best < 0 || o.s < racers[best].s)) best = j
    })
    return best
  }
  /** Throws a ball at the racer just ahead. False when there is nothing to throw or nobody to throw at. */
  function toss(i = me) {
    const j = target(i)
    if (j < 0 || clock <= 0 || !ammo[i] || flights[i] || racers[i].finishedAt !== null) return false
    ammo[i]--
    flights[i] = { target: j, t: 0 }
    thrown.push({ i, type: 'toss', at: j })
    return true
  }
  /** Somebody on another phone threw. */
  function incoming(i: number, j: number) {
    if (racers[i]?.remote && racers[j] && i !== j) flights[i] = { target: j, t: 0 }
  }
  let thrown: HeatEvent[] = []

  function step(dt: number, input: Input = {}) {
    if (result) return []
    clock += dt
    if (clock < 0) return []
    const events: HeatEvent[] = race.step(clock, input)
    for (let n = 0; n < 4 && race.time + mine.meta.dt <= clock; n++) events.push(...race.step(clock, input)) // after a very long picture
    if (net) events.push(...race.others(dt))
    if (clock > botThrow) {
      const throwers = racers.map((_, i) => i).filter((i) => i !== me && !racers[i].remote && target(i) >= 0)
      if (throwers.length) toss(throwers[Math.floor(rand() * throwers.length)])
      botThrow = clock + 5 + 4 * rand()
    }
    events.push(...thrown)
    thrown = []
    racers.forEach((r, i) => {
      const up = r.high - r.meta.z0
      if (up > 0.42) top[i] = Math.max(top[i], up)
      else if (top[i] && up < 0.07) { events.push({ i, type: 'land', power: Math.min(1, top[i]) }); top[i] = 0 }
      const flight = flights[i]
      if (!flight || (flight.t += dt / FLIGHT) < 1) return
      flights[i] = null
      const o = racers[flight.target], fair = o.finishedAt === null && o.hitWait <= 0 && o.ghost <= 0 // never two knocks in a row
      // A driver decides about its own animal only. Here a remote one just looks hit, and what its driver says a moment later is not shown twice.
      if (fair && o.remote) race.deafen(flight.target)
      else if (fair) { o.push(-1.4, Math.sign(o.side - r.side) * 0.45, 1.5); race.tell(flight.target, 'snow') }
      events.push({ i: flight.target, type: fair ? 'snow' : 'miss', by: i })
    })
    for (const e of [...events]) {
      if (e.type !== 'terrain' && e.type !== 'finish') continue
      if (e.type === 'terrain' && ammo[e.i] < BALLS) { ammo[e.i] = BALLS; events.push({ i: e.i, type: 'ammo' }) }
      if (e.i !== me || (e.type === 'terrain' && mine.finishedAt !== null)) continue
      const now = e.type === 'finish' ? mine.finishedAt! : race.time
      splits.push({ world, gear: mine.gear, seconds: now - from })
      from = now
      world = mine.world
    }
    order = race.order()
    const next = order.indexOf(me) + 1
    if (next !== place && mine.finishedAt === null) events.push({ i: me, type: 'place', from: place, to: next })
    place = next
    if (net) return events
    if (mine.finishedAt !== null && clock > mine.finishedAt + AFTER) result = { place, time: mine.finishedAt, falls: mine.falls, splits, order }
    else if (mine.finishedAt === null && clock >= limit) {
      splits.push({ world, gear: mine.gear, seconds: limit - from })
      result = { dnf: true, place: racers.length, time: limit, falls: mine.falls, splits, order: [...order.filter((i) => i !== me), me] }
    }
    return events
  }
  return {
    race, racers, road, me, ammo, flights, step, toss, incoming, target,
    get clock() { return clock },
    get order() { return order },
    get place() { return place },
    get result() { return result },
    /** Seconds the picture is ahead of the physics, which moves in steps of 5 ms. Without this the runner shivers. */
    get lead() { return clock < 0 ? 0 : Math.max(0, Math.min(mine.meta.dt, clock - race.time)) },
    /** The race second to draw. */
    get now() { return clock < 0 ? clock : race.time + this.lead },
  }
}
export type Heat = ReturnType<typeof makeHeat>
