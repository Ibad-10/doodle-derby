import type { Creature } from './game'
import { connect, currentPlayer, logOut, restorePlayer } from './player'
import { KEPT, mergeResults, type Result } from './history'

// A guest's shelf stays in this browser. A player's shelf is also copied to their account.
// Every call resolves quietly when storage is blocked or full.
export type { Result }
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
  // Changes that the account does not have yet.
  unsent?: boolean
}

const NAME = 'doodle-derby-gallery',
  STORE = 'creatures',
  KEEP = 24
let opening: Promise<IDBDatabase | undefined> | undefined
let shelf = NAME

function database(name: string) {
  return new Promise<IDBDatabase | undefined>((resolve) => {
    try {
      const req = indexedDB.open(name, 1)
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
  })
}

// Every player has their own shelf, so two people can share one laptop.
async function open() {
  await restorePlayer()
  const player = currentPlayer()
  const name = player ? `${NAME}-${player.id}` : NAME
  if (name !== shelf) {
    void opening?.then((db) => db?.close())
    opening = undefined
    shelf = name
  }
  opening ??= database(name).then((db) => {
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
  return item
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
    item.unsent = true
    await put(item)
    for (const extra of (await listCreatures()).slice(KEEP)) if (await forget(extra)) await drop(extra.id)
    void send()
  })
}

export function addGlb(id: string, blob: Blob) {
  return serial(async () => {
    const done = await update(id, (item) => {
      item.glb = blob
      delete item.still
      item.unsent = true
    })
    if (!done && blob?.size) early.set(id, blob)
    void send()
  })
}

export function addResult(id: string, { track, time, place }: Result) {
  return serial(async () => {
    if (!Number.isFinite(time) || !Number.isFinite(place)) return
    await update(id, (item) => {
      item.results = [...item.results, { track: String(track), time, place, at: Date.now() }].slice(-KEPT)
      item.unsent = true
    })
    void send()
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
  return serial(async () => {
    const item = await get(id)
    if (item && !(await forget(item))) return false
    await drop(id)
    return true
  })
}

export function bestTimes(results: Result[]) {
  const best = new Map<string, Result>()
  for (const r of results) if (!best.has(r.track) || r.time < best.get(r.track)!.time) best.set(r.track, r)
  return [...best.values()]
}

// The account copy. Local writes come first, so a lost connection never loses a creature.
const drop = (id: string) => run('readwrite', (s) => void s.delete(id))
const clay = (owner: string, id: string) => `${owner}/${encodeURIComponent(id).replace(/[~%]/g, '_')}.glb`

async function upload(owner: string, item: Saved) {
  const { glb, still: _still, unsent: _unsent, ...data } = item
  const db = await connect()
  if (glb) {
    const file = new Blob([glb], { type: 'model/gltf-binary' })
    const { error } = await db.storage.from('clay').upload(clay(owner, item.id), file, { upsert: true })
    if (error) throw error
  }
  // Another device may have raced this creature since our last sync: add to the account's races, never replace them.
  const { data: row, error: unread } = await db
    .from('creatures').select('data,has_glb').eq('user_id', owner).eq('id', item.id).maybeSingle()
  if (unread) throw unread
  const results = mergeResults((row?.data as Saved | undefined)?.results ?? [], item.results)
  const { error } = await db.from('creatures').upsert({
    user_id: owner,
    id: item.id,
    data: { ...data, results },
    has_glb: !!glb || !!row?.has_glb,
    saved: new Date(item.saved).toISOString(),
    updated: new Date().toISOString(),
  })
  if (error) throw error
  return results
}

/** Sends everything the account does not have yet. Returns false when something is still waiting. */
async function sendAll() {
  const owner = currentPlayer()?.id
  if (!owner) return true
  let sent = true
  for (const item of await listCreatures()) {
    if (!item.unsent || currentPlayer()?.id !== owner) continue
    try {
      const results = await upload(owner, item)
      await serial(async () => {
        const now = await get(item.id)
        // A race that finished during the upload stays marked and goes out next time.
        if (!now || now.results.at(-1)?.at !== item.results.at(-1)?.at || now.glb?.size !== item.glb?.size) return
        delete now.unsent
        now.results = results
        await put(now)
      })
    } catch {
      sent = false
    }
  }
  return sent
}
let sending: Promise<boolean> = Promise.resolve(true)
const send = () => (sending = sending.then(sendAll, sendAll))

async function forget(item: Saved) {
  const owner = currentPlayer()?.id
  if (!owner) return true
  try {
    const db = await connect()
    const { error } = await db.from('creatures').delete().eq('user_id', owner).eq('id', item.id)
    if (error) return false
    await db.storage.from('clay').remove([clay(owner, item.id)])
    return true
  } catch {
    return false
  }
}

/** Brings this browser and the account together, then returns the shelf. */
export async function syncCreatures(): Promise<Saved[]> {
  await restorePlayer()
  const owner = currentPlayer()?.id
  if (!owner) return listCreatures()
  await send()
  try {
    const db = await connect()
    const { data: rows, error } = await db
      .from('creatures')
      .select('id,data,has_glb')
      .order('saved', { ascending: false })
      .limit(60)
    if (error) throw error
    for (const row of rows) {
      const known = await get(row.id)
      let glb = known?.glb
      if (!glb && row.has_glb)
        glb = (await db.storage.from('clay').download(clay(owner, row.id))).data ?? undefined
      await serial(async () => {
        const mine = await get(row.id)
        if (mine?.unsent || currentPlayer()?.id !== owner) return
        await put({ ...(row.data as Saved), id: row.id, glb, still: mine?.still })
      })
    }
    const kept = new Set(rows.map((row) => row.id))
    for (const item of await listCreatures())
      if (!item.unsent && !kept.has(item.id) && currentPlayer()?.id === owner) await drop(item.id)
  } catch {
    /* Offline: the copy in this browser is still complete. */
  }
  return listCreatures()
}

/** Puts a guest's creatures on the shelf of the player who just signed up. */
export function moveIn(items: Saved[]) {
  return serial(async () => {
    for (const item of items) await put({ ...item, unsent: true })
  })
}

/** Logs out and takes the player's copy off this device. Returns false when work is still unsaved. */
export async function leave() {
  await chain
  if (!(await send())) return false
  const name = shelf
  await logOut()
  await open() // moves back to the guest shelf and closes the player's
  if (name !== NAME) indexedDB.deleteDatabase(name)
  return true
}

/** After a Google login: copies this browser's guest shelf to the player's shelf. */
export async function bringGuests() {
  const db = await database(NAME)
  if (!db) return
  const items = await new Promise<Saved[]>((resolve) => {
    const ask = db.transaction(STORE).objectStore(STORE).getAll() as IDBRequest<Saved[]>
    ask.onsuccess = () => resolve(ask.result)
    ask.onerror = () => resolve([])
  })
  db.close()
  const known = new Set((await syncCreatures()).map((item) => item.id))
  await moveIn(items.filter((item) => item?.creature?.race && !known.has(item.id)))
  await send()
}
