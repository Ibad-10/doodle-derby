// One race on one clock. Any index can be "me". Bots and me are simulated here; a racer that got a pose from another phone is only drawn.
// Everything here moves in steps of 5 ms, so a slow phone gets the same race as a fast one, only with fewer pictures.
const STEPS = 48, LATE = 0.12, SHOVE = 4

/** The push racer a gets from racer b when they touch: [x, y] in m/s2. b may be remote: only its place is used. */
export function shove(a, b, tie = 1) {
  const A = a.data.qpos, B = b.data.qpos
  if (Math.abs(A[2] - B[2]) > 0.9) return [0, 0]
  const line = (r) => { const R = r.data.xmat, n = Math.hypot(R[9], R[12]) || 1, l = Math.max(0, r.half - r.girth); return [(R[9] / n) * l, (R[12] / n) * l] }
  const [ax, ay] = line(a), [bx, by] = line(b), long = bx * bx + by * by
  let near = Infinity, dx = 0, dy = 0
  for (const u of [-1, 0, 1]) {
    const x = A[0] + u * ax - B[0], y = A[1] + u * ay - B[1], v = long ? Math.max(-1, Math.min(1, (x * bx + y * by) / long)) : 0, d = Math.hypot(x - v * bx, y - v * by)
    if (d < near) { near = d; dx = x - v * bx; dy = y - v * by }
  }
  const over = Math.min(0.6, a.girth) + Math.min(0.6, b.girth) - near
  if (over <= 0) return [0, 0]
  if (near < 0.02) { dx = a.g.lx * tie; dy = a.g.ly * tie; near = 1 }
  const force = Math.min(7, 2.5 + 14 * over)
  return [(dx / near) * force, (dy / near) * force]
}

/** bots: which racers this phone drives by itself, with their skill 0 to 1 (undefined for me and for remote racers). */
export function makeRace(racers, road, { me = 0, bots = [], seed = 1 } = {}) {
  const dt = racers[0].meta.dt, touching = racers.map(() => -9), skill = bots.slice()
  let ticks = 0, reach = Infinity
  const local = (r) => !r.remote
  function buttons(r, i, input) {
    if (r.finishedAt !== null) return { throttle: r.s < road.length + 3.5 ? 0.6 : 0 }
    if (i === me && skill[i] === undefined) return { throttle: 1, ...input }
    return r.autopilot(dt, skill[i] ?? 0.7, seed * 31 + i)
  }
  /** Moves the race to `clock` seconds after GO. input: { steer, jump, sprint } for me. Returns what happened: [{ i, type, ... }]. */
  function step(clock, input = {}) {
    const events = [], from = ticks
    const far = racers.map((r, i) => i !== me && local(r) && Math.abs(r.s - racers[me].s) >= reach && r.finishedAt === null && r.downFor === 0 && r.dazed <= 0 && r.high < r.meta.z0 + 0.3)
    for (let n = 0; n < STEPS && (ticks + 1) * dt <= clock + 1e-9; n++) {
      if (ticks % SHOVE === 0) racers.forEach((r, i) => {
        r.nudge = [0, 0]
        if (local(r) && !far[i] && r.ghost <= 0) racers.forEach((o, j) => {
          if (i === j || Math.abs(o.s - r.s) > 4) return
          const [x, y] = shove(r, o, i < j ? 1 : -1)
          r.nudge[0] += x; r.nudge[1] += y
          if ((x || y) && r.time > touching[i] + 0.8) { touching[i] = r.time; events.push({ i, type: 'shove', with: j }) }
        })
      })
      racers.forEach((r, i) => {
        if (!local(r) || far[i]) return
        r.events.length = 0
        r.step(buttons(r, i, input))
        for (const e of r.events) events.push({ i, ...e })
      })
      ticks++
    }
    if (ticks > from) racers.forEach((r, i) => { if (far[i]) { r.glide(ticks - from); for (const e of r.events) events.push({ i, ...e }) } })
    racers.forEach((r, i) => { if (!local(r)) { r.show(clock - LATE); for (const e of r.events) events.push({ i, ...e }) } })
    return events
  }
  /** Racer numbers from first to last. Finishers go by their time on the shared clock, the rest by metres along the road. */
  const order = () => racers.map((_, i) => i).sort((a, b) => {
    const A = racers[a], B = racers[b]
    return A.finishedAt !== null || B.finishedAt !== null ? (A.finishedAt ?? Infinity) - (B.finishedAt ?? Infinity) || a - b : B.s - A.s || a - b
  })
  /** From now on this phone drives racer i: a player who dropped out. When their poses arrive again, poseIn() gives it back. */
  function adopt(i, level = 0.7) {
    const r = racers[i], from = r.time
    skill[i] = level
    r.takeOver()
    for (let n = Math.round((ticks * dt - from) / dt); n > 0 && n < 400; n--) r.step(buttons(r, i, {})) // catch up with the others
    r.k = ticks
  }
  return { racers, road, me, step, order, adopt, get reach() { return reach }, set reach(metres) { reach = metres }, get time() { return ticks * dt } }
}
