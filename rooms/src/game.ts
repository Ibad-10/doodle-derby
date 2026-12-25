// The rules of one room. No network, storage or timers in here: index.ts brings those, tests bring a fake clock.
import {
  NAME_MAX, POSE_HEAD, POSE_MAX, RACERS, ROUNDS,
  type Award, type FromRoom, type Mode, type Phase, type Player, type Result, type Room, type Stroke,
} from '../../shared/protocol'
import { closeness, gives, known as isWord } from '../../shared/near'
import cast from './cast.json' with { type: 'json' }
import library from './doodles.json' with { type: 'json' }
import { guessPoints, judge, type Level } from './guess'

/** All in ms. Any of them can be changed with the TIMES variable. */
export const TIMES = {
  riddle: 6000,
  draw: 90000,
  grace: 8000, // after the draw clock, for a started drawing that is still on its way
  redraw: 12000,
  guess: 5000,
  answer: 3000,
  step: 4000, // guess mode: five of these in a doodle
  think: 2800, // into a step, when its strokes have been drawn, the robot says what it sees
  reveal: 4000, // guess mode: the answer, who was closest, points
  train: 90000, // after the last drawing
  clay: 20000, // after the last guess
  countdown: 7000, // phones build the track, and people read how to steer
  silence: 3000,
  cut: 1200, // the same for a line that was cut: long enough for a blip
  tail: 30000, // after the last human finishes
  race: 120000,
  fastest: 5000, // no honest race is quicker
  vote: 20000,
  podium: 60000,
  away: 10000, // gone this long outside a race: others stop waiting, and the host changes
  seat: 60000, // a place in the lobby is kept this long, for people who go and send the link
  empty: 120000,
  gone: 75000, // not even a ping: the connection is dead
  warm: 45000,
  early: 30000, // training machines wake this long before the draw clock ends
}
export type Times = typeof TIMES
export const PLACES = [300, 220, 160, 110, 70]
const DOODLES = 4 // bots' and then ready-made doodles fill up to this many, about as long as training takes
const INK_MAX = 30000
// Guess the Doodle as its own game, docs/GUESS.md
export const PRIZES = [500, 400, 300, 200, 100] // by step
const FASTER = 50 // for naming it before the robot
const NEAREST = 80 // most for a wrong guess
const LEVELS: Level[] = ['easy', 'medium', 'hard']
const MATCH: Level[] = ['easy', 'easy', 'easy', 'easy', 'medium', 'medium', 'medium', 'hard', 'hard', 'hard']
const HINTS = [0.6, 0.8] // when a letter is shown, as part of the time
// Faces, hands, hearts and party bits. No animals: a camel emoji would give a doodle away.
const EMOJI = /^(?:[\u{1F600}-\u{1F637}\u{1F641}-\u{1F644}\u{1F910}-\u{1F917}\u{1F920}-\u{1F92F}\u{1F970}-\u{1F976}\u{1F97A}\u{1F44A}-\u{1F44F}\u{1F64C}\u{1F64F}\u{1F493}-\u{1F49F}\u{1F389}\u{1F38A}\u{1F3C1}\u{1F3C6}\u{1F440}\u{1F480}\u{1F4A5}\u{1F4A8}\u{1F4A9}\u{1F4AF}\u{1F525}\u{1F680}\u2728\u2B50\u2764]\uFE0F?)$/u

type Person = {
  id: string; token: string; name: string; points: number; since: number; connected: boolean; leftAt: number
  from?: number // guess mode: came in halfway and plays from this doodle on
  out?: boolean // guess mode: gone so long that the place is free
  quit?: boolean // pressed Leave
}
/** A ready-made drawing. `steps`: strokes drawn after each step. `right`: the step where the robot has it, 5 for never. */
type Ready = { key: string; answer: string; level: Level; steps: number[]; right: number; thoughts: string[]; strokes: number[][] }
type Try = { player: string; text: string; score: number }
type Tally = { solved: number; strokes: number; faster: number }
// Not in the protocol yet, see agents/match/PROGRESS.md.
export type GuessAward = { kind: 'eye' | 'robot' | 'wildest'; player: string; text: string }
type Seat = {
  id: string
  bot: boolean
  name: string
  skill?: number
  creatureId?: string
  answer?: string
  level: Level
  stroked: boolean
  drawnAt?: number
  own: boolean // races its own drawing, not a borrowed bot animal
  trained: boolean
  clay: boolean
  solved: number
  tosses: number
  falls: number
  taken: boolean
  finish?: { time: number; at: number }
}
export type State = {
  code: string
  host: string
  round: number
  mode: Mode
  phase: Phase
  endsAt: number | null
  courseId?: string
  courseSeed?: number
  riddle?: string
  people: Person[]
  seats: Seat[]
  used: string[] // courses, bots and names already seen in this match
  queue: string[] // artists still to be shown, or # and the number of a ready-made drawing
  show?: {
    artist: string; startsAt: number; endsAt: number; index: number; of: number; solved: string[]; over: boolean
    hints: number // letters shown so far
    step: number // guess mode: steps drawn, from 0
    said: number // guess mode: thoughts the robot has said
    best: Record<string, Try> // guess mode: everybody's nearest wrong guess
    odd?: Try // guess mode: the furthest guess that is a real word
    closest?: { player: string; text: string; points: number }[]
  }
  shown: number[] // ready-made drawings this room has seen
  tally: Record<string, Tally> // guess mode, this match
  wild: Record<string, Try & { answer: string }> // guess mode: everybody's furthest guess of this match
  guessedAt?: number // when the guessing of the last doodle from the row ended
  raceStartsAt?: number
  tailAt?: number
  results?: Result[]
  awards?: (Award | GuessAward)[]
  votes: Record<string, string>
  voteEndsAt?: number // while voting is open
  before: Record<string, number> // points when the round began
  places: Record<string, number> // last round
  clayAt?: number
  trainingAsked: boolean
  emptyAt?: number
}
/** Not in the protocol yet, see agents/derby/PROGRESS.md: people's drawings, for phones that did not see them being guessed. */
export type Doodles = { t: 'doodles'; strokes: Record<string, Stroke[]> }
export type Io = {
  now(): number
  random(): number // 0 to 1
  send(to: string, msg: FromRoom | Doodles): void
  pose(data: ArrayBuffer, from: string): void // to everybody except `from`
  warm(kind: 'clay' | 'training', count?: number): void
  drop(id: string): void // close a dead connection; must call left()
}

export const fresh = (code: string, now: number): State => ({
  code, host: '', round: 0, mode: 'derby', phase: 'lobby', endsAt: null, people: [], seats: [], used: [], queue: [], shown: [], tally: {}, wild: {}, votes: {}, before: {}, places: {}, trainingAsked: false, emptyAt: now + TIMES.empty,
})

/** One line of plain text: no control or direction characters. */
const clean = (text: unknown, max: number) =>
  typeof text === 'string' ? [...text.slice(0, 200).replace(/[\p{C}\p{Z}\s]+/gu, ' ').trim()].slice(0, max).join('').trim() : ''
const letters = (text: string) => text.normalize('NFD').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')
const between = (x: unknown, low: number, high: number) => (typeof x === 'number' && Number.isFinite(x) ? Math.min(high, Math.max(low, Math.round(x))) : low)

const doodles = library.doodles as Ready[]
const readyMade = (id: string): Ready | undefined => (id[0] === '#' ? doodles[Number(id.slice(1))] : undefined)
/** The drawing as it is after this step, 0 to 4. */
const inkAt = (d: Ready, step: number): Stroke[] => d.strokes.slice(0, d.steps[step]).map((points) => ({ color: '#263544', size: 9, points }))
/** Pen strokes somebody needed to see. A long one is cut in pieces for the steps, and the next piece starts where the last ended. */
const strokesAt = (d: Ready, step: number) =>
  d.strokes.slice(0, d.steps[step]).filter((s, i, all) => !i || all[i - 1].at(-2) !== s[0] || all[i - 1].at(-1) !== s[1]).length

/** 'camel' as '_____', with the first letter and then one from the middle, but never more than a third. */
function blanks(answer: string, open: number) {
  const chars = [...answer].filter((c) => /[\p{L}\p{N} '-]/u.test(c)),
    at = chars.flatMap((c, i) => (/[\p{L}\p{N}]/u.test(c) ? [i] : [])),
    seen = [at[0], at[Math.ceil(at.length / 2)]].slice(0, Math.min(open, Math.floor(at.length / 3)))
  return chars.map((c, i) => (at.includes(i) && !seen.includes(i) ? '_' : c)).join('')
}

function cleanStrokes(strokes: unknown): Stroke[] {
  const out: Stroke[] = []
  let left = INK_MAX - 2
  for (const s of Array.isArray(strokes) ? strokes : []) {
    if (!s || !Array.isArray(s.points)) continue
    const color = typeof s.color === 'string' && /^#[0-9a-f]{3,8}$/i.test(s.color) ? s.color : '#263544'
    const points: number[] = s.points.slice(0, (s.points.length >> 1) * 2).map((p: unknown) => between(p, 0, 512))
    const stroke = { color, size: between(s.size, 1, 80), points }
    const over = JSON.stringify(stroke).length + 1 - left
    if (over > 0) points.splice(Math.max(0, points.length - 2 * Math.ceil(over / 4))) // a pair is at least 4 characters
    if (points.length < 2) continue
    left -= JSON.stringify(stroke).length + 1
    if (left < 0) break
    out.push(stroke)
  }
  return out
}

export class Game {
  dirty = true
  inked = false // strokes changed; they are big, so they are saved apart
  closed = false
  // Memory only. After a nap or a restart everybody counts as just heard.
  private seen = new Map<string, number>()
  private heard = new Map<string, number>() // last pose from this person's phone
  private last = new Map<string, ArrayBuffer>() // last pose of this animal

  readonly s: State
  strokes: Record<string, Stroke[]>
  readonly io: Io
  private t: Times

  constructor(state: State, strokes: Record<string, Stroke[]>, io: Io, times: Times = TIMES) {
    this.s = state
    this.strokes = strokes
    this.io = io
    this.t = times
    for (const p of state.people) if (p.connected) this.heard.set(p.id, io.now())
  }

  // ---------- people ----------
  join(name: unknown, token?: unknown): { person: Person } | { error: 'name' | 'full' } {
    const s = this.s,
      now = this.io.now(),
      text = clean(name, NAME_MAX)
    let person = typeof token === 'string' && token ? s.people.find((p) => p.token === token) : undefined
    if (!person && !text) return { error: 'name' }
    if (s.people.filter((p) => p !== person && this.holds(p)).length >= RACERS && !(person && this.holds(person))) return { error: 'full' }
    if (person) {
      if (text) person.name = text
      if (!person.connected && now - person.leftAt >= this.t.away) person.since = now
    } else {
      person = { id: this.word(8), token: crypto.randomUUID(), name: text, points: 0, since: now, connected: true, leftAt: 0 }
      if (s.mode === 'guess' && s.show) person.from = s.show.index + 1
      s.people.push(person)
    }
    person.connected = true
    person.out = person.quit = undefined
    this.seen.set(person.id, now)
    s.emptyAt = undefined
    if (!s.people.some((p) => p.id === s.host)) s.host = person.id
    this.dirty = true
    return { person }
  }

  /** quit: they pressed Leave, so nobody waits for them. Otherwise the line was cut and they may be back in a moment. */
  left(id: string, quit = false) {
    const p = this.person(id)
    if (!p?.connected) return
    p.connected = false
    p.leftAt = this.io.now()
    if (quit) p.quit = p.out = true
    // Somebody who only watched leaves nothing worth keeping.
    if (!this.holds(p) && !p.points) this.s.people = this.s.people.filter((x) => x !== p)
    if (!this.s.people.some((x) => x.connected)) this.s.emptyAt = p.leftAt + this.t.empty
    this.dirty = true
  }

  /** What somebody who just arrived in the middle of a race also needs. */
  catchUp(id: string, pose: (data: ArrayBuffer) => void) {
    this.handOut(id)
    if (this.s.phase !== 'race') return
    for (const x of this.s.seats) if (x.taken) this.io.send(id, { t: 'takeover', player: x.id, on: true })
    for (const data of this.last.values()) pose(data)
  }

  /** People's drawings. Before the race only your own, as the others are still to be guessed. */
  private handOut(id: string) {
    const { phase, mode, seats } = this.s,
      open = phase === 'race' || phase === 'podium' || phase === 'champion'
    const strokes = Object.fromEntries(seats.flatMap((x) => (!x.bot && this.strokes[x.id] && (open || x.id === id) ? [[x.id, this.strokes[x.id]]] : [])))
    if (mode === 'derby' && Object.keys(strokes).length) this.io.send(id, { t: 'doodles', strokes })
  }

  space() {
    return Math.max(0, RACERS - this.s.people.filter((p) => this.holds(p)).length)
  }

  private holds(p: Person) {
    const { phase, mode, results } = this.s
    return p.connected || (phase === 'lobby' && !p.quit) || this.racing(p.id) || (mode === 'guess' && (phase === 'reveal' ? !p.out : !!results?.some((r) => r.player === p.id)))
  }
  /** Guess mode: who may guess this doodle. */
  private plays(p: Person) {
    return (p.from ?? 0) <= (this.s.show?.index ?? Infinity)
  }
  private racing(id: string) {
    return this.s.seats.some((x) => x.id === id)
  }
  private person(id: string) {
    return this.s.people.find((p) => p.id === id)
  }
  private seat(id: unknown) {
    return this.s.seats.find((x) => x.id === id)
  }
  private here(id: string) {
    return !!this.person(id)?.connected
  }
  /** Gone for a while, not just a blip. */
  private away(p: Person | undefined, ms = this.t.away) {
    return !p || (!p.connected && (!!p.quit || this.io.now() - p.leftAt >= ms))
  }
  private tell(msg: FromRoom, except?: string) {
    for (const p of this.s.people) if (p.connected && p.id !== except) this.io.send(p.id, msg)
  }
  private word(length: number) {
    return Array.from({ length }, () => 'abcdefghjkmnpqrstuvwxyz23456789'[Math.floor(this.io.random() * 31)]).join('')
  }
  private shuffle<T>(list: T[]) {
    const out = [...list]
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(this.io.random() * (i + 1))
      ;[out[i], out[j]] = [out[j], out[i]]
    }
    return out
  }

  // ---------- what people see ----------
  /** Doodles whose guessing has not ended. */
  private pending() {
    const { show, queue } = this.s
    return [...(show && !show.over ? [show.artist] : []), ...queue]
  }
  private answer(id: string) {
    return readyMade(id)?.answer ?? this.seat(id)?.answer
  }

  view(viewer: string): Room {
    const s = this.s,
      guess = s.mode === 'guess',
      pending = this.pending(),
      secrets = pending.map((id) => letters(this.answer(id) ?? '')).filter(Boolean),
      early = s.phase === 'riddle' || s.phase === 'draw'
    // A bot's id names its animal, and anybody can look a person's id up. So an id waits until its doodle is over.
    const known = (x: Seat) =>
      x.id === viewer || (!early && !pending.includes(x.id) && !secrets.some((word) => letters(x.creatureId ?? '').includes(word)))
    const players: Player[] =
      s.phase === 'lobby' || guess
        ? s.people.filter((p) => this.holds(p)).map((p) => ({ id: p.id, name: p.name, bot: false, connected: p.connected, drawn: false, ready: s.phase !== 'lobby' && this.plays(p), points: p.points }))
        : s.seats.map((x) => {
            const p = this.person(x.id)
            return {
              id: x.id,
              name: p?.name ?? x.name,
              bot: x.bot,
              ...(x.skill ? { skill: x.skill } : {}),
              connected: x.bot || !!p?.connected,
              drawn: x.bot || x.drawnAt !== undefined,
              ready: x.clay,
              ...(x.creatureId && known(x) ? { creatureId: x.creatureId } : {}),
              points: p?.points ?? 0,
              ...(!x.bot && (!p || p.quit) ? { left: true } : {}), // not in the protocol yet
            }
          })
    const show = s.show,
      made = show && readyMade(show.artist)
    return {
      code: s.code,
      host: s.host,
      round: s.round,
      mode: s.mode,
      phase: s.phase,
      phaseEndsAt: s.phase === 'reveal' ? (show || s.queue.length ? null : this.raceBy()) : s.endsAt,
      courseId: s.courseId,
      ...(s.courseSeed !== undefined && { courseSeed: s.courseSeed }),
      riddle: s.riddle,
      players,
      ...(show && {
        doodle: {
          artist: made ? '' : show.artist,
          ...(made && { credit: library.credit }),
          // In guess mode nobody can read ahead: later strokes are not sent before their step.
          strokes: made ? inkAt(made, guess && !show.over ? show.step : 4) : (this.strokes[show.artist] ?? []),
          startsAt: show.startsAt,
          endsAt: show.endsAt,
          index: show.index,
          of: show.of,
          solved: show.solved,
          hint: blanks(this.answer(show.artist) ?? '', show.hints),
          ...(guess && made && show.said ? { robot: this.robot(made) } : {}),
          ...(show.over ? { answer: this.answer(show.artist) } : {}),
          ...(show.closest && { closest: show.closest }),
          ...(show.over && show.odd && { funniest: { player: show.odd.player, text: show.odd.text } }),
        },
      }),
      ...(s.phase === 'race' ? { raceStartsAt: s.raceStartsAt } : {}),
      ...(s.results ? { results: s.results, awards: s.awards as Award[] } : {}),
      ...(s.voteEndsAt && !guess ? { voting: true } : {}), // not in the protocol yet
    }
  }
  /** What the robot says. Like a player's, its right answer is not passed on before the end. */
  private robot(d: Ready) {
    const { said, over } = this.s.show!,
      right = said > d.right
    return { text: right && !over ? '' : d.thoughts[said - 1], right }
  }

  // ---------- messages ----------
  message(id: string, m: any) {
    const s = this.s,
      now = this.io.now(),
      seat = this.seat(id)
    if (!m || typeof m !== 'object' || !this.here(id)) return
    this.seen.set(id, now)
    this.tick()
    switch (m.t) {
      case 'ping':
        if (typeof m.at === 'number') this.io.send(id, { t: 'pong', at: m.at, now })
        return
      case 'start':
        if (id === s.host && (s.phase === 'lobby' || s.phase === 'champion' || (s.phase === 'podium' && s.mode === 'guess'))) {
          if (s.phase !== 'lobby') this.lobby()
          if (m.mode === 'derby' || m.mode === 'guess') s.mode = m.mode
          if (s.mode === 'guess') this.startMatch()
          else this.nextRound()
        }
        return
      case 'next':
        if (id === s.host && s.phase === 'podium') this.afterPodium()
        else if (id === s.host && s.phase === 'champion') this.lobby()
        return
      case 'stroke':
        if (s.phase === 'draw' && seat && !seat.stroked) seat.stroked = this.dirty = true
        break
      case 'drawn':
        this.drawn(seat, m)
        break
      case 'ready':
        // clay: false means the animal is trained but its clay is still in the oven.
        if (seat?.own && !seat.clay && (s.phase === 'draw' || s.phase === 'reveal' || s.phase === 'race')) {
          seat.trained = this.dirty = true
          seat.clay = m.clay !== false
        }
        break
      case 'guess':
        if (s.mode === 'guess') this.guessMade(id, clean(m.text, 40))
        else this.guess(id, seat, clean(m.text, 40))
        break
      case 'vote':
        if (s.voteEndsAt && m.player !== id && this.votable().includes(m.player)) {
          s.votes[id] = m.player
          this.dirty = true
        }
        break
      case 'react':
        if (typeof m.emoji === 'string' && EMOJI.test(m.emoji)) this.tell({ t: 'react', player: id, emoji: m.emoji })
        return
      case 'toss':
        // player: the host throws for a bot or an animal it looks after.
        this.toss(id, this.seat(m.player ?? id), m.target)
        return
      case 'finish':
        this.finish(id, m)
        break
    }
    this.tick()
  }

  private toss(id: string, seat: Seat | undefined, target: unknown) {
    const s = this.s
    if (s.phase !== 'race' || this.io.now() < s.raceStartsAt! || !seat || seat.finish || target === seat.id || !this.seat(target)) return
    if (seat.id !== id && !(id === s.host && (seat.bot || seat.taken))) return
    seat.tosses++
    this.tell({ t: 'toss', from: seat.id, target: target as string })
  }

  private drawn(seat: Seat | undefined, m: any) {
    // The training of a drawing that was handed in has failed: a ready-made animal, now.
    if (seat?.own && !seat.trained && m.creatureId === '' && (this.s.phase === 'draw' || this.s.phase === 'reveal')) {
      this.borrow(seat)
      return
    }
    if (this.s.phase !== 'draw' || !seat || seat.drawnAt !== undefined) return
    if (typeof m.creatureId !== 'string' || !/^[\w-]{0,64}$/.test(m.creatureId)) return
    const strokes = cleanStrokes(m.strokes)
    if (!strokes.length) return
    seat.stroked = this.dirty = this.inked = true
    seat.drawnAt = this.io.now()
    seat.creatureId = m.creatureId || undefined
    seat.own = !!m.creatureId // '' = this drawing could not be trained; it is still guessed
    seat.answer = clean(m.answer, 24) || undefined
    this.strokes[seat.id] = strokes
  }

  private guess(id: string, seat: Seat | undefined, text: string) {
    const { show } = this.s,
      now = this.io.now()
    if (!seat || !text || !show || show.over || now < show.startsAt || show.artist === id || show.solved.includes(id)) return
    const made = readyMade(show.artist),
      artist = this.seat(show.artist),
      verdict = this.judge(text, show.artist)
    if (verdict === 'right') {
      show.solved.push(id)
      if (artist) artist.solved++
      this.person(id)!.points += guessPoints((made ?? artist)!.level, show.endsAt - now, show.endsAt - show.startsAt)
      if (artist && !artist.bot) this.person(artist.id)!.points += 25
      this.tell({ t: 'guess', player: id, text: '', right: true, close: false })
      this.dirty = true
      return
    }
    // Never pass on words that would give away this doodle or a later one, whoever typed them.
    const hide = this.pending().some((x) => this.tells(text, x))
    const msg = { t: 'guess', player: id, text: hide ? '' : text, right: false, close: verdict === 'close' } as const
    this.io.send(id, msg)
    if (msg.text || msg.close) this.tell(msg, id)
  }

  /** For a ready-made drawing another word for the same thing is right as well. */
  private judge(text: string, id: string) {
    const answer = this.answer(id)!
    return readyMade(id) && closeness(text, answer) === 100 ? 'right' : judge(text, answer)
  }
  private tells(text: string, id: string) {
    const answer = this.answer(id)
    return !!answer && (judge(text, answer) !== 'wrong' || letters(text).includes(letters(answer)) || (!!readyMade(id) && gives(text, answer)))
  }

  // ---------- Guess the Doodle as its own game ----------
  private guessMade(id: string, text: string) {
    const s = this.s,
      { show } = s,
      person = this.person(id)!
    if (!text || !show || show.over || !this.plays(person) || show.solved.includes(id)) return
    const made = readyMade(show.artist)!,
      verdict = this.judge(text, show.artist)
    if (verdict === 'right') {
      const faster = show.said <= made.right,
        tally = (s.tally[id] ??= { solved: 0, strokes: 0, faster: 0 })
      show.solved.push(id)
      person.points += PRIZES[show.step] + (faster ? FASTER : 0)
      tally.solved++
      tally.strokes += strokesAt(made, show.step)
      if (faster) tally.faster++
      this.tell({ t: 'guess', player: id, text: '', right: true, close: false })
      this.dirty = true
      return
    }
    const score = closeness(text, made.answer),
      hide = this.tells(text, show.artist)
    // Kept without telling anybody. The next step, at most four seconds away, also saves it.
    if (score > (show.best[id]?.score ?? 0)) show.best[id] = { player: id, text, score }
    if (!hide && isWord(text) && score < (show.odd?.score ?? 101)) show.odd = { player: id, text, score }
    const msg = { t: 'guess', player: id, text: hide ? '' : text, right: false, close: verdict === 'close' } as const
    this.io.send(id, msg)
    if (msg.text && !msg.close) this.tell(msg, id)
  }

  private startMatch() {
    const s = this.s
    for (const p of s.people) p.from = p.out = undefined
    Object.assign(s, { phase: 'reveal', round: 1, endsAt: null, tally: {}, wild: {}, queue: this.pick(MATCH) })
    this.nextDoodle(MATCH.length)
  }

  /** Ready-made drawings for these levels, easy ones first. None comes back before the room has seen them all. */
  private pick(levels: Level[]) {
    const s = this.s,
      out: number[] = []
    for (const level of levels) {
      if (s.shown.length >= doodles.length) s.shown = [...out]
      const seen = new Set(s.shown),
        kinds = new Set(out.map((i) => doodles[i].answer))
      const free = doodles.flatMap((d, i) => (seen.has(i) ? [] : [{ d, i }])),
        other = free.filter(({ d }) => !kinds.has(d.answer))
      const [list] = [other.filter(({ d }) => d.level === level), other, free].filter((x) => x.length)
      const { i } = list[Math.floor(this.io.random() * list.length)]
      out.push(i)
      s.shown.push(i)
    }
    return out.sort((a, b) => LEVELS.indexOf(doodles[a].level) - LEVELS.indexOf(doodles[b].level)).map((i) => '#' + i)
  }

  /** Time is up, or everybody has it: points for the nearest guesses. */
  private reward() {
    const s = this.s,
      show = s.show!
    show.closest = Object.values(show.best)
      .filter((x) => !show.solved.includes(x.player) && this.person(x.player))
      .sort((a, b) => b.score - a.score)
      .map(({ player, text, score }) => ({ player, text, points: Math.round((score * NEAREST) / 100) }))
    for (const x of show.closest) this.person(x.player)!.points += x.points
    const { odd } = show
    if (odd && odd.score < (s.wild[odd.player]?.score ?? 101)) s.wild[odd.player] = { ...odd, answer: this.answer(show.artist)! }
  }

  private endMatch() {
    const s = this.s,
      gone = s.people.filter((p) => !this.holds(p)).sort((a, b) => b.points - a.points),
      // Who scored and left keeps a line, unless somebody else has the place by now.
      people = [...s.people.filter((p) => this.holds(p)), ...gone].slice(0, RACERS).sort((a, b) => b.points - a.points)
    const results = people.map((p) => ({ player: p.id, place: 1 + people.filter((x) => x.points > p.points).length, time: null, falls: 0, points: p.points }))
    Object.assign(s, { phase: 'podium', endsAt: this.io.now() + this.t.podium, show: undefined, queue: [], results, awards: this.guessAwards(people) })
    this.dirty = true
  }

  private guessAwards(people: Person[]) {
    const { tally, wild } = this.s,
      out: GuessAward[] = []
    const all = people.flatMap((p) => (tally[p.id] ? [{ id: p.id, ...tally[p.id], mean: tally[p.id].strokes / tally[p.id].solved }] : []))
    // One lucky doodle does not make an eye sharp: at least half as many right as whoever has the most.
    const most = Math.max(0, ...all.map((x) => x.solved)),
      [eye] = all.filter((x) => x.solved * 2 >= most).sort((a, b) => a.mean - b.mean)
    if (eye) out.push({ kind: 'eye', player: eye.id, text: Math.round(eye.mean) === 1 ? 'Knew it after about 1 stroke' : `Knew it after about ${Math.round(eye.mean)} strokes` })
    const [quick] = all.filter((x) => x.faster).sort((a, b) => b.faster - a.faster)
    if (quick) out.push({ kind: 'robot', player: quick.id, text: quick.faster === 1 ? 'Faster than the robot once' : `Faster than the robot ${quick.faster} times` })
    const [odd] = people.flatMap((p) => wild[p.id] ?? []).sort((a, b) => a.score - b.score)
    if (odd) out.push({ kind: 'wildest', player: odd.player, text: `Said "${odd.text}". It was: ${odd.answer}` })
    return out
  }

  /** How far a doodle is by now, in letters shown, steps drawn and thoughts said. */
  private progress(now: number) {
    const show = this.s.show!,
      gone = Math.max(0, now - show.startsAt), // `now` can be a moment before a doodle that began in this same event
      guess = this.s.mode === 'guess'
    return {
      hints: this.hintsAt().filter((x) => now >= x).length,
      step: guess ? Math.min(4, Math.floor(gone / this.t.step)) : 0,
      said: guess ? Math.min(5, Math.max(0, Math.floor((gone - this.t.think) / this.t.step) + 1)) : 0,
    }
  }
  private hintsAt() {
    const { startsAt, endsAt } = this.s.show!
    return HINTS.map((x) => startsAt + Math.round((endsAt - startsAt) * x))
  }
  /** Every moment of this doodle at which something new is shown. */
  private beats() {
    const { startsAt } = this.s.show!
    const steps = this.s.mode === 'guess' ? PRIZES.flatMap((_, i) => [i * this.t.step, i * this.t.step + this.t.think]) : []
    return [...this.hintsAt(), ...steps.map((x) => startsAt + x)]
  }

  // ---------- phases ----------
  private lobby() {
    const s = this.s
    s.people = s.people.filter((p) => p.connected)
    for (const p of s.people) p.points = 0
    Object.assign(s, { phase: 'lobby', round: 0, endsAt: null, seats: [], used: [], places: {}, clayAt: undefined, courseId: undefined, courseSeed: undefined, riddle: undefined, results: undefined, awards: undefined, show: undefined, queue: [] })
    this.wipe()
  }

  private wipe() {
    this.strokes = {}
    this.inked = this.dirty = true
  }

  private pickBot(course: string, seats = this.s.seats) {
    const { used } = this.s
    const able = cast.bots.filter((b) => course in b.ids)
    const id = (b: (typeof able)[number]) => (b.ids as Record<string, string>)[course]
    const free = able.filter((b) => !seats.some((x) => x.creatureId === id(b)))
    const [bot] = this.shuffle(free.filter((b) => !used.includes(b.answer))).concat(this.shuffle(free), this.shuffle(able))
    used.push(bot.answer)
    return { ...bot, creatureId: id(bot) }
  }

  private nextRound() {
    const s = this.s
    const people = s.people.filter((p) => p.connected).slice(0, RACERS)
    const [course] = this.shuffle(cast.courses.filter((c) => !s.used.includes(c.id))).concat(this.shuffle(cast.courses))
    s.used.push(course.id)
    const seats: Seat[] = people.map((p) => ({ id: p.id, name: p.name, bot: false, level: 'medium', stroked: false, own: false, trained: false, clay: false, solved: 0, tosses: 0, falls: 0, taken: false }))
    this.strokes = {}
    s.round++
    while (seats.length < RACERS) {
      const bot = this.pickBot(course.id, seats)
      const [name] = this.shuffle(cast.names.filter((n) => !s.used.includes(n))).concat(this.shuffle(cast.names))
      s.used.push(name)
      const id = `bot-${s.round}-${seats.length}`
      this.strokes[id] = bot.strokes
      seats.push({
        id, name, bot: true, skill: Math.round((0.5 + this.io.random() * 0.45) * 100) / 100, creatureId: bot.creatureId, answer: bot.answer, level: bot.level as Level,
        stroked: false, own: false, trained: true, clay: true, solved: 0, tosses: 0, falls: 0, taken: false,
      })
    }
    Object.assign(s, {
      phase: 'riddle', endsAt: this.io.now() + this.t.riddle, courseId: course.id, riddle: this.shuffle(course.riddles)[0], seats: this.shuffle(seats),
      queue: [], show: undefined, guessedAt: undefined, raceStartsAt: undefined, tailAt: undefined, results: undefined, awards: undefined, votes: {}, voteEndsAt: undefined,
      before: Object.fromEntries(people.map((p) => [p.id, p.points])), trainingAsked: false,
      courseSeed: Math.floor(this.io.random() * 1e6),
    })
    this.last.clear()
    this.inked = this.dirty = true
  }

  /** This person drives a random bot animal instead. */
  private borrow(seat: Seat) {
    seat.own = false
    seat.trained = seat.clay = true
    seat.creatureId = this.pickBot(this.s.courseId!).creatureId
    this.dirty = true
  }

  private endDraw() {
    const s = this.s
    for (const x of s.seats) if (!x.bot && !x.own && !x.creatureId) this.borrow(x)
    const people = s.seats.filter((x) => !x.bot && x.answer),
      bots = this.shuffle(s.seats.filter((x) => x.bot))
    // Alone, nobody is left to guess your own doodle.
    const shown = s.seats.filter((x) => !x.bot && this.here(x.id)).length > 1 ? people : []
    s.queue = this.shuffle([...shown, ...bots.slice(0, Math.max(0, DOODLES - shown.length))]).map((x) => x.id)
    s.phase = 'reveal'
    s.endsAt = null
    s.guessedAt = this.io.now()
    s.show = undefined
    this.nextDoodle(s.queue.length)
  }

  private nextDoodle(of: number) {
    const s = this.s,
      now = this.io.now(),
      index = s.show ? s.show.index + 1 : 0,
      time = s.mode === 'guess' ? PRIZES.length * this.t.step : this.t.redraw + this.t.guess
    if (!s.queue.length && s.mode === 'derby' && this.waiting(index, now + time + this.t.answer)) s.queue = this.pick(['medium'])
    const artist = s.queue.shift()
    s.show = artist
      ? { artist, startsAt: now, endsAt: now + time, index, of: Math.max(of, index + 1), solved: [], over: false, hints: 0, step: 0, said: 0, best: {} }
      : undefined
    this.dirty = true
  }

  /** Is there room for one more doodle, a ready-made one, before the race? It must never hold the race up. */
  private waiting(count: number, until: number) {
    return count < DOODLES && until <= this.raceBy() && this.s.seats.some((x) => x.own && !x.clay && !this.away(this.person(x.id)))
  }

  /** The latest the race can start, once the guessing is over. */
  private raceBy() {
    const own = this.s.seats.filter((x) => x.own && !x.clay)
    const clay = this.s.guessedAt! + this.t.clay
    return own.some((x) => !x.trained && !this.away(this.person(x.id))) ? Math.max(clay, this.trainBy()) : clay
  }
  private trainBy() {
    return Math.max(...this.s.seats.filter((x) => x.own).map((x) => x.drawnAt!)) + this.t.train
  }

  private startRace() {
    const s = this.s
    Object.assign(s, { phase: 'race', raceStartsAt: this.io.now() + this.t.countdown, show: undefined, tailAt: undefined })
    s.endsAt = s.raceStartsAt! + this.t.race
    this.last.clear()
    this.heard.clear()
    for (const p of s.people) if (p.connected) this.handOut(p.id)
    this.dirty = true
  }

  private endRace() {
    const s = this.s,
      now = this.io.now()
    for (const x of s.seats) {
      const data = this.last.get(x.id)
      if (!x.finish && data) x.falls = new Uint8Array(data)[2]
      x.taken = false
    }
    const order = [...s.seats].sort((a, b) => (a.finish?.time ?? Infinity) - (b.finish?.time ?? Infinity) || (a.finish?.at ?? 0) - (b.finish?.at ?? 0))
    s.results = order.map((x, i) => {
      const p = this.person(x.id)
      // A bot takes the place but no points. Not finishing is worth the same as last.
      if (p) p.points += x.finish ? PLACES[i] : PLACES[PLACES.length - 1]
      return { player: x.id, place: i + 1, time: x.finish?.time ?? null, falls: x.falls, points: p ? p.points - (s.before[p.id] ?? 0) : 0 }
    })
    s.awards = this.awards()
    s.places = Object.fromEntries(s.results.map((r) => [r.player, r.place]))
    Object.assign(s, { phase: 'podium', endsAt: now + this.t.podium, voteEndsAt: now + this.t.vote, votes: {} })
    this.dirty = true
  }

  private awards(): Award[] {
    const s = this.s,
      out: Award[] = [],
      people = s.seats.filter((x) => !x.bot)
    const best = (score: (x: Seat) => number) => {
      const top = people.reduce<Seat | undefined>((a, b) => (!a || score(b) > score(a) ? b : a), undefined)
      return top && score(top) > 0 ? top : undefined
    }
    const falls = best((x) => x.falls)
    if (falls) out.push({ kind: 'falls', player: falls.id, text: falls.falls === 1 ? 'Fell over once' : `Fell over ${falls.falls} times` })
    const place = (x: Seat) => s.results!.find((r) => r.player === x.id)!.place
    const climb = (x: Seat) => (x.finish && s.places[x.id] ? s.places[x.id] - place(x) - 1 : 0) // two places or more
    const comeback = best(climb)
    if (comeback) out.push({ kind: 'comeback', player: comeback.id, text: `From place ${s.places[comeback.id]} to place ${place(comeback)}` })
    const guessers = people.length - 1
    const hardest = guessers > 0 ? best((x) => (x.answer ? guessers - x.solved : 0)) : undefined
    if (hardest) out.push({ kind: 'hardest', player: hardest.id, text: hardest.solved ? `Only ${hardest.solved} of ${guessers} guessed it` : 'Nobody guessed it' })
    const sniper = best((x) => x.tosses)
    if (sniper) out.push({ kind: 'sniper', player: sniper.id, text: sniper.tosses === 1 ? 'Threw a snowball' : `Threw ${sniper.tosses} snowballs` })
    return out
  }

  private votable() {
    return this.s.seats.filter((x) => !x.bot && x.drawnAt !== undefined).map((x) => x.id)
  }

  private countVotes() {
    const s = this.s
    s.voteEndsAt = undefined
    this.dirty = true
    const count = new Map<string, number>()
    for (const x of Object.values(s.votes)) count.set(x, (count.get(x) ?? 0) + 1)
    const most = Math.max(...count.values())
    for (const [id, n] of count) {
      if (n < most) continue // a tie pays everybody at the top
      this.person(id)!.points += 100
      const row = s.results!.find((r) => r.player === id)
      if (row) row.points += 100
      s.awards = [{ kind: 'votes', player: id, text: n === 1 ? 'Best drawing, 1 vote' : `Best drawing, ${n} votes` }, ...s.awards!]
    }
  }

  private afterPodium() {
    const s = this.s
    if (s.mode === 'guess') return this.lobby()
    if (s.voteEndsAt) this.countVotes()
    if (s.round < ROUNDS) return this.nextRound()
    s.phase = 'champion'
    s.endsAt = null
    this.dirty = true
  }

  // ---------- race ----------
  pose(id: string, data: ArrayBuffer) {
    const s = this.s,
      now = this.io.now()
    if (s.phase !== 'race' || !this.here(id) || data.byteLength < POSE_HEAD + 4 * 7 || data.byteLength > POSE_MAX || data.byteLength % 4) return
    const view = new DataView(data),
      seat = s.seats[view.getUint8(0)],
      time = view.getFloat32(4, true),
      clock = (now - s.raceStartsAt!) / 1000
    if (!seat || !(time >= 0) || (time > 0 && time > clock + 1)) return
    for (let i = POSE_HEAD; i < data.byteLength; i += 4) if (!Number.isFinite(view.getFloat32(i, true))) return
    this.seen.set(id, now)
    if (seat.id === id) {
      this.heard.set(id, now)
      // Back from a nap: only with a pose from now, or the animal would jump back to where the nap began.
      if (seat.taken && time < clock - 2) return
      if (seat.taken) this.takeover(seat, false)
    } else if (id !== s.host || !(seat.bot || seat.taken)) return
    this.heard.set(id, now)
    this.last.set(seat.id, data)
    this.io.pose(data, id)
    this.quiet()
  }

  private takeover(seat: Seat, on: boolean) {
    seat.taken = on
    this.dirty = true
    this.tell({ t: 'takeover', player: seat.id, on })
  }

  /** When this phone counts as silent, if it hears nothing more. */
  private silentAt(id: string) {
    const start = this.s.raceStartsAt!,
      p = this.person(id)
    if (!p || p.quit) return start
    if (!p.connected) return Math.max(start, Math.min(p.leftAt + this.t.cut, (this.heard.get(id) ?? 0) + this.t.silence))
    return Math.max(start, this.heard.get(id) ?? 0) + this.t.silence
  }

  /** Give silent people's animals to the host, and a silent host's job to somebody else. */
  private quiet() {
    const s = this.s,
      now = this.io.now()
    if (s.phase !== 'race' || now < s.raceStartsAt!) return
    const silent = (id: string) => now >= this.silentAt(id)
    const busy = (x: Seat) => !x.finish && (x.bot || x.taken || x.id === s.host)
    if (!this.here(s.host) ? silent(s.host) : s.seats.some(busy) && silent(s.host))
      this.newHost((p) => {
        const seat = this.seat(p.id)
        return !seat || !!seat.finish || !silent(p.id)
      })
    if (this.here(s.host)) for (const x of s.seats) if (!x.bot && !x.taken && !x.finish && x.id !== s.host && silent(x.id)) this.takeover(x, true)
  }

  private newHost(fit: (p: Person) => boolean = () => true) {
    const s = this.s
    const [next] = s.people.filter((p) => p.connected && p.id !== s.host && fit(p)).sort((a, b) => Number(this.racing(b.id)) - Number(this.racing(a.id)) || a.since - b.since)
    if (!next) return
    s.host = next.id
    this.dirty = true
    const seat = this.seat(next.id)
    if (seat?.taken) this.takeover(seat, false)
  }

  private finish(id: string, m: any) {
    const s = this.s,
      now = this.io.now(),
      seat = this.seat(m.player ?? id)
    if (s.phase !== 'race' || !seat || seat.finish || typeof m.time !== 'number') return
    if (seat.id !== id && !(id === s.host && (seat.bot || seat.taken))) return
    const clock = (now - s.raceStartsAt!) / 1000
    if (!(m.time * 1000 >= this.t.fastest) || m.time > clock + 0.5) return
    if (seat.id === id && seat.taken) this.takeover(seat, false)
    // The shared clock decides. A message can be a little late, never a lot.
    seat.finish = { time: Math.max(m.time, clock - 1.5), at: now }
    seat.falls = between(m.falls, 0, 255)
    this.dirty = true
  }

  // ---------- time ----------
  /** Do everything that is due. Safe to call at any moment, as often as you like. */
  tick() {
    const s = this.s,
      now = this.io.now()
    if (s.emptyAt && now >= s.emptyAt) this.closed = true
    if (this.closed) return
    for (const p of s.people) if (p.connected && now - this.lastSeen(p.id) >= this.t.gone) this.io.drop(p.id)
    if (s.phase === 'lobby' && s.people.some((p) => this.away(p, this.t.seat))) {
      s.people = s.people.filter((p) => !this.away(p, this.t.seat))
      this.dirty = true
    }
    if (s.mode === 'guess' && s.phase === 'reveal')
      for (const p of s.people)
        if (!p.out && this.away(p, this.t.seat)) {
          p.out = this.dirty = true
          if (!p.points) s.people = s.people.filter((x) => x !== p)
        }
    if (s.phase !== 'race' && s.host && this.away(this.person(s.host))) this.newHost()
    for (let i = 0; i < 20 && this.step(now); i++);
    this.quiet()
  }

  private lastSeen(id: string) {
    if (!this.seen.has(id)) this.seen.set(id, this.io.now())
    return this.seen.get(id)!
  }

  private stillDrawing() {
    return this.s.seats.filter((x) => !x.bot && x.drawnAt === undefined && !this.away(this.person(x.id)))
  }

  /** One change of phase, if it is time for one. */
  private step(now: number): boolean {
    const s = this.s
    if (s.phase === 'riddle' && now >= s.endsAt!) {
      s.phase = 'draw'
      s.endsAt = now + this.t.draw
      return (this.dirty = true)
    }
    if (s.phase === 'draw') {
      this.wake(now)
      const drawing = this.stillDrawing()
      const done = !drawing.length && s.seats.some((x) => x.drawnAt !== undefined)
      if (!done && (now < s.endsAt! || (now < s.endsAt! + this.t.grace && drawing.some((x) => x.stroked)))) return false
      this.endDraw()
      return true
    }
    if (s.phase === 'reveal') {
      const guess = s.mode === 'guess'
      if (now >= this.trainBy()) for (const x of s.seats) if (x.own && !x.trained) this.borrow(x)
      if (s.show && !s.show.over) {
        const { show } = s,
          to = this.progress(now)
        if (to.hints !== show.hints || to.step !== show.step || to.said !== show.said) {
          Object.assign(show, to)
          this.dirty = true
        }
        const guessers = guess ? s.people.filter((p) => p.connected && this.plays(p)) : s.seats.filter((x) => !x.bot && x.id !== show.artist && this.here(x.id))
        const all = guessers.length > 0 && guessers.every((x) => show.solved.includes(x.id))
        if (now < show.endsAt && !all) return false
        show.over = true
        show.endsAt = Math.min(now, show.endsAt)
        if (guess) this.reward()
        else if (!readyMade(show.artist)) s.guessedAt = show.endsAt
        return (this.dirty = true)
      }
      if (s.show) {
        if (now < s.show.endsAt + (guess ? this.t.reveal : this.t.answer)) return false
        if (guess && !s.queue.length) this.endMatch()
        else this.nextDoodle(s.show.of)
        return true
      }
      if (now < this.raceBy() && s.seats.some((x) => x.own && !x.clay)) return false
      for (const x of s.seats) if (x.own && !x.trained) this.borrow(x)
      this.startRace()
      return true
    }
    if (s.phase === 'race') {
      const people = s.seats.filter((x) => !x.bot)
      const out = people.some((x) => !x.finish && !x.taken && !this.away(this.person(x.id), this.t.silence))
      const tail = !out && people.some((x) => x.finish) ? (s.tailAt ?? now) : undefined
      if (tail !== s.tailAt) {
        s.tailAt = tail
        this.dirty = true
      }
      if (!s.seats.every((x) => x.finish) && now < Math.min(s.endsAt!, (tail ?? Infinity) + this.t.tail)) return false
      this.endRace()
      return true
    }
    if (s.phase === 'podium') {
      if (s.voteEndsAt) {
        const could = this.votable()
        const voters = s.people.filter((p) => p.connected && could.some((id) => id !== p.id))
        if (now >= s.voteEndsAt || voters.every((p) => p.id in s.votes)) {
          this.countVotes()
          return true
        }
      }
      if (now < s.endsAt!) return false
      if (!s.people.some((p) => p.connected)) {
        s.endsAt = now + this.t.podium // nobody to play it; wait for them or for the room to close
        this.dirty = true
        return false
      }
      this.afterPodium()
      return true
    }
    return false
  }

  /** Wake the sculptor and the trainers in time, and never for people who are not drawing. */
  private wake(now: number) {
    const s = this.s,
      drawing = this.stillDrawing().length > 0
    if (!s.seats.some((x) => x.stroked)) return
    if (drawing && now >= (s.clayAt ?? -Infinity) + this.t.warm) {
      s.clayAt = now
      this.dirty = true
      this.io.warm('clay')
    }
    if (!s.trainingAsked && (s.seats.some((x) => x.drawnAt !== undefined) || now >= s.endsAt! - this.t.early)) {
      s.trainingAsked = this.dirty = true
      this.io.warm('training', s.seats.filter((x) => !x.bot && this.here(x.id)).length)
    }
  }

  /** When tick() next has something to do, or null. */
  due(): number | null {
    const s = this.s,
      now = this.io.now(),
      at: number[] = []
    if (this.closed) return null
    if (s.emptyAt) at.push(s.emptyAt)
    for (const p of s.people) {
      if (p.connected) at.push(this.lastSeen(p.id) + this.t.gone)
      else if (s.phase === 'lobby') at.push(p.leftAt + this.t.seat)
    }
    const someone = s.people.some((p) => p.connected),
      host = this.person(s.host)
    if (host && !host.connected && someone && s.phase !== 'race') at.push(host.leftAt + this.t.away)
    if (s.phase === 'riddle' || s.phase === 'podium') at.push(s.endsAt!)
    if (s.voteEndsAt) at.push(s.voteEndsAt)
    if (s.phase === 'draw') {
      at.push(now < s.endsAt! ? s.endsAt! : s.endsAt! + this.t.grace)
      const stroked = s.seats.some((x) => x.stroked)
      if (stroked && s.clayAt && this.stillDrawing().length) at.push(s.clayAt + this.t.warm)
      if (stroked && !s.trainingAsked) at.push(s.endsAt! - this.t.early)
      for (const x of this.stillDrawing()) if (!this.here(x.id)) at.push(this.person(x.id)!.leftAt + this.t.away)
    }
    if (s.phase === 'reveal') {
      if (s.seats.some((x) => x.own && !x.trained)) at.push(this.trainBy())
      at.push(s.show ? s.show.endsAt + (!s.show.over ? 0 : s.mode === 'guess' ? this.t.reveal : this.t.answer) : this.raceBy())
      if (s.show && !s.show.over) at.push(...this.beats().filter((x) => x > now))
      if (s.mode === 'guess') for (const p of s.people) if (!p.connected && !p.out) at.push(p.leftAt + this.t.seat)
      for (const p of s.people) if (!p.connected && this.racing(p.id) && !this.away(p)) at.push(p.leftAt + this.t.away)
    }
    if (s.phase === 'race') {
      at.push(s.endsAt!)
      if (s.tailAt) at.push(s.tailAt + this.t.tail)
      if (someone) for (const x of s.seats) if (!x.bot && !x.finish && !x.taken) at.push(this.silentAt(x.id))
      if (someone && s.seats.some((x) => !x.finish)) at.push(this.silentAt(s.host))
    }
    if (!at.length) return null
    // Something overdue that tick() could not solve (a silent phone and nobody to take over) is looked at again soon, not at once.
    return Math.min(...at.map((x) => (x > now ? x : now + 1000)))
  }
}
