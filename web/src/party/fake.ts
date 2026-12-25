import { RACERS, ROUNDS, type Room, type ToRoom, type Stroke } from '../../../shared/protocol'

export const scenes = ['title', 'help', 'join', 'wrong', 'full', 'lobby', 'guest', 'lost', 'returning',
  'late', 'host-left', 'limit', 'riddle', 'draw', 'answer', 'waiting', 'guess', 'reveal', 'solved',
  'camp', 'race', 'podium', 'vote', 'awards', 'champion'] as const
export type Scene = typeof scenes[number]
export type Snapshot = {
  room: Room
  you: string
  notice?: Scene
  reaction?: string
  feedback?: string
  vote?: string
  watching?: boolean
  ammo: number
}
export type Client = Snapshot & { now: () => number; send: (message: ToRoom) => void }

const names = ['Sprout', 'Waffles', 'Pebble', 'Pickle', 'Toasty']
const ids = ['penguin', 'camel', 'lizard', 'spider', 'snake']
const clues = [
  'First a beach, then a frozen pond. Who can run on sand and not slip on ice?',
  'Draw a racer with a tail that can sweep away the snow.',
  'Who could carry a giant snowball without dropping it?',
]
const lines = [
  [126,200,80,120,159,158,188,104,218,166,266,132,302,178,351,171,389,213,380,300,336,342,207,343,130,308,114,252,126,200],
  [134,217,59,239,133,255,148,241,134,217], [174,200,175,202],
  [217,234,314,234,294,281,239,293,217,234], [213,342,202,399,167,402], [298,342,303,399,341,403],
]
export const sample: Stroke[] = lines.map(points => ({ points, size: 10, color: '#174940' }))

function round(s: Snapshot, n: number): Snapshot {
  return { you: s.you, ammo: 3, room: { mode: 'derby',
    code: s.room.code, host: s.room.host, round: n, phase: 'riddle', phaseEndsAt: Date.now() + 6000,
    riddle: clues[n - 1], courseId: 'lake',
    players: s.room.players.map(p => {
      const bot = p.bot && !(s.watching && p.id === s.you)
      return { ...p, bot, drawn: bot, ready: bot }
    }),
  } }
}
export function advance(s: Snapshot): Snapshot {
  const r = s.room
  const now = Date.now()
  switch (r.phase) {
    case 'lobby': return round(s, 1)
    case 'riddle': return { ...s, room: { ...r, phase: 'draw', phaseEndsAt: now + 90000 } }
    case 'draw': return { ...s, room: { ...r, phase: 'reveal', phaseEndsAt: now + 15000,
      players: r.players.map(p => ({ ...p, drawn: true })),
      doodle: { artist: '1', strokes: sample, startsAt: now, endsAt: now + 15000, index: 1, of: 1, solved: [], hint: "_______" },
    } }
    case 'reveal':
      if (r.doodle && !r.doodle.answer) return { ...s, room: { ...r, phaseEndsAt: now + 2500,
        doodle: { ...r.doodle, endsAt: now, answer: 'chicken' } } }
      return { ...s, room: { ...r, phase: 'race', raceStartsAt: now, phaseEndsAt: now + 12000,
        players: r.players.map(p => ({ ...p, ready: true })) } }
    case 'race': {
      const results = [...r.players].sort((a,b) => Number(a.bot) - Number(b.bot)).map((p, i) => ({
        player: p.id, place: i + 1, time: null, falls: 0, points: [300, 220, 160, 110, 70][i],
      }))
      return { ...s, room: { ...r, phase: 'podium', phaseEndsAt: null, results,
        players: r.players.map(p => ({ ...p, points: p.points + results.find(x => x.player === p.id)!.points })),
        awards: [{ kind: 'falls', player: results[0].player, text: 'No tumbles!' }] } }
    }
    case 'podium': return r.round === ROUNDS ? { ...s, room: { ...r, phase: 'champion' } } : round(s, r.round + 1)
    default: return s
  }
}
export function send(s: Snapshot, m: ToRoom): Snapshot {
  const r = s.room
  if ((m.t === 'start' && r.phase === 'lobby') || (m.t === 'next' && r.phase === 'podium'))
    return r.host === s.you ? advance(s) : s
  if (m.t === 'drawn' && r.phase === 'draw') return { ...s, room: { ...r, phaseEndsAt: Date.now() + 1800,
    players: r.players.map(p => {
      if (p.id === s.you) return { ...p, creatureId: m.creatureId, drawn: true }
      if (p.creatureId === m.creatureId) return { ...p, creatureId: r.players.find(q => q.id === s.you)?.creatureId }
      return p
    }) } }
  if (m.t === 'vote' && !s.vote && r.phase === 'podium' && m.player !== s.you &&
      r.players.some(p => !p.bot && p.id === m.player)) {
    return { ...s, vote: m.player, room: { ...r,
      awards: [{ kind: 'votes', player: m.player, text: 'Best drawing' }, ...r.awards ?? []],
      players: r.players.map(p => p.id === m.player ? { ...p, points: p.points + 100 } : p) } }
  }
  if (m.t === 'guess' && r.doodle && !r.doodle.answer && r.doodle.artist !== s.you) {
    const right = /^(chicken|hen|rooster)s?$/i.test(m.text.trim())
    return { ...s, feedback: right ? 'Got it!' : 'Try again!', room: right ? { ...r,
      doodle: { ...r.doodle, solved: [s.you] } } : r }
  }
  if (m.t === 'react') return { ...s, reaction: m.emoji }
  if (m.t === 'toss' && s.ammo) return { ...s, ammo: s.ammo - 1 }
  return s
}
export function fake(scene: Scene, name: string, count?: number, code = 'WXYZ'): Snapshot {
  const guest = scene === 'guest' || scene === 'late'
  const players = names.slice(0, count ?? RACERS).map((label, i) => ({
    id: String(i), name: i === 0 ? name || label : label, bot: i >= (count ?? 3),
    creatureId: ids[i], connected: true, drawn: false, ready: false, points: 0,
  }))
  let s: Snapshot = { you: '0', ammo: 3, room: { mode: 'derby', code, host: guest ? '1' : '0', round: 1,
    phase: 'lobby', phaseEndsAt: null, players } }
  if (scene === 'late') {
    const race = fake('race', name, undefined, code)
    return { ...race, watching: true, notice: scene, room: { ...race.room, host: '1',
      players: race.room.players.map(p => p.id === race.you ? { ...p, bot: true } : p) } }
  }
  if (['wrong','full','lost','returning','host-left','limit'].includes(scene)) return { ...s, notice: scene }
  if (scene === 'lobby' || guest) return s
  s = advance(s)
  if (scene === 'riddle') return s
  s = advance(s)
  if (scene === 'draw' || scene === 'answer') return s
  if (scene === 'waiting') return send(s, { t: 'drawn', strokes: sample, creatureId: 'lizard', answer: 'chicken' })
  s = advance(s)
  if (scene === 'reveal' || scene === 'guess') return s
  s = advance(s)
  if (scene === 'solved') return s
  if (scene === 'camp') return { ...s, room: { ...s.room, doodle: undefined } }
  s = advance(s)
  if (scene === 'race') return s
  s = advance(s)
  if (scene === 'champion') {
    while (s.room.phase !== 'champion') s = advance(s)
  }
  return s
}
