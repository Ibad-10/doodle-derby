// Messages between the game and a room. The room is the referee: it owns phases, timers, guesses and points.
// Used by rooms/ (Cloudflare) and web/. Change it only through the lead.
export const RACERS = 5
export const CODE = /^[A-HJ-NP-Z]{4}$/ // no I or O
export const NAME_MAX = 12
export const ROUNDS = 3

/** derby: draw, guess and race. guess: only Guess the Doodle, with ready-made drawings (docs/GUESS.md). */
export type Mode = 'derby' | 'guess'
export type Phase = 'lobby' | 'riddle' | 'draw' | 'reveal' | 'race' | 'podium' | 'champion'
/** One pen stroke: whole-number points on a 512 x 512 board, [x0, y0, x1, y1, ...]. */
export type Stroke = { color: string; size: number; points: number[] }

export type Player = {
  id: string
  name: string
  bot: boolean
  skill?: number // bots only, 0.5 to 0.95
  connected: boolean
  drawn: boolean
  ready: boolean // animal and, when possible, its clay are loaded
  creatureId?: string // Modal id or a bot id. Sent to everyone once drawn
  points: number
}
export type Doodle = {
  artist: string // player id; '' for a ready-made drawing
  credit?: string // for a ready-made drawing: who or where it is from
  robot?: { text: string; right: boolean } // what the robot thinks so far, in guess mode
  closest?: { player: string; text: string; points: number }[] // only after endsAt: best near misses
  funniest?: { player: string; text: string } // only after endsAt, in guess mode: the furthest real word
  strokes: Stroke[]
  startsAt: number // server time, ms; it redraws itself from here
  endsAt: number
  index: number
  of: number
  solved: string[] // player ids that guessed it
  hint: string // one '_' a letter, spaces kept, a few letters shown as time runs: camel is sent as 'c____', never more than a third
  answer?: string // only after endsAt
}
export type Award = { kind: 'votes' | 'falls' | 'comeback' | 'hardest' | 'sniper' | 'eye' | 'robot' | 'wildest'; player: string; text: string }
export type Result = { player: string; place: number; time: number | null; falls: number; points: number }
export type Room = {
  code: string
  host: string
  round: number // from 1
  mode: Mode
  phase: Phase
  phaseEndsAt: number | null // server time, ms
  courseId?: string
  courseSeed?: number // with courseId, builds the same random course on every phone: mix(courseId, courseSeed)
  riddle?: string
  players: Player[] // order = start position
  doodle?: Doodle // during reveal
  raceStartsAt?: number // server time, ms
  results?: Result[]
  awards?: Award[]
}

export type ToRoom =
  | { t: 'join'; name: string; token?: string } // token: reconnect
  | { t: 'start'; mode?: Mode } | { t: 'next' } // host only
  | { t: 'stroke' } // once, at this player's first pen stroke
  | { t: 'drawn'; creatureId: string; answer: string; strokes: Stroke[] } // creatureId '': could not be trained, races a ready-made animal
  | { t: 'ready'; clay?: boolean } // clay false: trained, but the clay is still in the oven
  | { t: 'guess'; text: string }
  | { t: 'vote'; player: string }
  | { t: 'react'; emoji: string }
  | { t: 'toss'; target: string }
  | { t: 'finish'; time: number; falls: number; player?: string } // player: host reports a bot or a taken-over animal
  | { t: 'ping'; at: number }

export type FromRoom =
  | { t: 'welcome'; you: string; token: string; now: number; room: Room }
  | { t: 'state'; room: Room; now: number } // never holds an unsolved answer
  | { t: 'guess'; player: string; text: string; right: boolean; close: boolean } // text is '' when right, so it does not leak
  | { t: 'react'; player: string; emoji: string }
  | { t: 'toss'; from: string; target: string }
  | { t: 'takeover'; player: string; on: boolean } // the host's phone drives this animal while on
  | { t: 'pong'; at: number; now: number }
  | { t: 'error'; code: 'no-room' | 'full' | 'name' | 'busy' | 'version'; text: string }

/** Race poses go as binary, about 10 a second: [u8 player index][u8 gear][u8 falls][u8 stamina 0..255][f32 race time][f32 qpos...], little-endian. */
export const POSE_HEAD = 8
export const POSE_MAX = POSE_HEAD + 4 * 64
