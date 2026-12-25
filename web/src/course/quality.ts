// Picture quality that follows the phone. The race clock is never touched. Idea from Boris Bikes' pace.js, by way of scene/follow.ts.
import type { Level } from './scene/follow'

/** From best to lightest. dpr: most picture dots per screen dot. */
export const RUNGS: { level: Level; dpr: number }[] = [
  { level: 2, dpr: 1.5 }, { level: 2, dpr: 1.1 }, { level: 1, dpr: 1 }, { level: 0, dpr: 0.9 }, { level: 0, dpr: 0.7 },
]
const MIDDLE = 2

/** Tell it how long every picture took, in ms; it answers which rung to use. */
export function ladder(start = 0) {
  let rung = start, skip = 20, spent = 0, good = 0, before = 0, climbed = 0, ceiling = 0, settled = false
  const times: number[] = []
  return (ms: number) => {
    if (skip-- > 0 || settled) return rung
    times.push(ms)
    if ((spent += ms) < 1200 || times.length < 12) return rung
    times.sort((a, b) => a - b)
    const middle = times[times.length >> 1], slow = middle > 21
    good = times[Math.floor(times.length * 0.9)] < 18.5 ? good + 1 : 0
    spent = times.length = 0
    if (slow && rung < RUNGS.length - 1) {
      if (climbed) ceiling = rung + 1 // that step was too heavy: never again this race
      before ||= middle
      rung = Math.min(RUNGS.length - 1, rung + (middle > 34 ? 2 : 1)) // very slow: two at once, as a new scene takes a moment to build
      skip = 12
    } else if (before && slow && middle < 36 && middle > 0.9 * before) {
      rung = MIDDLE // nothing helped and it is a steady 30 a second: the phone holds us at this rate, so look good at it
      settled = true
    } else if (good >= 6 && rung > ceiling) {
      climbed++
      good = 0
      rung--
      skip = 12
    }
    return rung
  }
}

/** How near a computer racer must be to get real physics, from a fast phone to the slowest. */
export const REACH = [Infinity, 16, 8, 0]
/** The race clock never waits, so when the race's own work eats too much of every second there has to be less of it.
 *  Tell it the ms spent on the race and the ms that passed. first: the share expected before the start. */
export function budget(first = 0) {
  let rung = first > 0.7 ? 2 : first > 0.4 ? 1 : 0, work = 0, passed = 0, calm = 0
  return (ms: number, real: number) => {
    work += ms
    passed += real
    if (passed < 500 && work < 200) return REACH[rung] // 200 ms of work is too much for half a second however it ends, so do not wait for it
    const share = work / Math.max(500, passed)
    work = passed = 0
    calm = share < 0.12 ? calm + 1 : 0
    if (share >= 0.4) rung = Math.min(REACH.length - 1, rung + (share > 0.7 ? 2 : 1)) // far too slow: two at once
    else if (calm >= 12 && rung > 0) { rung--; calm = 0 }
    return REACH[rung]
  }
}
