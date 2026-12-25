// The photo finish: a tape of the last seconds, kept while the race runs, and the film that shows it again from beside the line. Numbers only; Race.tsx and Runner.tsx draw them.
import type { Racer } from '../sim.js'
import type { Feel } from './feel'
import { AFTER, LIMIT, type Heat } from './heat.ts'

export const SPAN = 3, PHOTO = 1, STILL = 1.5 // seconds of race shown again; how long the photo stays after the film, and alone for reduced motion
const LATE = 0.5 // animals of other phones are shown a little late, so the tape runs on this long after the line
const EVERY = 1 / 75, MOST = 2 ** 20 // seconds between two poses at least, and bytes at most
const FAST = 0.9, SLOW = 0.3, BRAKE = 1.1 // speed of the film at first and on the line, and over how much of the race it slows down
const HOLD = (SPAN - BRAKE) / FAST, EASE = (2 * BRAKE) / (FAST + SLOW)
export const ROLL = HOLD + EASE // seconds of film before the photo
// In a room, metres the last runner has to go: ENOUGH for the whole film, and CLOSE, where the film makes way. The room ends the race when it arrives.
const ENOUGH = 15, CLOSE = 2

/** Seconds of race before the line, t seconds into the film. */
export function before(t: number) {
  if (t < HOLD) return SPAN - FAST * t
  const u = Math.min(EASE, t - HOLD)
  return Math.max(0, BRAKE - FAST * u + ((FAST - SLOW) * u * u) / (2 * EASE))
}

type Insides = Racer & { k: number; phase: number; throttle: number }
/** How one animal looked at one moment. speed: metres a second. */
type Shown = { s: number; side: number; stretch: number; phase: number; throttle: number; down: number; painted: number; speed: number; xpos: Float64Array; xquat: Float64Array }
const HEAD = 8 // numbers of an animal before its bodies: time, s, side, stretch, phase, throttle, down, painted

/** One block of memory for the newest seconds; nothing is made while racing. Every animal has its own clock, as those of other phones are shown late. */
export function makeTape(racers: Racer[], stretch: (i: number) => number, most = MOST) {
  let size = 0, count = 0, last = -1
  const at = racers.map((r) => { const from = size; size += HEAD + 7 * (r.meta.bodies - 1); return from })
  const every = Math.max(EVERY, (SPAN + LATE) / (Math.floor(most / (4 * size)) - 3)), rows = Math.ceil((SPAN + LATE) / every) + 2
  const tape = new Float32Array(rows * size)
  const cast: Shown[] = racers.map((r) => ({ s: 0, side: 0, stretch: 0, phase: 0, throttle: 1, down: 0, painted: 0, speed: 0, xpos: new Float64Array(3 * r.meta.bodies), xquat: new Float64Array(4 * r.meta.bodies) }))
  const cell = (n: number, i: number) => (n % rows) * size + at[i], first = () => Math.max(0, count - rows)
  function record(time: number) {
    if (time - last < every) return
    last = time
    for (let i = 0; i < racers.length; i++) {
      const r = racers[i] as Insides, { xpos, xquat } = r.data, bodies = r.meta.bodies
      let o = cell(count, i)
      tape[o++] = r.time; tape[o++] = r.s; tape[o++] = r.side; tape[o++] = stretch(i)
      tape[o++] = r.phase; tape[o++] = r.throttle; tape[o++] = r.downFor > 0 || r.dazed > 0 ? 1 : 0; tape[o++] = r.painted
      for (let k = 3; k < 3 * bodies; k++) tape[o++] = xpos[k]
      for (let k = 4; k < 4 * bodies; k++) tape[o++] = xquat[k]
    }
    count++
  }
  /** Animal i at race second t, between its two nearest poses. The same object every time. */
  function seek(i: number, t: number) {
    let n = count - 1
    while (n > first() && tape[cell(n, i)] > t) n--
    const a = cell(n, i), b = cell(Math.min(n + 1, count - 1), i), gap = tape[b] - tape[a], out = cast[i], { xpos, xquat } = out, x = a + HEAD, turn = x + xpos.length - 3
    const far = Math.hypot(tape[b + HEAD] - tape[x], tape[b + HEAD + 1] - tape[x + 1]), jump = far > 1
    const u = gap > 0 && !jump ? Math.min(1, Math.max(0, (t - tape[a]) / gap)) : 0, mix = (k: number) => tape[a + k] + (tape[b + k] - tape[a + k]) * u
    out.s = mix(1); out.side = mix(2); out.stretch = mix(3)
    const step = tape[b + 4] - tape[a + 4]
    out.phase = tape[a + 4] + Math.atan2(Math.sin(step), Math.cos(step)) * u
    out.throttle = mix(5); out.down = tape[a + 6]; out.painted = mix(7)
    out.speed = gap > 0 && !jump ? far / gap : 0
    for (let k = 3; k < xpos.length; k++) xpos[k] = mix(HEAD + k - 3)
    for (let k = 4; k < xquat.length; k += 4) {
      const p = turn + k - 4, q = p + b - a
      let dot = 0, long = 0
      for (let j = 0; j < 4; j++) dot += tape[p + j] * tape[q + j]
      for (let j = 0; j < 4; j++) { const v = tape[p + j] + ((dot < 0 ? -1 : 1) * tape[q + j] - tape[p + j]) * u; xquat[k + j] = v; long += v * v }
      long = Math.sqrt(long) || 1
      for (let j = 0; j < 4; j++) xquat[k + j] /= long
    }
    return out
  }
  return { record, seek, cast, bytes: tape.byteLength, /** The oldest second it still has of animal i. */ from: (i: number) => (count ? tape[cell(first(), i)] : Infinity) }
}

export function makeFilm(heat: Heat, feel: Feel, still: boolean) {
  const { racers, road, me: mine } = heat, me = racers[mine], tape = makeTape(racers, (i) => feel.bodies[i].stretch), { cast } = tape
  let began: number | undefined, used = false, head = 0, end = 0, time = 0, way = 1
  function seek(t: number) {
    time = t
    for (let i = 0; i < racers.length; i++) tape.seek(i, t)
  }
  /** Once a picture, after the step. */
  function record() {
    if (heat.clock > 0 && (me.finishedAt === null || heat.race.time < me.finishedAt + LATE)) tape.record(heat.race.time)
  }
  /** now: milliseconds, on any clock. False when there is nothing to show: not finished, brought home by another phone, or shown before. */
  function start(now: number) {
    if (used || me.finishedAt === null || me.remote || me.finishedAt - tape.from(mine) < 0.5) return false
    used = true
    began = now
    end = me.finishedAt
    for (head = still ? ROLL : 0; before(head) > end - tape.from(mine);) head += 0.01
    seek(end)
    way = room(1) >= room(-1) ? 1 : -1
    return true
  }
  /** How good the view is from that side of the road: nobody in the way counts most, then the distance. */
  function room(way: number) {
    const { side } = cast[mine], far = road.width / 2 - way * side
    return far - (far < 4 ? 50 : 0) - 10 * cast.filter((a, i) => i !== mine && Math.abs(a.s - road.length) < 1.8 && way * (a.side - side) > 0).length
  }
  /** Goes to where the film is now, and says what it shows. */
  function roll(now: number) {
    if (began === undefined) return
    const t = (now - began) / 1000 + head
    if (t >= ROLL + (still ? STILL : PHOTO)) { began = undefined; return }
    seek(end - before(t))
    return t >= ROLL ? 'photo' as const : 'play' as const
  }
  function stop() { began = undefined }
  /** In a room, once a picture: the film only fills the wait for the others. */
  function fill(now: number) {
    let left = 0
    for (const r of racers) if (r.finishedAt === null) left = Math.max(left, road.length - r.s)
    if (began !== undefined) { if (left < CLOSE) stop() }
    else if (me.finishedAt !== null && heat.clock - me.finishedAt > AFTER && left > ENOUGH && heat.clock < LIMIT - 6) start(now)
  }
  /** Lends racer i the body it has in the film while draw() puts its skin on. Then all is as it was: in a room the race goes on underneath. */
  function wear(i: number, draw: () => void) {
    const r = racers[i] as Insides, { xpos, xquat, qvel } = r.data, a = cast[i], { k, phase, throttle, downFor, dazed } = r
    const kept = [xpos, xquat, qvel].map((list) => list.slice())
    try {
      xpos.set(a.xpos); xquat.set(a.xquat); qvel[0] = a.speed; qvel[1] = 0
      Object.assign(r, { k: Math.round(time / r.meta.dt), phase: a.phase, throttle: a.throttle, downFor: a.down, dazed: 0 })
      draw()
    } finally {
      ;[xpos, xquat, qvel].forEach((list, j) => list.set(kept[j]))
      Object.assign(r, { k, phase, throttle, downFor, dazed })
    }
  }
  /** Beside the line, turning with the player's animal. Same axes as camera.js. aspect: width of the picture by its height. */
  function view(aspect: number) {
    const { s, side, xpos } = cast[mine], eye = road.at(road.length - 1.1, way * (road.width / 2 + 0.1)), to = road.at(s, side), line = road.at(road.length, side)
    const up = Math.max(0, xpos[5] - to.z - me.meta.z0 - 0.15) // some cross the line in the middle of a jump
    const wide = 1.9 / aspect, far = Math.hypot(line.x - eye.x, line.y - eye.y)
    return { position: [eye.x, eye.y, eye.z + 1.45], target: [to.x, to.y, to.z + 0.7 + up], fov: (2 * Math.atan(Math.max(2.1, wide) / far) * 180) / Math.PI }
  }
  return { record, start, roll, stop, fill, wear, view, cast, bytes: tape.bytes, get on() { return began !== undefined }, /** The race second it shows. */ get time() { return time } }
}
export type Film = ReturnType<typeof makeFilm>
