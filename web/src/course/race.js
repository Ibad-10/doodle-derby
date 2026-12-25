// One race on one clock. Any index can be "me". Bots and me are simulated here; an animal driven by another phone is only drawn.
// Everything here moves in steps of 5 ms, so a slow phone gets the same race as a fast one, only with fewer pictures.
const STEPS = 48, SHOVE = 4
// In a room. QUIET: seconds without news of an animal until it runs on by itself. NAP: how far behind the clock this phone may be before
// it stops catching up step by step; LOST: the most it runs on for that time. SOFT: how fast a difference between two phones is smoothed away; FAR: metres too far for that. HOP: metres an animal may move in one picture, or what FAST metres a second make in a long one.
const QUIET = 0.45, NAP = 1.2, LOST = 3, SOFT = 0.35, FAR = 12, HOP = 0.8, FAST = 4
const DID = ['', 'hit', 'launch', 'paint', 'snow', 'boost', 'jump'] // as in room.ts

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

/** bots: the skill, 0 to 1, of racers that this phone may have to drive by itself (undefined for me).
 *  net: in a room, who drives what and where the others are (see race.d.ts). Without it everybody is simulated here. */
export function makeRace(racers, road, { me = 0, bots = [], seed = 1, net } = {}) {
  const dt = racers[0].meta.dt, touching = racers.map(() => -9), skill = bots.slice()
  // seen: how a remote racer was last drawn. told: what befell one of ours, for the other phones.
  const seen = racers.map(() => ({ shown: false, off: [0, 0, 0], was: [0, 0, 0], last: undefined, did: 0, down: false, deaf: -9 }))
  const told = racers.map(() => []), telling = (i) => told[i].find((x) => x.from <= now() && now() < x.until)
  let ticks = 0, reach = Infinity
  if (net?.late) for (const r of racers) r.remote = true // the race was already on when this phone came
  const local = (r) => !r.remote, now = () => ticks * dt
  function buttons(r, i, input) {
    if (r.finishedAt !== null) return { throttle: r.s < road.length + 3.5 ? 0.6 : 0 }
    if (i === me && skill[i] === undefined) return { throttle: 1, ...input }
    return r.autopilot(dt, skill[i] ?? 0.7, seed * 31 + i)
  }

  // ---------- animals of other phones ----------
  const place = (v, r) => { for (let k = 0; k < 3; k++) v.was[k] = r.data.qpos[k] }
  /** How far from `to` to draw it, so that a jump, for instance when another phone takes over, is spread over the next pictures. */
  function ease(v, to, seconds) {
    const fade = Math.exp(-seconds / SOFT), hop = Math.max(Math.min(HOP, 0.25 + 7 * seconds), FAST * seconds)
    const apart = v.was.map((x, k) => x - to[k]), moved = () => Math.hypot(...apart.map((x, k) => v.off[k] - x))
    v.off = v.off.map((x) => x * fade)
    if (Math.hypot(...apart) > FAR) v.off = [0, 0, 0]
    else if (moved() > hop) {
      v.off = apart.map((x) => x * fade)
      const far = moved()
      if (far > hop) v.off = v.off.map((x, k) => apart[k] + ((x - apart[k]) * hop) / far)
    }
    return v.off
  }
  /** Draws racer i at pose p. */
  function draw(i, p, seconds, events) {
    const r = racers[i], v = seen[i], own = r.data.qpos, to = p.qpos, fits = to.length === own.length
    for (let k = 0; k < Math.max(7, to.length); k++) if (!(Math.abs(to[k]) < 1e4)) return
    const q = Array.from(fits ? to : own), off = v.shown ? ease(v, to, seconds) : (v.off = [0, 0, 0])
    for (let k = 0; k < 7; k++) q[k] = to[k] + (off[k] ?? 0)
    // The road only looks for a racer near its last place, and this may be somewhere else altogether.
    if (Math.hypot(q[0] - own[0], q[1] - own[1]) > 3) r.on = { s: road.points.reduce((a, b) => (Math.hypot(b.x - q[0], b.y - q[1]) < Math.hypot(a.x - q[0], a.y - q[1]) ? b : a)).s, side: 0 }
    Object.assign(r, { gear: Math.min(p.gear, r.gears.length - 1), stamina: p.stamina, snaps: v.last && v.last.t < p.time ? [v.last, { t: p.time, q }] : [{ t: p.time, q }] })
    r.show(p.time)
    // Its speed comes from two pictures, which may be a hair apart. No animal really goes faster than this.
    const { qvel } = r.data, fast = Math.hypot(qvel[0], qvel[1], qvel[2])
    if (!(fast < 7)) for (let k = 0; k < 3; k++) qvel[k] = fast < 1e3 ? (qvel[k] * 7) / fast : 0
    r.pace = Math.min(4, Math.max(0, r.speed))
    for (const e of r.events) events.push({ i, ...e })
    if (r.finishedAt !== null && r.s < road.length - 0.5) r.finishedAt = null
    const did = p.did ?? 0, type = DID[did]
    if (v.shown) {
      if (p.falls > r.falls) events.push({ i, type: 'fall' })
      if (type && did !== v.did && now() > v.deaf) {
        const near = road.obstacles.reduce((a, b) => (!a || Math.abs(b.s - r.s) < Math.abs(a.s - r.s) ? b : a), undefined)
        events.push({ i, type, ...(type === 'paint' ? { colour: p.colour } : type === 'snow' ? { by: -1 } : {}), kind: near?.kind })
        if (type === 'hit' || type === 'snow') { r.dazed = 0.7; r.hitWait = 1.2 }
        if (type === 'paint') { r.painted = 2.5; r.dye = p.colour }
        if (type === 'boost') r.boost = 1.1
      }
      if (v.down && r.downFor === 0) { events.push({ i, type: 'up' }); r.ghost = 2 }
    }
    r.falls = p.falls
    Object.assign(v, { shown: true, last: { t: p.time, q }, did, down: r.downFor > 0 })
    place(v, r)
  }
  function follow(i, seconds, events) {
    const r = racers[i], v = seen[i], p = net.pose(i), n = Math.round(Math.min(seconds, 1) / dt)
    for (const time of ['painted', 'dazed', 'hitWait', 'ghost', 'boost']) r[time] = Math.max(0, r[time] - seconds)
    // After a late picture the news is still on its way in.
    if (p && net.quiet(i) < QUIET + seconds) return draw(i, p, seconds, events)
    // No news: it runs on, and whoever drives it next picks it up there.
    if (n && v.shown && r.finishedAt === null && r.s < road.length - 1) {
      r.glide(n)
      const off = ease(v, r.data.qpos.slice(0, 3), seconds)
      if (off.some((x) => Math.abs(x) > 0.01)) { // it was in the air, or still catching up
        for (let k = 0; k < 3; k++) r.data.qpos[k] += off[k]
        r.mj.mj_forward(r.model, r.raw)
      }
      v.last = undefined
      place(v, r)
    }
  }
  /** From now on this phone drives racer i. */
  function adopt(i, events) {
    const r = racers[i], v = seen[i], p = net.latest(i)
    // Still driven by somebody else a moment ago: exactly where they had it. Otherwise from where it is on this screen.
    if (p && (!v.shown || net.quiet(i) < QUIET)) { v.shown = false; v.off = [0, 0, 0]; v.last = undefined; draw(i, p, 0, []) }
    r.takeOver()
    r.data.qvel.fill(0, 3)
    r.k = ticks
    if (r.finishedAt !== null) events.push({ i, type: 'finish', time: r.finishedAt, again: true }) // the last driver may not have said so
  }
  function release(i) {
    const r = racers[i], v = seen[i]
    Object.assign(r, { remote: true, driver: null, boost: 0 })
    Object.assign(v, { shown: true, off: [0, 0, 0], last: undefined, did: telling(i)?.did ?? 0, down: r.downFor > 0 })
    place(v, r)
  }
  function tell(i, type, colour = 0) {
    const did = DID.indexOf(type)
    if (did <= 0) return
    // A pose has room for one thing. Things that happen together are told one after another, and the same thing twice needs a pause.
    const t = now(), last = told[i].at(-1), busy = last && last.until > t
    if (busy) last.until = Math.max(t, last.from + 0.2)
    const from = busy ? last.until + (last.did === did ? 0.15 : 0) : t
    if (from < t + 0.8) told[i] = [...told[i].slice(-3), { did, colour, from, until: from + 0.5 }]
  }

  /** Moves the race to `clock` seconds after GO. input: { steer, jump, sprint } for me. Returns what happened: [{ i, type, ... }]. */
  function step(clock, input = {}) {
    const events = []
    if (net) {
      const behind = Math.round((clock - now()) / dt)
      if (behind * dt > NAP) { // this phone slept, or came late
        ticks += behind
        racers.forEach((r, i) => {
          if (!local(r)) return
          if (r.finishedAt === null && r.s < road.length - 1) { r.glide(Math.min(behind, Math.round(LOST / dt))); for (const e of r.events) events.push({ i, ...e }) }
          r.k = ticks
        })
      }
      racers.forEach((r, i) => { if (net.drives(i) === local(r)) return; if (local(r)) release(i); else adopt(i, events) })
    }
    const from = ticks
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
    for (const e of events) if (local(racers[e.i])) tell(e.i, e.type, e.colour)
    return events
  }
  /** Once a picture, after step(): puts the animals of the other phones where they are. seconds: since the last picture. */
  function others(seconds) {
    const events = []
    racers.forEach((r, i) => { if (!local(r)) follow(i, seconds, events) })
    return events
  }
  /** Racer numbers from first to last. Finishers go by their time on the shared clock, the rest by metres along the road. */
  const order = () => racers.map((_, i) => i).sort((a, b) => {
    const A = racers[a], B = racers[b]
    return A.finishedAt !== null || B.finishedAt !== null ? (A.finishedAt ?? Infinity) - (B.finishedAt ?? Infinity) || a - b : B.s - A.s || a - b
  })
  /** Racer i as a message for the other phones. */
  function out(i) {
    const r = racers[i], { did, colour } = telling(i) ?? { did: 0, colour: 0 }
    return { index: i, gear: r.gear, falls: r.falls, stamina: r.stamina, time: now(), qpos: r.data.qpos, did, colour }
  }
  /** This screen has just shown a ball hit racer i, so do not show it again when its driver says so. */
  const deafen = (i) => { seen[i].deaf = now() + 1 }
  return { racers, road, me, step, others, order, out, tell, deafen, get reach() { return reach }, set reach(metres) { reach = metres }, get time() { return now() } }
}
