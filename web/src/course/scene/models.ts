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

// Keep the synchronous clay primitives if a download fails or the tour is offline.
export const toysReady = typeof window === 'undefined' ? Promise.resolve(undefined) :
  Promise.all([load('course'), load('verge').catch(() => ({}))])
    .then(([course, verge]) => ({ ...course, ...verge })).catch(() => undefined)
