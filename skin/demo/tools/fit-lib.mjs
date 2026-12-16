// node --import ./tools/three-hook.mjs tools/fit-node.mjs <racer id fragment>=<glb> ...
// Fits clay GLBs to rivals-lake racers headlessly and prints the fit report (no textures, geometry only).
import fs from 'node:fs'
import * as THREE from 'three'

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

