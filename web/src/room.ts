// The phone's side of a room (rooms/): connection, shared clock and everybody's poses. No screens in here.
import { CODE, POSE_HEAD, POSE_MAX, type Award, type Doodle, type FromRoom, type Mode, type Player, type Room, type Stroke, type ToRoom } from '../../shared/protocol'

export type RoomError = Extract<FromRoom, { t: 'error' }>['code'] | 'moved' | 'closed' | 'offline'
export type Snapshot = {
  /** lost: trying to come back. over: finished for good, see `error`. */
  status: 'joining' | 'open' | 'lost' | 'over'
  error?: RoomError
  you?: string // not in room.players = watching until the next round
  room?: Room
  taken: string[] // animals the host's phone drives for now
  drawings: Record<string, Stroke[]> // this round's, by player. Other people's only once their guessing began
}
/** What befell an animal in the last half second, so other phones can show it. */
export const DID = ['', 'hit', 'launch', 'paint', 'snow', 'boost', 'jump'] as const
/** stamina: 0 to 1. did: number in DID. colour: of paint, 0 to 3. */
export type Pose = { index: number; gear: number; falls: number; stamina: number; time: number; qpos: ArrayLike<number>; did?: number; colour?: number }

// The room sends or understands these, but the protocol does not have them yet: see agents/derby/PROGRESS.md.
/** Somebody who pressed Leave. */
export const quit = (p: Player) => !!(p as Player & { left?: boolean }).left
/** Is the vote for the best drawing still open? */
export const voting = (room: Room) => !!(room as Room & { voting?: boolean }).voting
const LEFT = 4005 // closes the line for good; the same number is in rooms/src/index.ts

// The room sends these in guess mode, but the protocol does not have them yet.
/** The furthest wrong guess of this doodle, once it is over. */
export const funniest = (d: Doodle) => (d as Doodle & { funniest?: { player: string; text: string } }).funniest
/** eye: needed the fewest strokes. wildest: the furthest guess of the match. */
export type EndAward = { kind: Award['kind'] | 'eye' | 'wildest'; player: string; text: string }

const PRIZES = [500, 400, 300, 200, 100]
/**
 * Guess mode: which of the five steps a doodle is in (from 0), what a right guess is worth now, and when the step began
 * and ends. New strokes arrive when a step begins; draw them well before it ends, so there is a short breath.
 */
export function doodleStep(d: Pick<Doodle, 'startsAt' | 'endsAt' | 'answer'>, now: number) {
  // A doodle that everybody solved ends early, so its length says nothing any more.
  if (d.answer !== undefined) return { step: 4, prize: 0, from: d.endsAt, until: d.endsAt }
  const long = (d.endsAt - d.startsAt) / PRIZES.length,
    step = Math.min(PRIZES.length - 1, Math.max(0, Math.floor((now - d.startsAt) / long)))
  return { step, prize: PRIZES[step], from: d.startsAt + step * long, until: d.startsAt + (step + 1) * long }
}

const LATE = 120 // ms that other animals are shown behind
const EVERY = 95 // ms between poses of one animal
const server = (base?: string) => (base ?? import.meta.env.VITE_ROOMS_URL ?? '').replace(/\/$/, '')

export function encodePose(p: Pose) {
  const n = Math.min(p.qpos.length, (POSE_MAX - POSE_HEAD) / 4)
  const data = new ArrayBuffer(POSE_HEAD + 4 * n),
    view = new DataView(data)
  view.setUint8(0, p.index)
  view.setUint8(1, (p.gear & 7) | ((p.did ?? 0) << 3) | ((p.colour ?? 0) << 6))
  view.setUint8(2, Math.min(255, p.falls))
  view.setUint8(3, Math.round(255 * Math.min(1, Math.max(0, p.stamina))))
  view.setFloat32(4, p.time, true)
  for (let i = 0; i < n; i++) view.setFloat32(POSE_HEAD + 4 * i, p.qpos[i], true)
  return data
}

export function decodePose(data: ArrayBuffer): Required<Pose> & { qpos: Float32Array } {
  const view = new DataView(data),
    qpos = new Float32Array((data.byteLength - POSE_HEAD) >> 2)
  for (let i = 0; i < qpos.length; i++) qpos[i] = view.getFloat32(POSE_HEAD + 4 * i, true)
  const mix = view.getUint8(1)
  return { index: view.getUint8(0), gear: mix & 7, did: (mix >> 3) & 7, colour: mix >> 6, falls: view.getUint8(2), stamina: view.getUint8(3) / 255, time: view.getFloat32(4, true), qpos }
}

type Sample = ReturnType<typeof decodePose>

/** One animal driven by another phone. Plays its poses back a little late, so uneven arrival does not show. */
export class Track {
  private samples: Sample[] = []
  private lag = 0 // usual arrival time minus race time, ms
  private out?: Sample
  /** When the newest pose came, on this phone's own clock, ms. */
  heardAt = -Infinity

  add(p: Sample, now: number) {
    this.heardAt = now
    const sample = now - p.time * 1000
    this.lag = !this.samples.length || Math.abs(sample - this.lag) > 500 ? sample : this.lag + (sample - this.lag) * 0.1
    while (this.samples.length && this.samples.at(-1)!.time >= p.time) this.samples.pop() // a new driver picked it up a moment earlier
    this.samples.push(p)
    if (this.samples.length > 12) this.samples.shift()
  }

  get latest() {
    return this.samples.at(-1)
  }

  /** The pose to draw now. The same object every time, so copy it if you keep it. */
  at(now: number): Sample | undefined {
    const { samples } = this,
      t = (now - this.lag - LATE) / 1000
    if (!samples.length) return
    let i = samples.length - 1
    while (i > 0 && samples[i - 1].time > t) i--
    const b = samples[i],
      a = samples[i - 1] ?? b,
      gap = b.time - a.time
    // Over a long silence jump instead of gliding. Past the newest pose, carry on for half a step.
    const u = gap > 0 && gap < 0.6 ? Math.min(1.5, Math.max(0, (t - a.time) / gap)) : 1
    if (!this.out || this.out.qpos.length !== b.qpos.length) this.out = { ...b, qpos: new Float32Array(b.qpos.length) }
    const { out } = this,
      q = out.qpos
    Object.assign(out, { index: b.index, gear: b.gear, did: b.did, colour: b.colour, falls: b.falls, stamina: b.stamina, time: a.time + (b.time - a.time) * u })
    const same = a.qpos.length === q.length ? a.qpos : b.qpos
    for (let k = 0; k < q.length; k++) q[k] = same[k] + (b.qpos[k] - same[k]) * u
    if (q.length >= 7) {
      // 3 to 6 is the body's rotation: go the short way round, and keep it a rotation.
      const turn = same[3] * b.qpos[3] + same[4] * b.qpos[4] + same[5] * b.qpos[5] + same[6] * b.qpos[6] < 0 ? -1 : 1
      let size = 0
      for (let k = 3; k < 7; k++) {
        q[k] = same[k] + (turn * b.qpos[k] - same[k]) * u
        size += q[k] * q[k]
      }
      size = Math.sqrt(size) || 1
      for (let k = 3; k < 7; k++) q[k] /= size
    }
    return out
  }
}

const KEEP = 'doodle-room' // {code, token} of the last room, so a reload or a new tab gets the same place back
/** The key to a place in this room, if this browser still has one. */
export function saved(code: string): string | undefined {
  try {
    const x = JSON.parse(localStorage.getItem(KEEP) ?? '{}')
    return x.code === code ? x.token : undefined
  } catch {
    /* private mode */
  }
}
function save(value?: { code: string; token: string }) {
  try {
    if (value) localStorage.setItem(KEEP, JSON.stringify(value))
    else localStorage.removeItem(KEEP)
  } catch {
    /* private mode */
  }
}

/** Is there a room with this code, and is there a place in it? */
export async function lookup(code: string, base?: string): Promise<{ exists: boolean; space: number }> {
  if (!CODE.test(code)) return { exists: false, space: 0 }
  const res = await fetch(`${server(base)}/rooms/${code}`, { signal: AbortSignal.timeout(10000) })
  if (!res.ok && res.status !== 404) throw Error(String(res.status))
  return res.json()
}

/** Make a room and step into it. Throws when there is no server, or too many rooms were made from here. */
export async function createRoom(name: string, base?: string) {
  const res = await fetch(`${server(base)}/rooms`, { method: 'POST', signal: AbortSignal.timeout(10000) })
  if (!res.ok) throw Error(String(res.status))
  return new RoomClient((await res.json()).code, name, base)
}

// Worth sending again after a gap. The rest is stale by then.
const LASTING = new Set<ToRoom['t']>(['stroke', 'drawn', 'ready', 'vote', 'finish'])

export class RoomClient {
  private ws?: WebSocket
  private view: Snapshot = { status: 'joining', taken: [], drawings: {} }
  private watchers = new Set<() => void>()
  private listeners = new Set<(m: FromRoom) => void>()
  private waiting: ToRoom[] = []
  private token?: string
  private tries = 0
  private retry?: ReturnType<typeof setTimeout>
  private pinger?: ReturnType<typeof setInterval>
  private asked = 0 // when the oldest unanswered ping left
  private clock: { trip: number; offset: number }[] = []
  private tracks = new Map<number, Track>()
  private sent = new Map<number, Pose & { at: number }>()
  private race?: number
  private settled = false // after coming back: do we know by now who drives what?

  readonly code: string
  private name: string
  private base?: string
  get named() { return !!this.name }

  constructor(code: string, name: string, base?: string) {
    this.code = code
    this.name = name
    this.base = base
    this.token = saved(code)
    globalThis.addEventListener?.('online', this.hurry)
    globalThis.document?.addEventListener('visibilitychange', this.hurry)
    this.connect()
  }

  // ---------- for React: useSyncExternalStore(client.subscribe, client.getSnapshot) ----------
  subscribe = (notify: () => void) => {
    this.watchers.add(notify)
    return () => {
      this.watchers.delete(notify)
    }
  }
  getSnapshot = () => this.view
  /** Moments rather than state: guesses, emojis, snowballs, takeovers. */
  on(listen: (m: FromRoom) => void) {
    this.listeners.add(listen)
    return () => {
      this.listeners.delete(listen)
    }
  }
  private set(change: Partial<Snapshot>) {
    this.view = { ...this.view, ...change }
    this.watchers.forEach((notify) => notify())
  }

  // ---------- connection ----------
  private connect() {
    clearTimeout(this.retry)
    this.retry = undefined
    let ws: WebSocket
    try {
      ws = new WebSocket(`${server(this.base).replace(/^http/, 'ws')}/rooms/${this.code}/ws`)
    } catch {
      return this.finish('offline')
    }
    this.ws = ws
    ws.binaryType = 'arraybuffer'
    this.asked = 0
    ws.onopen = () => ws.send(JSON.stringify({ t: 'join', name: this.name, token: this.token } satisfies ToRoom))
    ws.onmessage = ({ data }) => {
      if (ws !== this.ws) return
      this.asked = 0
      if (typeof data === 'string') this.receive(JSON.parse(data))
      else {
        const pose = decodePose(data)
        if (!this.tracks.has(pose.index)) this.tracks.set(pose.index, new Track())
        this.tracks.get(pose.index)!.add(pose, performance.now())
      }
    }
    ws.onclose = ({ code }) => {
      if (ws !== this.ws) return
      if (code === 4001) return this.finish('moved')
      if (code === 4000) return this.finish('closed')
      this.lost()
    }
    clearInterval(this.pinger)
    this.pinger = setInterval(() => this.ping(), 10000)
  }

  private lost() {
    if (this.view.status === 'over') return
    this.ws = undefined
    clearInterval(this.pinger)
    // 0.5 s, 1, 2, 4, then 8. A bit random, so a whole room does not come back in the same instant.
    this.retry = setTimeout(() => this.connect(), Math.min(8000, 500 * 2 ** this.tries++) * (0.75 + Math.random() / 2))
    if (this.view.status !== 'joining') this.set({ status: 'lost' })
    else if (this.tries > 2) this.set({ error: 'offline' }) // still trying, but worth telling
  }

  /** The phone woke up or found a network again: do not sit out the wait. */
  private hurry = () => {
    if (globalThis.document?.hidden || this.view.status === 'over') return
    if (this.retry) return this.connect()
    this.ping()
    setTimeout(() => this.check(2000), 2500)
  }

  private ping() {
    this.check(15000)
    if (this.ws?.readyState !== 1) return
    this.asked ||= Date.now()
    this.raw({ t: 'ping', at: Date.now() })
  }

  /** A ping unanswered for this long means a dead line, even if the browser has not noticed. */
  private check(ms: number) {
    if (!this.asked || !this.ws || Date.now() - this.asked < ms) return
    const old = this.ws
    this.lost()
    old.close()
  }

  private finish(error?: RoomError, code?: number) {
    clearTimeout(this.retry)
    clearInterval(this.pinger)
    globalThis.removeEventListener?.('online', this.hurry)
    globalThis.document?.removeEventListener('visibilitychange', this.hurry)
    const ws = this.ws
    this.ws = undefined
    ws?.close(code)
    this.set({ status: 'over', error })
  }

  /** For good: the others see that you left. */
  leave() {
    if (this.view.status === 'over') return // another tab may be using the place
    save()
    this.finish(undefined, LEFT)
  }

  private receive(m: FromRoom | { t: 'doodles'; strokes: Record<string, Stroke[]> }) {
    if (m.t === 'doodles') return this.set({ drawings: { ...this.view.drawings, ...m.strokes } })
    if (m.t === 'welcome') {
      this.settled = false
      this.token = m.token
      this.tries = 0
      save({ code: this.code, token: m.token })
      this.clock = [{ trip: Infinity, offset: m.now - Date.now() }]
      this.show(m.room, { status: 'open', error: undefined, you: m.you, taken: [] })
      for (const x of this.waiting.splice(0)) this.raw(x)
      for (const wait of [0, 300, 700]) setTimeout(() => this.raw({ t: 'ping', at: Date.now() }), wait)
    } else if (m.t === 'state') this.show(m.room)
    else if (m.t === 'pong') {
      this.settled = true // whatever the room had to tell came before this
      const now = Date.now(),
        trip = now - m.at
      this.clock = [...this.clock, { trip, offset: m.now - (m.at + now) / 2 }].slice(-8)
    } else if (m.t === 'takeover') {
      const others = this.view.taken.filter((id) => id !== m.player)
      this.set({ taken: m.on ? [...others, m.player] : others })
    } else if (m.t === 'error') {
      if (m.code === 'busy') return // the room closes the line, and we come back later
      return this.finish(m.code)
    }
    this.listeners.forEach((listen) => listen(m))
  }

  private show(room: Room, more: Partial<Snapshot> = {}) {
    // The race stays on screen for a moment after the room has closed it.
    if (room.raceStartsAt !== this.race && !(room.phase === 'podium' && this.race !== undefined)) {
      this.race = room.raceStartsAt
      this.tracks.clear()
      this.sent.clear()
      more = { taken: [], ...more }
    }
    // Leftovers for a round or phase that has passed would only confuse the next one.
    if (room.round !== this.view.room?.round) {
      this.waiting = []
      more = { drawings: {}, ...more }
    }
    const { doodle } = room
    if (room.mode === 'derby' && doodle?.artist) {
      const drawings = more.drawings ?? this.view.drawings
      if (!drawings[doodle.artist]) more = { ...more, drawings: { ...drawings, [doodle.artist]: doodle.strokes } }
    }
    if (room.phase !== 'race') this.waiting = this.waiting.filter((m) => m.t !== 'finish')
    // A drawing without an animal can come later too: its training failed.
    if (room.phase !== 'draw') this.waiting = this.waiting.filter((m) => (m.t === 'drawn' ? room.phase === 'reveal' && !m.creatureId : m.t !== 'stroke'))
    this.set({ room, ...more })
  }

  // ---------- sending ----------
  private raw(m: ToRoom) {
    if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(m))
  }
  send = (m: ToRoom) => {
    if (this.view.status === 'open' && this.ws?.readyState === 1) this.raw(m)
    else if (LASTING.has(m.t)) this.waiting.push(m)
  }
  /** Host only, from the lobby. From the end screen of a guess match it means play again. */
  start(mode: Mode) {
    this.send({ t: 'start', mode })
  }
  /** clay false: the animal can race, its clay is still coming. Call again with true when it is here. */
  ready(clay: boolean) {
    this.send({ t: 'ready', clay })
  }

  /** Tell the room that somebody threw a ball. player: who threw, if this phone drives a bot or a dropped-out player. */
  toss(target: string, player?: string) {
    this.send({ t: 'toss', target, ...(player && { player }) } as ToRoom)
  }

  // ---------- time and poses ----------
  /** The room's clock, ms. Compare it with startsAt, endsAt, phaseEndsAt and raceStartsAt. */
  now() {
    const best = this.clock.length ? this.clock.reduce((a, b) => (b.trip < a.trip ? b : a)) : undefined
    return Date.now() + (best?.offset ?? 0)
  }
  /** Seconds since the race began; negative during the countdown. */
  raceTime() {
    return this.race === undefined ? 0 : (this.now() - this.race) / 1000
  }
  /** Does this phone simulate that animal? The host's phone also drives bots and animals of people who dropped out. */
  drives(index: number) {
    const { room, you, taken } = this.view,
      p = room?.players[index]
    if (!p) return false
    if (p.id === you) return !taken.includes(p.id)
    return room!.host === you && (p.bot || taken.includes(p.id))
  }
  /**
   * Call it every frame; it sends about 10 a second. To get your own animal back after a nap, put your simulation
   * at `latest(index)` with the time from raceTime() and send one pose.
   */
  sendPose(p: Pose) {
    const now = performance.now()
    if (this.view.status !== 'open' || !this.settled || !this.ws || this.ws.bufferedAmount > 4000 || now - (this.sent.get(p.index)?.at ?? -Infinity) < EVERY) return
    this.sent.set(p.index, { ...p, qpos: Float32Array.from(p.qpos), at: now })
    this.ws.send(encodePose(p))
  }
  /** Where to draw an animal driven by another phone. */
  pose(index: number) {
    return this.tracks.get(index)?.at(performance.now())
  }
  /** Seconds since an animal's driver was last heard. */
  quiet(index: number) {
    return (performance.now() - (this.tracks.get(index)?.heardAt ?? -Infinity)) / 1000
  }
  /** False for a moment after coming back, while the room tells who drives what. */
  get informed() {
    return this.view.status === 'open' && this.settled
  }
  /** The newest pose of an animal, from its driver or sent from here, to carry on from when you start driving it. */
  latest(index: number): Pose | undefined {
    const theirs = this.tracks.get(index)?.latest,
      ours = this.sent.get(index)
    return ours && ours.time > (theirs?.time ?? -1) ? ours : theirs
  }
}
