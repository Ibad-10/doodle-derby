import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

export type Library = Record<string, T.BufferGeometry>

export async function decode(data: ArrayBuffer) {
  const { scene } = await new GLTFLoader().parseAsync(data, '')
  const library: Library = {}
  scene.traverse(node => {
    if (!(node instanceof T.Mesh)) return
    const geometry: T.BufferGeometry = node.geometry
    geometry.userData.origin = node.position.clone()
    library[node.name] = geometry
    node.material.dispose()
  })
  return library
}

export async function load(name: string) {
  const response = await fetch(`/assets/toys/${name}.glb`)
  if (!response.ok) throw Error(`Missing ${name} models`)
  return decode(await response.arrayBuffer())
}

// Keep the synchronous clay primitives if a download fails or the tour is offline.
export const toysReady = typeof window === 'undefined' ? Promise.resolve(undefined) :
  load('course').catch(() => undefined)
