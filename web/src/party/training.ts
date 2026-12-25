// Trains one drawing for a race in a room, with the same calls as the solo game (Workshop.tsx). No screens in here.
import type { Art } from '../Draw'
import { api, request, RateLimit, type Course, type Creature } from '../game'
import type { Entry } from '../Workshop'
import { practice } from './cast'

export type Training = {
  id: string
  events: Entry[]
  creature?: Creature
  /** It will not come any more: the room lends an animal. */
  failed?: boolean
}
type Batch = { events: Entry[]; done: boolean; creature: Creature | null }
const TRIES = 6 // polls that may fail one after the other
const pause = (ms: number) => new Promise(done => setTimeout(done, ms))

/** Calls `tell` with every bit of news. resume: a drawing that was handed in before this page was reloaded. */
export async function train(course: Course, art: Art, signal: AbortSignal, tell: (t: Training) => void, resume?: string) {
  let now: Training = { id: resume ?? '', events: [] }
  const say = (more: Partial<Training>) => { if (!signal.aborted) tell(now = { ...now, ...more }) }
  const dress = (c: Creature): Creature => ({ ...c, doodle: art.doodle, colors: c.colors?.length ? c.colors : art.colors })
  if (!api) return rehearse()
  try {
    if (!now.id) {
      const ask = () => request<{ id: string }>(api + '/creatures', { riddle_id: course.id, doodle: art.doodle }, signal)
      const { id } = await ask().catch(async e => {
        if (e instanceof RateLimit || signal.aborted) throw e
        await pause(750)
        return ask()
      })
      say({ id })
    }
    for (let after = -1, bad = 0; !signal.aborted;) {
      const batch = await request<Batch>(`${api}/creatures/${encodeURIComponent(now.id)}?after=${after}`, undefined,
        AbortSignal.any([signal, AbortSignal.timeout(6800)])).catch(() => undefined)
      if (!batch) {
        if (++bad >= TRIES) throw Error('silent')
        await pause(1000)
        continue
      }
      bad = 0
      const events = batch.events.filter(e => e.i > after).sort((a, b) => a.i - b.i)
      after = events.at(-1)?.i ?? after
      if (events.length) say({ events: [...now.events, ...events] })
      if (batch.done) {
        if (!batch.creature) throw Error('no gait')
        return say({ creature: dress(batch.creature) })
      }
      await pause(700)
    }
  } catch { say({ failed: true }) }

  /** Without a server: the recorded session, and a practice animal that wears the drawing. */
  async function rehearse() {
    try {
      const animal = { ...await practice(now.id ||= `practice-${Math.floor(Math.random() * 4)}-${Date.now().toString(36)}`, course.id), doodle: art.doodle, colors: art.colors }
      if (resume) return say({ creature: animal })
      say({ creature: animal })
      const { events } = await request<Batch>('/fixtures/workshop.json'), began = performance.now()
      for (const e of events) {
        await pause(Math.max(0, e.t * 1000 - (performance.now() - began)))
        if (signal.aborted) return
        // Never the recorded lizard's own moves on somebody else's drawing.
        say({ events: [...now.events, { ...e, data: e.data && { ...e.data, frames: undefined, flop: undefined } }] })
        if (e.type === 'gears') return
      }
    } catch { say({ failed: true }) }
  }
}
/** Trained: it can race. A practice animal is there from the start, but still goes through its training. */
export const trained = (t?: Training) => !!t?.creature && !t.failed && (!!api || !t.events.length || t.events.at(-1)!.type === 'gears')
