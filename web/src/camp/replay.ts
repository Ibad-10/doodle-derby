import type { Art } from '../Draw'
import type { Creature, Course } from '../game'
import type { Entry } from '../Workshop'
import { worldFor } from '../../../shared/worlds.ts'

export function setting(course: Pick<Course, 'id'> & Partial<Pick<Course, 'track'>>) {
  if (course.id === 'desert' || course.id === 'jungle' || course.id === 'candy') return course.id
  if (course.id === 'mountain' || course.id === 'snow') return 'snow'
  const world = worldFor(course.track ?? [])
  return world === 'mountain' ? 'snow' : world
}

// The first poll gives a leg count, not the race XML. Match sim.py's joint order
// so the actual recordings can drive the drawing before the final build arrives.
export function rehearsal(art: Art, id: string, legs: number, name: string): Creature {
  const count = Number.isInteger(legs) && legs >= 0 && legs <= 8 ? legs : 0
  const z0 = count ? .63 : .11
  let body = `<body name="torso" pos="0 0 ${z0}"><freejoint/>`
  if (!count) {
    for (let i = 0; i < 7; i++) {
      if (i) body += `<body pos="-.22 0 0"><joint axis="0 1 0"/><joint axis="0 0 1"/>`
      body += `<geom type="capsule" fromto="0 0 0 -.22 0 0" size="${.1 - .005 * i}"/>`
    }
    body += '</body>'.repeat(6)
  } else {
    body += '<geom type="capsule" fromto="-.45 0 0 .45 0 0" size=".18"/>'
    const pairs = Math.floor(count / 2)
    for (let i = 0; i < count; i++) {
      const side = i === pairs * 2 ? 0 : i % 2 ? -1 : 1
      const x = count <= 2 ? 0 : !side ? -.36 : .36 - Math.floor(i / 2) * (count % 2 ? .36 : .72) / Math.max(1, pairs - 1)
      const end = `0 ${side * (count >= 6 ? .19 : .04)} -.25`
      body += `<body name="hip${i}" pos="${x} ${side * .16} -.05">
        <joint axis="1 0 0"/><joint axis="0 1 0"/>
        <geom type="capsule" fromto="0 0 0 ${end}" size=".05"/>
        <body name="knee${i}" pos="${end}"><joint axis="0 1 0"/>
          <geom type="capsule" fromto="0 0 0 ${end}" size=".04"/>
          <geom type="sphere" pos="${end}" size=".07"/>
        </body></body>`
    }
  }
  const xml = `<mujoco><worldbody>${body}</body></worldbody></mujoco>`
  const meta = { z0, track: [], legs: count, bodies: count ? 2 + count * 2 : 8, dt: .005 }
  return {
    ...art, id, name, plan: { name, legs: count, tail: 0 }, race: { xml, meta },
    gears: [{ label: '', world: '', distance: 0, gait: { offset: [], amp: [], phase: [] } }],
  }
}

type Clip = { kind: 'flop' | 'run'; frames: number[][]; distance: number; ice: boolean }
type Beat = { kind: Clip['kind'] | 'wake' | 'walk' | 'line'; q?: number[]; ice?: boolean; travel?: number; rest?: number }

function sample(frames: number[][], at: number) {
  const i = Math.min(Math.floor(at), frames.length - 1)
  const a = frames[i], b = frames[i + 1]
  if (!b || i === at) return a
  // q and -q describe the same turn. Take the short way around.
  const flip = a[3]*b[3] + a[4]*b[4] + a[5]*b[5] + a[6]*b[6] < 0
  return a.map((v, k) => v + ((flip && k >= 3 && k <= 6 ? -b[k] : b[k]) - v) * (at - i))
}

// One player, one queue. Later polls append drills without rewinding the current one.
export function replay(width: number) {
  const seen = new Set<number>(), runs: Clip[] = [], falls: Clip[] = []
  let best: Clip | undefined, clip: Clip | undefined, start = 0, exit: number | undefined
  let run = 0, fall = 0
  return (t: number, events: Entry[] = [], ready = false, still = false): Beat => {
    for (const e of events) {
      if (e.type !== 'result' || seen.has(e.i)) continue
      seen.add(e.i)
      for (const kind of ['flop', 'run'] as const) {
        const frames = kind === 'flop' ? e.data?.flop : e.data?.frames
        if (!frames?.length || !frames.every(q => Array.isArray(q) && q.length === width && q.every(Number.isFinite))) continue
        const next = { kind, frames, distance: e.data?.distance ?? 0, ice: e.job?.world === 'ice' }
        if (kind === 'flop') falls.push(next)
        else {
          runs.push(next)
          if (!best || next.distance > best.distance) best = next
        }
      }
    }
    if (ready) {
      exit ??= t
      const travel = still ? 1 : Math.min(1, (t - exit) / 1.6)
      return { kind: travel === 1 ? 'line' : 'walk', travel, q: best && sample(best.frames, travel * 40), rest: best?.frames[0][2] }
    }
    if (!runs.length && !falls.length) return { kind: 'wake' }
    if (!clip) {
      start = t
      clip = falls.length ? falls[fall++] : runs[run++]
    }
    while (t - start >= (clip.kind === 'flop' ? 3 : 4)) {
      start += clip.kind === 'flop' ? 3 : 4
      // Give each new tumble a turn, then recover with a real run.
      if (!runs.length || (clip.kind === 'run' && falls.length && (fall < falls.length || run % 3 === 0)))
        clip = falls[fall++ % falls.length]
      else clip = runs[run++ % runs.length]
    }
    const fps = clip.kind === 'flop' ? 20 : 25
    return { kind: clip.kind, ice: clip.ice, rest: clip.frames[0][2],
      q: sample(clip.frames, still ? Math.floor(clip.frames.length * .7) : (t - start) * fps) }
  }
}
