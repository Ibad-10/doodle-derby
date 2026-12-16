import type { Creature } from './game'

// Everything stays in this browser. Every call resolves quietly when storage is blocked or full.
export type Result = { track: string; time: number; place: number; at?: number }
export type Extra = {
  riddle?: string
  guess?: string
  guesses?: { name: string; confidence: number }[]
  notes?: string
  roast?: string
}
export type Saved = {
  id: string
  creature: Creature
  extra: Extra
  saved: number
  results: Result[]
  glb?: Blob
  still?: { key: string; url: string }
}

const NAME = 'doodle-derby-gallery',
  STORE = 'creatures',
  KEEP = 24
let opening: Promise<IDBDatabase | undefined> | undefined

function open() {
  opening ??= new Promise<IDBDatabase | undefined>((resolve) => {
    try {
      const req = indexedDB.open(NAME, 1)
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains(STORE))
          req.result.createObjectStore(STORE, { keyPath: 'id' })
      }
      req.onsuccess = () => {
        const db = req.result
        db.onversionchange = () => {
          db.close()
          opening = undefined
        }
        resolve(db)
      }
      req.onerror = req.onblocked = () => resolve(undefined)
    } catch {
      resolve(undefined)
    }
  }).then((db) => {
    if (!db) opening = undefined
    return db
  })
  return opening
}

async function run<T>(
  mode: IDBTransactionMode,
  work: (store: IDBObjectStore) => IDBRequest<T> | void,
): Promise<T | undefined> {
  try {
    const db = await open()
    if (!db) return
    return await new Promise<T | undefined>((resolve) => {
      const tx = db.transaction(STORE, mode)
      let value: T | undefined
      const req = work(tx.objectStore(STORE))
      if (req) req.onsuccess = () => (value = req.result)
      tx.oncomplete = () => resolve(value)
      tx.onerror = tx.onabort = (e) => {
        e.preventDefault()
        resolve(undefined)
      }
    })
  } catch {
    return
  }
}

const get = (id: string) => run<Saved>('readonly', (s) => s.get(id))
const put = (item: Saved) => run('readwrite', (s) => void s.put(item)).then(() => item)

async function update(id: string, change: (item: Saved) => void) {
  const item = (await get(key(id))) ?? (await get(id))
  if (!item) return false
  change(item)
  await put(item)
  return true
}

// Writes run one after another, so a sculpture or a result never overtakes the save it belongs to.
let chain: Promise<unknown> = Promise.resolve()
function serial<T>(work: () => Promise<T>): Promise<T | undefined> {
  const next = chain.then(work).catch(() => undefined)
  chain = next
  return next
}
const early = new Map<string, Blob>()

function plain(c: Creature): Creature {
  // Voice clips and per-race state stay out of storage; the rest is kept whole.
  const { call: _call, heard: _heard, ...rest } = c
  return JSON.parse(JSON.stringify(rest))
}

// Demo and practice creatures share ids, so a different drawing under a known id gets its own shelf slot.
const aliases = new Map<string, string>()
const key = (id: string) => aliases.get(id) ?? id
// The gallery calls this before "Race again", so the new result lands on this shelf slot.
export function racing(item: Saved) {
  aliases.set(item.creature.id, item.id)
}

export function saveCreature(creature: Creature, extra: Extra = {}) {
  return serial(async () => {
    if (!creature?.id || !creature.race) return
    let id = key(creature.id),
      old = await get(id)
    if (old && old.creature.doodle !== creature.doodle) {
      id = creature.id + '~' + Date.now().toString(36)
      old = undefined
    }
    aliases.set(creature.id, id)
    const item: Saved = {
      ...old,
      id,
      creature: plain(creature),
      extra: { ...old?.extra, ...extra },
      saved: old?.saved ?? Date.now(),
      results: old?.results ?? [],
    }
    const glb = early.get(creature.id)
    if (glb) {
      item.glb = glb
      delete item.still
      early.delete(creature.id)
    }
    await put(item)
    const all = (await listCreatures()).slice(KEEP)
    if (all.length) await run('readwrite', (s) => void all.forEach((old) => s.delete(old.id)))
  })
}

export function addGlb(id: string, blob: Blob) {
  return serial(async () => {
    const done = await update(id, (item) => {
      item.glb = blob
      delete item.still
    })
    if (!done && blob?.size) early.set(id, blob)
  })
}

export function addResult(id: string, { track, time, place }: Result) {
  return serial(async () => {
    if (!Number.isFinite(time) || !Number.isFinite(place)) return
    await update(id, (item) => {
      item.results = [...item.results, { track: String(track), time, place, at: Date.now() }].slice(-60)
    })
  })
}

export function keepStill(id: string, kind: string, url: string) {
  return serial(() =>
    update(id, (item) => {
      item.still = { key: kind, url }
    }),
  )
}

export async function listCreatures(): Promise<Saved[]> {
  const all = await run<Saved[]>('readonly', (s) => s.getAll() as IDBRequest<Saved[]>)
  return (all ?? []).filter((item) => item?.creature?.race).sort((a, b) => b.saved - a.saved)
}

export function removeCreature(id: string) {
  return serial(() => run('readwrite', (s) => void s.delete(id)))
}

export function bestTimes(results: Result[]) {
  const best = new Map<string, Result>()
  for (const r of results) if (!best.has(r.track) || r.time < best.get(r.track)!.time) best.set(r.track, r)
  return [...best.values()]
}
