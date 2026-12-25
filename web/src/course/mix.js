// A new course for every race. The room sends one number and every phone builds the same road from it.
import { COURSES, road } from './course.js'

/** Metres of road each kind needs before and after its place, a little more than it can touch. */
export const REACH = {
  pots: [-1, 1], cart: [-1, 3.6], boulder: [-1.4, 1.4], geyser: [-1.2, 1.2], beetle: [-1.4, 1.4], buckets: [-1.1, 1.1],
  boots: [-1.1, 2.7], logs: [-3.8, 3.8], lift: [-1, 1], zipper: [-1.1, 1.1], plough: [-5.8, 9], snowball: [-12.7, 10.7],
}
const WORLDS = {
  desert: { name: 'Sun Beetle Canyon', main: 'sand', patch: 'mud', kinds: ['pots', 'cart', 'boulder', 'geyser', 'beetle', 'buckets', 'logs'] },
  mountain: { name: 'Last Lift', main: 'snow', patch: 'ice', kinds: ['boots', 'logs', 'lift', 'zipper', 'plough', 'snowball', 'boulder'] },
  jungle: { name: COURSES.jungle.name, main: 'grass', patch: 'mud', kinds: ['boulder', 'pots', 'logs', 'beetle', 'geyser'] },
  candy: { name: COURSES.candy.name, main: 'jelly', patch: 'sand', kinds: ['pots', 'geyser', 'boulder', 'buckets', 'logs'] },
}
/** Small seeded random numbers (mulberry32). */
function dice(seed) {
  return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}
function draft(world, rand) {
  const w = WORLDS[world], pick = (list) => list[Math.floor(rand() * list.length)], sections = [[8, 0, 0, w.main]]
  const n = 6, wet = 1 + Math.floor(rand() * (n - 2))
  let way = rand() < 0.5 ? 1 : -1, z = 0
  for (let i = 0; i < n; i++) {
    const length = pick([12, 14, 16]), turn = way * pick([15, 25, 35, 45])
    const rise = i === wet ? 0 : z > 0.5 && rand() < 0.6 ? -pick([0.6, 1, 1.2]) : pick([0, 0.6, 1])
    sections.push([length, turn, rise, i === wet ? w.patch : w.main]); z += rise
    if (rand() < 0.8) way = -way
  }
  sections.push([10, 0, 0, w.main])
  const r = road({ width: 10, sections, obstacles: [] }), obstacles = []
  let free = 11, last
  while (obstacles.length < 8) {
    const fits = w.kinds.filter((kind) => {
      const s = Math.ceil(free - REACH[kind][0]), end = s + REACH[kind][1]
      if (kind === last || end + 2 > r.length - 1) return false
      if (kind === 'zipper') return r.surface(s - 1) === 'ice' && r.surface(end) === 'ice'
      if (kind === 'snowball') return obstacles.every((o) => o.kind !== kind) && r.at(end).z < r.at(s + REACH[kind][0]).z - 0.4
      return true
    })
    if (!fits.length) { if (free > r.length - 6) break; free += 2; continue }
    // Kinds not seen yet come first, so a race shows as many as it can.
    const fresh = fits.filter((kind) => obstacles.every((o) => o.kind !== kind)), kind = pick(fresh.length ? fresh : fits)
    const s = Math.ceil(free - REACH[kind][0])
    obstacles.push({ kind, s }); last = kind; free = s + REACH[kind][1] + 5 + Math.floor(rand() * 4)
  }
  return { id: world, name: w.name, width: 10, sections, obstacles }
}
/** The road never comes near itself and has enough on it. draft() already keeps bends and hills gentle. */
function good(c) {
  if (c.obstacles.length < 5) return false
  const { points: P, length } = road(c)
  if (length < 84 || length > 110) return false
  for (let i = 0; i < P.length; i += 4) for (let j = i + 76; j < P.length; j += 4) if (Math.hypot(P[i].x - P[j].x, P[i].y - P[j].y) < c.width + 3) return false
  return true
}
/** The same world and seed give the same course on every phone. */
export function mix(world, seed) {
  const rand = dice(seed)
  for (let i = 0; i < 200; i++) { const c = draft(world, rand); if (good(c)) return { ...c, seed } }
  throw new Error(`no course for ${world} ${seed}`)
}
