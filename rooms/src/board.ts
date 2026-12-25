import { DurableObject } from 'cloudflare:workers'
import { NAME_MAX } from '../../shared/protocol'
import { POINTS_MAX, type BoardRow, type GuessBoard } from '../../shared/board'
import { clean } from './game'
import { rude } from './rude'

const DAYS = 7, KEPT = 500 // players kept for one day
const day = () => Math.floor(Date.now() / 864e5)
/** A phone makes this up once. It only says which line is yours, and is never sent to anybody else. */
export const isPlayer = (id: unknown): id is string => typeof id === 'string' && /^[0-9a-f]{32}$/.test(id)

export const isScore = (n: unknown): n is number => Number.isInteger(n) && (n as number) > 0 && (n as number) <= POINTS_MAX
/** What was sent, if it can go on the board. A solo game is played in the browser, so its points are a claim: fine for a friendly board. */
export function entry(m: { id?: unknown; name?: unknown; points?: unknown } | null) {
  const name = clean(m?.name, NAME_MAX), points = m?.points
  if (!m || !isPlayer(m.id) || !isScore(points)) return { error: 'score' as const }
  if (!name || rude(name)) return { error: 'name' as const }
  return { id: m.id, name, points }
}

/** One for the whole game. */
export class BoardServer extends DurableObject {
  private sql = this.ctx.storage.sql
  constructor(ctx: DurableObjectState, env: never) {
    super(ctx, env)
    this.sql.exec('CREATE TABLE IF NOT EXISTS scores (day INTEGER, id TEXT, name TEXT, points INTEGER, at INTEGER, PRIMARY KEY (day, id))')
  }
  add(id: string, name: string, points: number) {
    const now = day()
    this.sql.exec('INSERT INTO scores VALUES (?, ?, ?, ?, ?) ON CONFLICT (day, id) DO UPDATE SET name = excluded.name, at = CASE WHEN excluded.points > points THEN excluded.at ELSE at END, points = MAX(points, excluded.points)', now, id, name, points, Date.now())
    this.sql.exec('DELETE FROM scores WHERE day <= ?', now - DAYS)
    this.sql.exec('DELETE FROM scores WHERE day = ? AND id NOT IN (SELECT id FROM scores WHERE day = ? ORDER BY points DESC, at LIMIT ?)', now, now, KEPT)
    return this.view(id, points)
  }
  view(id?: string, points = 0): GuessBoard {
    const best = (from: number) => this.sql.exec<{ id: string; name: string; points: number }>(
      // SQLite takes the bare columns from the row that has the MAX.
      'SELECT id, name, MAX(points) AS points, at FROM scores WHERE day >= ? GROUP BY id ORDER BY points DESC, at LIMIT 10', from).toArray()
    const rows = (list: { id: string; name: string; points: number }[]): BoardRow[] => list.map((x) => ({
      rank: 1 + list.filter((o) => o.points > x.points).length, name: x.name, points: x.points, ...(x.id === id && { you: true as const }) }))
    const [mine] = id ? this.sql.exec<{ points: number }>('SELECT points FROM scores WHERE day = ? AND id = ?', day(), id).toArray() : []
    const above = (p: number) => this.sql.exec<{ n: number }>('SELECT COUNT(*) AS n FROM scores WHERE day = ? AND points > ? AND id <> ?', day(), p, id ?? '').one().n
    const [next] = points ? this.sql.exec<{ name: string; points: number }>('SELECT name, points FROM scores WHERE day = ? AND points > ? AND id <> ? ORDER BY points, at LIMIT 1', day(), points, id ?? '').toArray() : []
    return { today: rows(best(day())), week: rows(best(day() - DAYS + 1)),
      players: this.sql.exec<{ n: number }>('SELECT COUNT(*) AS n FROM scores WHERE day = ?', day()).one().n,
      ...(points && { would: { rank: 1 + above(points), ...(next && { next: { rank: 1 + above(next.points), name: next.name, points: next.points } }) } }),
      ...(mine && { you: { points: mine.points, rank: 1 + above(mine.points) } }) }
  }
}
