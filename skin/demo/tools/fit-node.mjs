// node --import ./tools/three-hook.mjs tools/fit-node.mjs <racer id fragment>=<glb> ...
// Fits clay GLBs to rivals-lake racers headlessly and prints the fit report (no textures, geometry only).
import fs from 'node:fs'
import * as THREE from 'three'
import load from '@mujoco/mujoco'
import { Racer } from '../../reference/sim.js'
import { fitClaySkin } from '../../clay-skin.js'

export function glbToScene(file) {
  const b = fs.readFileSync(file)
  const jsonLen = b.readUInt32LE(12)
  const gltf = JSON.parse(b.subarray(20, 20 + jsonLen).toString())
  const bin = b.subarray(20 + jsonLen + 8)
  const read = (ai) => {
    const acc = gltf.accessors[ai], bv = gltf.bufferViews[acc.bufferView]
    const T = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array, 5121: Uint8Array }[acc.componentType]
    const ncomp = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[acc.type]
    const off = (bv.byteOffset || 0) + (acc.byteOffset || 0)
    return new T(bin.buffer.slice(bin.byteOffset + off, bin.byteOffset + off + acc.count * ncomp * T.BYTES_PER_ELEMENT))
  }
  const root = new THREE.Group()
  Object.assign(root.userData, gltf.scenes?.[gltf.scene || 0]?.extras || {}) // like GLTFLoader: extras -> userData
  gltf.nodes.forEach((n) => {
    if (n.mesh == null) return
    for (const p of gltf.meshes[n.mesh].primitives) {
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.BufferAttribute(read(p.attributes.POSITION), 3))
      if (p.indices != null) g.setIndex(new THREE.BufferAttribute(read(p.indices), 1))
      const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial())
      Object.assign(m.userData, n.extras || {})
      if (n.matrix) m.applyMatrix4(new THREE.Matrix4().fromArray(n.matrix))
      if (n.translation) m.position.fromArray(n.translation)
      if (n.rotation) m.quaternion.fromArray(n.rotation)
      if (n.scale) m.scale.fromArray(n.scale)
      root.add(m)
    }
  })
  return root
}

const mj = await load({ locateFile: () => new URL('../node_modules/@mujoco/mujoco/mujoco.wasm', import.meta.url).pathname.replace(/^\/(\w:)/, '$1') })
const rivals = JSON.parse(fs.readFileSync(new URL('../../reference/rivals-lake.json', import.meta.url)))
for (const spec of process.argv.slice(2)) {
  const [id, file] = spec.split('=')
  const c = rivals.find((r) => r.id.includes(id))
  const racer = new Racer(mj, c)
  const scene = glbToScene(file)
  if (process.env.WARM) fitClaySkin(scene, racer) // warm-up (JIT), as a browser would have after the first creature
  const { skin, report } = fitClaySkin(scene, racer, { guess: process.env.GUESS || c.guess })
  console.log(c.id, file.split(/[\\/]/).pop(), skin ? report.mode + (report.style ? '/' + report.style : '') : 'NULL', report.reason, JSON.stringify(report.metrics), report.ms + 'ms')
  if (skin) {
    racer.reset()
    const t = performance.now()
    for (let i = 0; i < 1000; i++) skin.update()
    console.log('  update() x1000:', (performance.now() - t).toFixed(1), 'ms')
    skin.dispose()
  }
  racer.dispose()
}
