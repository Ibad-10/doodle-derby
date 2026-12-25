// Gets the picture ready behind the start card, so that nothing is built or compiled once the animals run.
import { useEffect, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as T from 'three'
import { toysReady } from './scene/models'
import type { Level } from './scene/follow'

const fading = (scene: T.Scene) => {
  const all = new Set<T.Material>()
  scene.traverse((o) => { const m = (o as T.Mesh).material; if (m && !Array.isArray(m) && m.userData.fades) all.add(m) })
  return all
}
const flip = (all: Set<T.Material>) => { for (const m of all) { m.transparent = !m.transparent; m.needsUpdate = true } }

/** Asks for every shader, solid and see-through. The graphics driver makes them on the side while the game goes on. */
function ask(gl: T.WebGLRenderer, scene: T.Scene, camera: T.Camera) {
  const all = fading(scene)
  gl.compile(scene, camera)
  flip(all)
  gl.compile(scene, camera)
  flip(all)
}
/** Draws everything once, near or far, so that every shape and shadow is on the graphics chip. */
function warm(gl: T.WebGLRenderer, scene: T.Scene, camera: T.Camera) {
  const undo: (() => void)[] = [], all = fading(scene)
  scene.traverse((o) => {
    const { visible, frustumCulled, castShadow } = o
    undo.push(() => Object.assign(o, { visible, frustumCulled, castShadow }))
    o.visible = true
    o.frustumCulled = false
    if (all.has((o as T.Mesh).material as T.Material)) o.castShadow = true
  })
  gl.render(scene, camera)
  for (const f of undo) f()
}

/** Calls done once all is drawn, and before that asks for the lightest scenery if this phone is slow.
 *  late: too close to GO for work that holds up the picture. */
export function Prepare({ world, level, late, lighter, done }: { world: string; level: Level; late: () => boolean; lighter: () => void; done: () => void }) {
  const own = useRef({ toys: false, wait: 3, asked: false, times: [] as number[], over: false }).current
  useEffect(() => { void toysReady(world).then(() => { own.toys = true }) }, [own, world])
  useFrame(({ gl, scene, camera }, dt) => {
    if (own.over) return
    if (late()) { own.over = true; return done() }
    if (!own.toys || own.wait-- > 0) return
    if (level > 0 && own.times.length < 8) {
      own.times.push(dt * 1000)
      if (own.times.length < 8) return
      // Only the picture is timed here. The race itself still has to fit into the same frame.
      if (own.times.sort((a, b) => a - b)[4] > 24) { own.wait = 3; return lighter() }
    }
    if (!own.asked) { own.asked = true; return ask(gl, scene, camera) }
    if (!gl.info.programs!.every((x) => (x as unknown as { isReady(): boolean }).isReady())) return
    warm(gl, scene, camera)
    own.over = true
    done()
  })
  return null
}
