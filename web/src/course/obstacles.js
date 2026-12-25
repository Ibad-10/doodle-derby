// Everything on the road that moves. The physics, the bots and the picture all read pose(o, t), so they always agree.
// Same axes as course.js. t is race seconds, the same for everybody, and may be negative during the countdown.
// Quaternions are [w, x, y, z]. Sizes are half sizes: box [x, y, z], sphere [r], capsule and cylinder [r, half length] along local z.
const TAU = Math.PI * 2, HALF = Math.PI / 2
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))
const ease = (u) => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u) }
/** 0 to 1 between a and b. */
const ramp = (v, a, b) => ease((v - a) / (b - a))
/** Seconds into a cycle of T. */
const turn = (t, T, late = 0) => (((t - late) % T) + T) % T
const many = (n, part) => Array.from({ length: n }, (_, i) => ({ ...part, name: part.name + i }))

// role: solid = bumps and throws you; launch = a jump pad, good to hit; splash = paint that slows you down; show = only for looks.
export const PARTS = {
  pots: many(3, { name: 'pot', shape: 'cylinder', size: [0.5, 0.7], role: 'solid' }),
  cart: many(2, { name: 'cart', shape: 'box', size: [0.6, 0.8, 0.8], role: 'solid' }),
  boulder: [{ name: 'rock', shape: 'sphere', size: [1], role: 'solid' }],
  geyser: many(3, { name: 'jet', shape: 'cylinder', size: [0.8, 1.1], role: 'launch' }),
  beetle: [
    { name: 'shell', shape: 'box', size: [1, 1.3, 0.3], role: 'launch' },
    { name: 'head', shape: 'sphere', size: [0.45], role: 'show' },
    { name: 'wing0', shape: 'box', size: [0.95, 0.65, 0.06], role: 'show' },
    { name: 'wing1', shape: 'box', size: [0.95, 0.65, 0.06], role: 'show' },
  ],
  buckets: [
    ...many(4, { name: 'water', shape: 'cylinder', size: [0.75, 1.2], role: 'splash' }),
    ...many(4, { name: 'bucket', shape: 'cylinder', size: [0.6, 0.45], role: 'show' }),
  ],
  boots: many(4, { name: 'boot', shape: 'box', size: [0.75, 0.7, 0.5], role: 'solid' }),
  logs: [
    ...many(3, { name: 'log', shape: 'capsule', size: [0.4, 0.9], role: 'solid' }),
    ...many(3, { name: 'rope', shape: 'capsule', size: [0.04, 2.45], role: 'show' }),
  ],
  lift: [
    { name: 'bag', shape: 'box', size: [0.6, 1.5, 1.05], role: 'solid' },
    { name: 'cabin', shape: 'box', size: [1.5, 1.2, 1.1], role: 'show' },
  ],
  zipper: many(2, { name: 'jaw', shape: 'box', size: [0.7, 2.2, 0.35], role: 'solid' }),
  plough: many(2, { name: 'blade', shape: 'box', size: [0.15, 2.6, 0.45], role: 'solid' }),
  snowball: [{ name: 'ball', shape: 'sphere', size: [1.1], role: 'solid' }],
}
/** The stretch of road each kind can touch, in metres before and after o.s. */
export const AREA = {
  pots: [-0.8, 0.8], cart: [-0.8, 3.4], boulder: [-1.2, 1.2], geyser: [-1, 1], beetle: [-1.2, 1.2], buckets: [-0.9, 0.9],
  boots: [-0.9, 2.5], logs: [-3.6, 3.6], lift: [-0.8, 0.8], zipper: [-0.9, 0.9], plough: [-5.6, 8.8], snowball: [-12.5, 10.5],
}
/** Where an obstacle reaches along the road: [from, to]. A boulder that rolls down the road reaches further. */
export const area = (o) => (o.way === 'along' ? [-11, 11] : AREA[o.kind]).map((d) => o.s + d)

const mul = (a, b) => [
  a[0] * b[0] - a[1] * b[1] - a[2] * b[2] - a[3] * b[3], a[0] * b[1] + a[1] * b[0] + a[2] * b[3] - a[3] * b[2],
  a[0] * b[2] - a[1] * b[3] + a[2] * b[0] + a[3] * b[1], a[0] * b[3] + a[1] * b[2] - a[2] * b[1] + a[3] * b[0],
]
const spin = (axis, a) => { const q = [Math.cos(a / 2), 0, 0, 0]; q[axis + 1] = Math.sin(a / 2); return q }
/** The road's own direction at a place: x along the road (uphill included), y to the left. */
export const facing = (p) => mul(spin(2, p.yaw), spin(1, -Math.atan(p.slope)))
/** A part `along` metres past the obstacle, `side` metres left of the middle and h metres above the road, turned by q in road axes. */
function place(o, along, side, h, q) {
  const p = o.at(o.s + along, side + (o.side ?? 0)), f = facing(p)
  return { position: [p.x, p.y, p.z + h], quaternion: q ? mul(f, q) : f }
}
const swing = (o, along, side, h, q, a) => place(o, along, side, h, mul(spin(0, a), q))

const MOVES = {
  // Three tall pots rock in turn, topple to the left, lie there and stand up again.
  pots: (o, t) => [3, 0, -3].map((side, i) => {
    const u = turn(t, 4.4, i * 0.7), a = -(85 * Math.PI / 180) * (ramp(u, 0.6, 1.05) - ramp(u, 1.9, 2.6)) + 0.07 * Math.sin(u * 21) * ramp(u, 0, 0.3) * (1 - ramp(u, 0.5, 0.6))
    const lie = Math.sin(-a), stand = Math.cos(a) // turning about the edge of its foot
    return place(o, 0, side + 0.5 * (1 - stand) + 0.7 * lie, 0.7 * stand + 0.5 * lie, spin(0, a))
  }),
  // Two sail carts cross the whole road in opposite directions and rest at the sides.
  cart: (o, t) => [0, 1].map((i) => {
    const u = turn(t, 8, i * 2), across = ramp(u, 1.1, 4) - ramp(u, 5.1, 8)
    return place(o, i * 2.6, (i ? -1 : 1) * 5.9 * (1 - 2 * across), 0.85)
  }),
  // way 'across': to and fro over the road. way 'along': rocks on the edge, then rolls down the road from left to right.
  boulder: (o, t) => {
    if (o.way !== 'along') { const side = 6.2 * Math.cos(TAU * t / 6.4); return [place(o, 0, side, 1, spin(0, -side))] }
    const u = turn(t, 8.5), v = clamp((u - 2.2) / 5.5, 0, 1), side = 6.6 - 13.2 * v, sink = 3.6 * (1 - ramp(u, 0, 0.4) + ramp(u, 7.7, 8.1))
    const along = -9.5 + 19 * (0.7 * v + 0.3 * v * v) + 0.12 * Math.sin(u * 9) * (v > 0 ? 0 : ramp(u, 0.6, 2.2))
    return [place(o, along, side, 1 - sink, mul(spin(0, -side), spin(1, along)))]
  },
  // Three vents blow one after the other.
  geyser: (o, t) => [2.7, 0, -2.7].map((side, i) => {
    const u = turn(t, 3.9, i * 1.3)
    return place(o, 0, side, -1.25 + 2.3 * (ramp(u, 1, 1.25) - ramp(u, 1.95, 2.3)))
  }),
  // A tired beetle walks from side to side. Its back throws you forward, and its wings flap as it breathes.
  beetle: (o, t) => {
    const a = TAU * t / 9, side = 2.7 * Math.sin(a), u = turn(t, 3), open = 1.1 * (ramp(u, 2, 2.25) - ramp(u, 2.6, 3)), bob = 0.03 * Math.sin(t * 9)
    return [place(o, 0, side, 0.3 + bob), place(o, 1.2, side, 0.4 + bob, spin(1, 0.15 * Math.sin(t * 2))),
      ...[1, -1].map((k) => place(o, 0, side + k * (0.65 * Math.cos(open) + 0.02), 0.66 + bob + 0.65 * Math.sin(open), spin(0, k * open)))]
  },
  // Four buckets of thick paint. Two tip while the others fill. The paint hangs, drops slowly, and its puddle stays sticky for a while.
  buckets: (o, t) => {
    const cups = [3.6, 1.2, -1.2, -3.6].map((side, i) => ({ side, u: turn(t, 6, (i % 2) * 3) }))
    return [...cups.map(({ side, u }) => place(o, 0, side, 4.2 - 3 * clamp((u - 0.7) / 1.3, 0, 1) ** 2 - 2.25 * ramp(u, 2, 2.4) - 0.7 * ramp(u, 4.5, 5))),
      ...cups.map(({ side, u }) => place(o, 0, side, 4.2, spin(1, 1.9 * (ramp(u, 0.1, 0.8) - ramp(u, 2.4, 3.4)))))]
  },
  // Giant boots stamp in pairs.
  boots: (o, t) => [3.6, 1.2, -1.2, -3.6].map((side, i) => {
    const u = turn(t, 3.4, (i % 2) * 1.7), down = ramp(u, 0.5, 0.82) - ramp(u, 1.25, 1.75)
    return place(o, (i % 2) * 1.6, side, 3.1 - 2.6 * down + 0.12 * ramp(u, 0, 0.5) * (1 - down), spin(1, 0.12 * (1 - down)))
  }),
  // Three hanging logs swing across the road.
  logs: (o, t) => {
    const hung = [0, 1, 2].map((i) => ({ along: (i - 1) * 2.6, a: 0.95 * Math.sin(TAU * (t / 4.6 + i / 3)) }))
    const at = ({ along, a }, L, q) => swing(o, along, L * Math.sin(a), 5.6 - L * Math.cos(a), q, a)
    return [...hung.map((g) => at(g, 4.9, spin(1, HALF))), ...hung.map((g) => at(g, 2.45, [1, 0, 0, 0]))]
  },
  // The ski lift crosses high up and drags a bag of luggage over the road.
  lift: (o, t) => {
    const a = TAU * t / 9, side = 7.4 * Math.cos(a), sway = 0.1 * Math.sin(a)
    return [swing(o, 0, side + 0.3 * Math.sin(a), 1.3, [1, 0, 0, 0], sway), place(o, 0, side, 4.7)]
  },
  // Two ice jaws slide in from the sides. The middle always stays open.
  zipper: (o, t) => {
    const u = turn(t, 5), open = 3.9 - 3 * (ramp(u, 1.6, 2.5) - ramp(u, 3.8, 4.8))
    return [1, -1].map((k) => place(o, 0, k * (open + 2.2), 0.36))
  },
  // Snow ploughs on posts at the edges. A blade sweeps forward along its half of the road, lifts and goes back.
  plough: (o, t) => [1, -1].map((k, i) => {
    const u = turn(t, 6.4, i * 3.2), a = HALF * (2 * (ramp(u, 1.2, 3.1) - ramp(u, 3.7, 5.2)) - 1), h = 0.47 + 2.7 * (ramp(u, 3.1, 3.6) - ramp(u, 5.3, 5.9))
    return place(o, i * 3.2 + 2.7 * Math.sin(a), k * (5.2 - 2.7 * Math.cos(a)), h, spin(2, k * a))
  }),
  // Rocks on the edge at the top, then chases everybody down the hill.
  snowball: (o, t) => {
    const u = turn(t, 8), v = clamp((u - 2.2) / 5, 0, 1), sink = 3.8 * (1 - ramp(u, 0, 0.4) + ramp(u, 7.2, 7.6))
    const side = 6.7 * (1 - ramp(v, 0, 0.25)) + 2.4 * Math.sin(TAU * clamp((v - 0.15) / 0.65, 0, 1)) - 6.9 * ramp(v, 0.78, 1)
    const along = -11 + 20 * v + 0.12 * Math.sin(u * 9) * (v > 0 ? 0 : ramp(u, 0.6, 2.2))
    return [place(o, along, side, 1.1 - sink, mul(spin(0, -side / 1.1), spin(1, along / 1.1)))]
  },
}
/** Where every part of obstacle o is at time t, in the order of PARTS[o.kind]: [{ position, quaternion }]. Pure. o comes from road().obstacles. */
export const pose = (o, t) => MOVES[o.kind](o, t)

/** Turns a world direction into a part's own axes. */
function into([w, x, y, z], vx, vy, vz) {
  const a = 2 * (vy * z - vz * y), b = 2 * (vz * x - vx * z), c = 2 * (vx * y - vy * x) // the opposite turn
  return [vx + w * a + (b * z - c * y), vy + w * b + (c * x - a * z), vz + w * c + (a * y - b * x)]
}
/** Metres from a point to the skin of a part; negative inside. */
export function gap(part, { position: p, quaternion: q }, x, y, z) {
  const [a, b, c] = into(q, x - p[0], y - p[1], z - p[2]), [r, half, tall] = part.size
  if (part.shape === 'sphere') return Math.hypot(a, b, c) - r
  if (part.shape === 'capsule') return Math.hypot(a, b, c - clamp(c, -half, half)) - r
  const d = part.shape === 'cylinder' ? [Math.hypot(a, b) - r, Math.abs(c) - half] : [Math.abs(a) - r, Math.abs(b) - half, Math.abs(c) - tall]
  return Math.hypot(...d.map((v) => Math.max(0, v))) + Math.min(0, Math.max(...d))
}
/** How fast the skin of a part moves at a world point, from its places `now` and `dt` seconds before. */
export function drift(now, before, dt, x, y, z) {
  const local = into(now.quaternion, x - now.position[0], y - now.position[1], z - now.position[2])
  const [w, a, b, c] = before.quaternion, old = into([w, -a, -b, -c], ...local)
  return [x, y, z].map((v, i) => (v - old[i] - before.position[i]) / dt)
}
