// node tools/glbinfo.mjs file.glb : bbox + where the mass sits, to work out SF3D's axes
import fs from 'node:fs'

export function readGlbPositions(file) {
  const b = fs.readFileSync(file)
  const jsonLen = b.readUInt32LE(12)
  const gltf = JSON.parse(b.subarray(20, 20 + jsonLen).toString())
  const binStart = 20 + jsonLen + 8
  const out = []
  for (const mesh of gltf.meshes) for (const p of mesh.primitives) {
    const acc = gltf.accessors[p.attributes.POSITION], bv = gltf.bufferViews[acc.bufferView]
    const off = binStart + (bv.byteOffset || 0) + (acc.byteOffset || 0)
    const stride = bv.byteStride || 12
    for (let i = 0; i < acc.count; i++) out.push([0, 4, 8].map((k) => b.readFloatLE(off + i * stride + k)))
  }
  return { gltf, pos: out }
}

if (process.argv[2]) {
  for (const f of process.argv.slice(2)) {
    const { gltf, pos } = readGlbPositions(f)
    const lo = [0, 1, 2].map((k) => Math.min(...pos.map((p) => p[k]))), hi = [0, 1, 2].map((k) => Math.max(...pos.map((p) => p[k])))
    console.log(f, 'verts', pos.length, 'nodes', JSON.stringify(gltf.nodes.map((n) => ({ m: n.mesh, r: n.rotation, s: n.scale, t: n.translation }))))
    console.log(' lo', lo.map((v) => v.toFixed(3)).join(' '), ' hi', hi.map((v) => v.toFixed(3)).join(' '))
    // for x and z: mean height of the top 10% of verts near each end
    for (const k of [0, 2]) {
      const span = hi[k] - lo[k]
      for (const [name, sel] of [['min', (p) => p[k] < lo[k] + 0.2 * span], ['max', (p) => p[k] > hi[k] - 0.2 * span]]) {
        const s = pos.filter(sel)
        const top = Math.max(...s.map((p) => p[1]))
        console.log(`  axis ${'xyz'[k]} ${name} end: n=${s.length} topY=${top.toFixed(3)}`)
      }
    }
  }
}
