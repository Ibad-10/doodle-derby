// Gets the picture ready behind the start card, so that nothing is built or compiled once the animals run.
import { useEffect, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as T from 'three'
import { toysReady } from './scene/models'
import type { Level } from './scene/follow'

/** Draws everything once, near or far, solid and see-through, so every shader and shape is on the graphics chip. */
function warm(gl: T.WebGLRenderer, scene: T.Scene, camera: T.Camera) {
  const undo: (() => void)[] = [], fading = new Set<T.Material>()
  scene.traverse((o) => {
    const { visible, frustumCulled, castShadow } = o, m = (o as T.Mesh).material
    undo.push(() => Object.assign(o, { visible, frustumCulled, castShadow }))
    o.visible = true
    o.frustumCulled = false
    if (m && !Array.isArray(m) && m.userData.fades) { fading.add(m); o.castShadow = true }
  })
  const flip = () => { for (const m of fading) { m.transparent = !m.transparent; m.needsUpdate = true } }
  gl.render(scene, camera)
  flip()
  gl.render(scene, camera)
  flip()
  for (const f of undo) f()
}

/** Calls done once all is drawn, and before that asks for the lightest scenery if this phone is slow.
 *  late: too close to GO to build another one. */
export function Prepare({ level, late, lighter, done }: { level: Level; late: () => boolean; lighter: () => void; done: () => void }) {
  const own = useRef({ toys: false, wait: 3, warmed: false, times: [] as number[], over: false }).current
  useEffect(() => { void toysReady.catch(() => {}).then(() => { own.toys = true }) }, [own])
  useFrame(({ gl, scene, camera }, dt) => {
    if (own.over || !own.toys || own.wait-- > 0) return
    if (!own.warmed) {
      warm(gl, scene, camera)
      own.warmed = true
      own.wait = 2
      return
    }
    own.times.push(dt * 1000)
    if (level > 0 && own.times.length < 10) return
    // Only the picture is timed here. The race itself still has to fit into the same frame.
    if (level > 0 && own.times.sort((a, b) => a - b)[5] > 24 && !late()) {
      Object.assign(own, { wait: 3, warmed: false, times: [] })
      return lighter()
    }
    own.over = true
    done()
  })
  return null
}
