// The computer drivers. Same racer, same seed, same choices. They look a few seconds ahead with pose(), like a player does.
import { area, gap, pose } from './obstacles.js'
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))
const SIDES = [-3.8, -2.85, -1.9, -0.95, 0, 0.95, 1.9, 2.85, 3.8], LOOK = 2.5, TICK = 0.16

/** Small seeded random numbers, 0 to 1. */
export function dice(seed) {
  let a = (seed * 2654435761) >>> 0
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}

/** The obstacles a racer can meet soon, with their places at each coming moment. late: a bot that misjudges the timing. */
function ahead(r, speed, skip, late = 0) {
  const near = r.road.obstacles.filter((o) => { const [a, b] = area(o); return b > r.s - 0.6 && a < r.s + speed * LOOK + 1.2 && !skip?.[o.id] && !(r.passes[o.id] > r.time + 0.5) })
  const times = Array.from({ length: Math.ceil(LOOK / TICK) }, (_, i) => (i + 1) * TICK)
  return near.map((o) => ({ o, at: times.map((t) => ({ t, parts: pose(o, r.time + t + late) })) }))
}
/** Follows one way through them: when it bumps into something, how close it comes, and whether it meets a jump pad. */
function follow(r, near, goal, speed) {
  const across = 0.35 + 0.45 * speed, wide = r.girth + 0.12
  let hit = null, tight = 1, pad = false
  for (const { o, at } of near) for (const { t, parts } of at) {
    if (hit && t >= hit.in) break
    const g = r.road.at(r.s + speed * t, r.side + clamp(goal - r.side, -across * t, across * t))
    for (let i = 0; i < parts.length; i++) {
      const part = o.parts[i]
      if (part.role === 'show') continue
      const d = gap(part, parts[i], g.x, g.y, g.z + 0.4) - wide
      if (part.role === 'launch') pad ||= d < -0.1
      else if (d < 0) { hit = { o, in: t }; break } else tight = Math.min(tight, d)
    }
  }
  return { hit, tight, pad }
}
/** What this racer will bump into on its present line within 2.5 s, and the way to step: { kind, id, in, way: 1 left, -1 right }. */
export function foresee(r) {
  const speed = Math.max(0.8, r.pace), near = ahead(r, speed), { hit } = follow(r, near, r.side, speed)
  if (!hit) return null
  const free = SIDES.filter((side) => !follow(r, near, side, speed).hit).sort((a, b) => Math.abs(a - r.side) - Math.abs(b - r.side))[0]
  return { kind: hit.o.kind, id: hit.o.id, in: hit.in, way: free === undefined ? 0 : Math.sign(free - r.side) }
}

/** skill 0 to 1: how often it looks up in time, and how hard it runs. Call once per control tick; it returns the same buttons a player has. */
export function makeDriver(r, { skill = 0.7, seed = 1 } = {}) {
  const rand = dice(seed + 1), asleep = r.road.obstacles.map(() => rand() < (1 - skill) * 0.55), late = r.road.obstacles.map(() => (rand() - 0.5) * (1 - skill))
  let next = 0, goal = r.side, slow = 1, waited = 0, world = r.world, tapAt = -1, resting = false
  function plan() {
    const speed = Math.max(0.9, r.pace), near = ahead(r, speed, asleep, late[0])
    if (!near.length) { goal = clamp(goal, -3.6, 3.6); slow = 1; waited = 0; return }
    let best = Infinity
    for (const v of waited < 2.5 ? [1, 0.45, 0.05] : [1]) for (const side of [goal, ...SIDES]) {
      const { hit, tight, pad } = follow(r, near, side, speed * v)
      const cost = (hit ? 14 - 3 * hit.in : 0) + 0.8 * (1 - tight) + 0.3 * Math.abs(side - r.side) + 0.05 * Math.abs(side) + 2.4 * (1 - v) - (pad ? 2.5 : 0) - (side === goal ? 0.25 : 0)
      if (cost < best - 1e-9) { best = cost; goal = side; slow = v }
    }
    waited = slow < 1 ? waited + 0.2 : Math.max(0, waited - 0.1)
  }
  return () => {
    if (r.time >= next) { next = r.time + 0.2; plan() }
    if (r.world !== world) { world = r.world; tapAt = rand() < skill * 0.6 ? r.time + 0.05 + 0.25 * rand() : -1 }
    resting = r.stamina < 0.3 || (resting && r.stamina < 0.95)
    const off = goal - r.side, tap = tapAt >= 0 && r.time >= tapAt && r.time < tapAt + 0.1
    return { throttle: slow === 1 ? 0.85 + 0.15 * skill : slow, steer: Math.abs(off) < 0.18 ? 0 : clamp(off * 1.3, -1, 1), sprint: tap || (slow === 1 && skill > 0.6 && !resting && tapAt < r.time - 1 && r.s > r.road.length * 0.5) }
  }
}
