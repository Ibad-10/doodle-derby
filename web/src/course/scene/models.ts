import type * as T from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'

export type Library = Record<string, T.BufferGeometry>

export async function decode(data: ArrayBuffer) {
  const { scene } = await new GLTFLoader().parseAsync(data, '')
  const library: Library = {}
  scene.traverse(node => {
    // Lazy chunks may have different Mesh constructors during a Vite reload.
    const mesh = node as T.Mesh<T.BufferGeometry, T.Material>
    if (!mesh.isMesh) return
    mesh.geometry.userData.origin = mesh.position.clone()
    library[mesh.name] = mesh.geometry
    mesh.material.dispose()
  })
  return library
}

export async function load(name: string) {
  const response = await fetch(`/assets/${name === 'verge' ? 'ground' : 'toys'}/${name}.glb`)
  if (!response.ok) throw Error(`Missing ${name} models`)
  return decode(await response.arrayBuffer())
}

let common: Promise<Library> | undefined
const cache = new Map<string, Promise<Library | undefined>>()

// The fans and moving hardware are shared. Fetch only the selected landscape.
export function toysReady(id: string) {
  const key = id === 'jungle' || id === 'candy' ? id : 'verge'
  let ready = cache.get(key)
  if (!ready) {
    const extra = key === 'jungle' ? import('./jungle').then(m => m.models) :
      key === 'candy' ? import('./candy').then(m => m.models) : load('verge').catch(() => ({}))
    ready = Promise.all([common ??= load('course'), extra])
      .then(([course, models]) => ({ ...course, ...models })).catch(() => undefined)
    cache.set(key, ready)
  }
  return ready
}
