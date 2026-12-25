import * as T from 'three'

export const dyes = ['#ee2661', '#159eff', '#ffad09', '#8b45ee'].map(c => new T.Color(c))

function coat(root: T.Object3D) {
  const dye = new T.Color(), strength = { value: 0 }
  const originals = new Map<T.Mesh, T.Material | T.Material[]>()
  const copies = new Map<T.Material, T.Material>()
  function tint(src: T.Material) {
    if (copies.has(src)) return copies.get(src)!
    const m = src.clone()
    m.customProgramCacheKey = () => src.customProgramCacheKey() + '-paint'
    m.onBeforeCompile = (sh, renderer) => {
      src.onBeforeCompile(sh, renderer)
      sh.uniforms.dye = { value: dye }
      sh.uniforms.wet = strength
      sh.fragmentShader = 'uniform vec3 dye; uniform float wet;\n' + sh.fragmentShader.replace(
        '#include <color_fragment>', `#include <color_fragment>
          diffuseColor.rgb = mix(diffuseColor.rgb, dye, wet * .89);`)
    }
    copies.set(src, m)
    return m
  }
  // Work in racer-local z-up space, even for skins with their own scale and rotation.
  const bounds = new T.Box3()
  root.updateWorldMatrix(true, true)
  const inverse = root.matrixWorld.clone().invert()
  root.traverse(m => {
    if (!(m instanceof T.Mesh)) return
    originals.set(m, m.material)
    m.material = Array.isArray(m.material) ? m.material.map(tint) : tint(m.material)
    if (!m.geometry.boundingBox) m.geometry.computeBoundingBox()
    bounds.union(m.geometry.boundingBox.clone().applyMatrix4(new T.Matrix4().multiplyMatrices(inverse, m.matrixWorld)))
  })
  const centre = bounds.getCenter(new T.Vector3()), size = bounds.getSize(new T.Vector3())
  const drops = new T.InstancedMesh(new T.SphereGeometry(1, 6, 4), new T.MeshPhongMaterial({ shininess: 72 }), 8)
  drops.frustumCulled = false
  root.add(drops)
  const matrix = new T.Matrix4()
  const still = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
  return {
    update(colour: number | string | T.Color, amount: number) {
      dye.set(typeof colour === 'number' && dyes[colour] ? dyes[colour] : colour)
      strength.value = T.MathUtils.smoothstep(amount, 0, .87)
      drops.material.color.copy(dye)
      for (let i = 0; i < drops.count; i++) {
        const a = i * 2.4, u = still ? .25 : ((1 - amount) * 4 + i * .37) % 1
        const radius = .054 * Math.min(size.x, size.y, size.z) * Math.sin(Math.PI * u) * strength.value
        matrix.makeScale(radius, radius, radius * (1.3 + 2 * u))
        drops.setMatrixAt(i, matrix.setPosition(centre.x + .46 * size.x * Math.cos(a),
          centre.y + .46 * size.y * Math.sin(a), centre.z + (.24 - .78 * u * u) * size.z))
      }
      drops.instanceMatrix.needsUpdate = true
    },
    clear() {
      for (const [m, src] of originals) m.material = src
      for (const m of copies.values()) m.dispose()
      root.remove(drops)
      drops.dispose()
      drops.geometry.dispose()
      drops.material.dispose()
    },
  }
}

const coats = new WeakMap<T.Object3D, ReturnType<typeof coat>>()

/** Pass the event's bucket index and racer.painted / 2.5 each frame, including zero. */
export function painted(root: T.Object3D, colour: number | string | T.Color, amount: number) {
  let state = coats.get(root)
  if (!(amount > 0)) {
    state?.clear()
    coats.delete(root)
    return
  }
  if (!state) {
    state = coat(root)
    coats.set(root, state)
  }
  state.update(colour, Math.min(1, amount))
}
