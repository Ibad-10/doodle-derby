import { useEffect, useState } from 'react'
import { LoadingManager, Mesh, Texture, type Group } from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { makeClaySkin, type ClaySkin } from './clay-skin.js'
import { api, type Creature } from './game'
import type { Racer } from './sim.js'

type Source = { end: number; bytes?: ArrayBuffer; pending?: Promise<void>; next: number }
const sources = new Map<string, Source>()
const saved=new WeakMap<Creature,ArrayBuffer>()
export function restoreClay(c:Creature,bytes:ArrayBuffer){saved.set(c,bytes)}
function source(c: Creature) {
  const path = c.skin_url
  if (!path || !/^\/(?:fixtures\/)?skins\/[\w-]+\.glb$/.test(path)) return
  if (!path.startsWith('/fixtures/') && !api) return
  const url = path.startsWith('/fixtures/') ? path : api + path
  let entry = sources.get(url)
  if (!entry) {
    if (sources.size >= 6) sources.delete(sources.keys().next().value!)
    entry = { end: Date.now() + 60000, next: 0 }
    sources.set(url, entry)
  }
  return { url, entry }
}

/** There will be no sculpture: it failed, or it took too long. */
export function clayLost(c: Creature) {
  if (saved.has(c)) return false
  const item = source(c)
  return !item || (!item.entry.bytes && Date.now() >= item.entry.end)
}

// The workshop and countdown share a deadline and bytes, never a live rig or material.
export function pollClay(c: Creature, ready?: (bytes: ArrayBuffer) => void, r?: Racer) {
  const local=saved.get(c)
  if(local){ready?.(local);return}
  const item = source(c)
  if (!item) return
  const { url, entry } = item
  let timer = 0,
    stopped = false
  async function poll() {
    if (stopped || r?.time) return
    if (entry.bytes) {
      ready?.(entry.bytes)
      return
    }
    const now = Date.now()
    if (now >= entry.end) return
    if (!entry.pending && now >= entry.next) {
      entry.next = now + 2000
      entry.pending = fetch(url, { signal: AbortSignal.timeout(Math.min(8000, entry.end - now)) })
        .then(async (response) => {
          if (response.status === 200) entry.bytes = await response.arrayBuffer()
          if (response.status === 404) entry.end = 0
        })
        .catch(() => {})
        .finally(() => {
          entry.pending = undefined
        })
    }
    await entry.pending
    if (stopped || r?.time) return
    if (entry.bytes) ready?.(entry.bytes)
    else if (Date.now() < entry.end) timer = window.setTimeout(poll, Math.max(100, entry.next - Date.now()))
  }
  void poll()
  return () => {
    stopped = true
    clearTimeout(timer)
  }
}

function release(group: Group) {
  group.traverse((obj) => {
    if (!(obj instanceof Mesh)) return
    obj.geometry.dispose()
    for (const mat of [obj.material].flat()) {
      for (const tex of Object.values(mat)) {
        if (tex instanceof Texture) {
          tex.dispose()
          tex.image?.close?.()
        }
      }
      mat.dispose()
    }
  })
}

export function useClay(c: Creature, r: Racer, exhibition=false) {
  const [skin, set] = useState<ClaySkin>()
  useEffect(() => {
    let active = true,
      scene: Group | undefined,
      adapter: ClaySkin | null = null
    const stop = pollClay(
      c,
      (bytes) => {
        const manager = new LoadingManager()
        manager.setURLModifier((path) => {
          if (!/^(data:|blob:)/.test(path)) throw Error('Expected embedded sculpture resources')
          return path
        })
        new GLTFLoader(manager)
          .parseAsync(bytes, '')
          .then((gltf) => {
            if (!active || (!exhibition&&r.time > 0)) {
              release(gltf.scene)
              return
            }
            scene = gltf.scene
            adapter = makeClaySkin(scene, r, { guess: c.name })
            if (adapter) set(adapter)
          })
          .catch(() => {
            /* Keep the puffed drawing if the GLB cannot bind. */
          })
      },
      exhibition?undefined:r,
    )
    return () => {
      active = false
      stop?.()
      adapter?.dispose()
      if (scene) release(scene)
    }
  }, [r, c.skin_url, c.name])
  return skin
}
