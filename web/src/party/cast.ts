// Who runs in a round: an animal for every player's id, their clay when it comes, and their drawing as a picture.
import { useEffect, useMemo, useState } from 'react'
import type { Player, Stroke } from '../../../shared/protocol'
import type { Art } from '../Draw'
import { api, fixtures, request, type Creature } from '../game'
import { restoreClay } from '../Sculpture'

const pause = (ms: number) => new Promise(done => setTimeout(done, ms))
/** Remembers what a call gave, but not that it failed. */
function once<T>(call: (key: string) => Promise<T>, most = 12) {
  const kept = new Map<string, Promise<T>>()
  return (key: string) => {
    let got = kept.get(key)
    if (!got) {
      if (kept.size >= most) kept.delete(kept.keys().next().value!)
      kept.set(key, got = call(key))
      got.catch(() => kept.delete(key))
    }
    return got
  }
}
const herd = once(fixtures)

/** A ready-made animal, lent to somebody without one of their own. */
export const lent = (id?: string) => /^cpu-([a-z]+)-/.exec(id ?? '')?.[1]
/** Practice animals for playing without the training server. The same id gives the same animal on every phone. */
export async function practice(id: string, course: string): Promise<Creature> {
  const all = await herd(course), c = all[(Number(/^practice-(\d)/.exec(id)?.[1]) || 0) % all.length]
  return { ...c, id, cutout: undefined, skin_url: undefined }
}
const LATE = 6000 // ms into a race that one animal may keep the others off the screen
const trainedOne = once(async (id: string) => {
  // The room tells an id when its doodle has been guessed. Its training may still take a while.
  for (let i = 0; i < 90; i++) {
    const got = await request<{ creature: Creature | null }>(`${api}/creatures/${encodeURIComponent(id)}?after=100000`).catch(e => { if ((e as Error).message === '404') throw e })
    if (got?.creature) return got.creature
    await pause(1500)
  }
  throw Error('not trained')
})
async function animal(id: string, course: string): Promise<Creature> {
  try {
    if (id.startsWith('practice-')) return await practice(id, course)
    if (!lent(id) && api) return await trainedOne(id)
  } catch { /* somebody has to run in this place */ }
  return stand(id, course)
}
async function stand(id: string, course: string) {
  const all = await herd(course)
  return all.find(c => c.id === id) ?? all[0]
}

/** The clay of a player's animal: undefined when there will be none. The sculptor may need a few minutes. */
export const clay = once(async (path: string) => {
  for (const end = Date.now() + 240000; Date.now() < end; await pause(2000)) {
    const res = await fetch(api + path, { signal: AbortSignal.timeout(20000) }).catch(() => undefined)
    if (res?.status === 200) return res.arrayBuffer()
    if (res?.status === 404) return
  }
}, 8)
export const hasClay = (c: Creature) => !!api && /^\/skins\/[\w-]+\.glb$/.test(c.skin_url ?? '')

/** A drawing from the room as a picture. */
export function picture(lines: Stroke[]): Art {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 512
  const g = canvas.getContext('2d')!
  g.fillStyle = 'white'
  g.fillRect(0, 0, 512, 512)
  g.lineCap = g.lineJoin = 'round'
  for (const { points, color, size } of lines) {
    g.strokeStyle = color
    g.lineWidth = size
    g.beginPath()
    for (let i = 0; i < points.length; i += 2) g.lineTo(points[i], points[i + 1])
    if (points.length === 2) g.lineTo(points[0] + 0.1, points[1])
    g.stroke()
  }
  const colors = [...new Set(lines.map(x => x.color))].filter(c => !/^#f{3,8}$/i.test(c))
  return { doodle: canvas.toDataURL(), colors: colors.length ? colors : ['#263544'], strokes: lines }
}

export type Cast = {
  /** In the order of the row. It stays the same object for a whole race. */
  team: Creature[]
  /** The same animals, each with its clay once that is there. */
  looks: Creature[]
}
/** Fetches everybody's animal as soon as all ids are known. mine: my own, straight from its training. racing: the race waits for nobody, so a ready-made animal stands in for one that does not come. */
export function useCast(players: Player[], course: string, drawings: Record<string, Stroke[]>, you: string, racing: boolean, mine?: Creature): Cast | undefined {
  const ids = players.map(p => p.creatureId ?? ''), key = ids.every(Boolean) ? ids.join() : ''
  const [got, set] = useState<{ key: string; animals: Creature[] }>()
  const [clays, bake] = useState<Record<string, ArrayBuffer>>({}), [tries, again] = useState(0)
  useEffect(() => {
    if (!key || got?.key === key) return
    let here = true, later: ReturnType<typeof setTimeout>
    void Promise.all(ids.map((id, i) => players[i].id === you && mine?.id === id ? mine : racing ? Promise.race([animal(id, course), pause(LATE).then(() => stand(id, course))]) : animal(id, course))).then(animals => {
      if (!here) return
      set({ key, animals })
      for (const c of animals) if (hasClay(c)) void clay(c.skin_url!).then(bytes => { if (here && bytes) bake(old => ({ ...old, [c.id]: bytes })) })
    }).catch(() => { if (here) later = setTimeout(() => again(n => n + 1), 1500) })
    return () => { here = false; clearTimeout(later) }
  }, [key, tries, racing])
  const team = useMemo(() => got && got.key === key ? got.animals.map((c, i) => {
    const p = players[i], lines = drawings[p.id]
    // The server keeps the drawing with the animal. A practice animal has to be dressed here.
    const art = c.id.startsWith('practice-') && c !== mine && lines ? picture(lines) : undefined
    return { ...c, ...art, skin_url: hasClay(c) ? undefined : c.skin_url }
  }) : undefined, [got, key])
  const looks = useMemo(() => team?.map((c, i) => {
    const bytes = clays[c.id]
    if (!bytes) return c
    const look = { ...c, skin_url: got!.animals[i].skin_url }
    restoreClay(look, bytes)
    return look
  }), [team, clays])
  return team && looks && { team, looks }
}
