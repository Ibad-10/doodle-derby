import * as T from 'three'
import type { Road } from '../course.js'

export const ink = '#243149', cream = '#fff2cf', gold = '#ffb817', teal = '#009d99', red = '#e62849'
export const half = Math.PI / 2
export type XYZ = [number, number, number]
export type Model = (k: Clay, index: number) => void

export function random(seed: number) {
  return () => ((seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296)
}

// Three points per corner, one on each face. Smooth across the bevel, flat on
// the panels. Reuse the topology (six faces, twelve bevels, eight corners).
const bevel = new T.BoxGeometry()
const faces = bevel.getAttribute('position')
const normal = bevel.getAttribute('normal')
const triangles = Array.from(bevel.index!.array)
const corners = Array.from({ length: 8 }, () => [] as number[])
for (let i = 0; i < faces.count; i++) {
  const id = +(faces.getX(i) > 0) + 2 * +(faces.getY(i) > 0) + 4 * +(faces.getZ(i) > 0)
  corners[id].push(i)
}
for (const [id, c] of corners.entries()) {
  const odd = (id === 1 || id === 2 || id === 4 || id === 7)
  triangles.push(c[0], c[odd ? 1 : 2], c[odd ? 2 : 1])
  for (let axis = 0; axis < 3; axis++) {
    if (id & (1 << axis)) continue
    const other = corners[id | (1 << axis)]
    const a = (axis + 1) % 3, b = (axis + 2) % 3
    const edge = [c[a], c[b], other[a], other[a], c[b], other[b]]
    triangles.push(...(odd ? edge.reverse() : edge))
  }
}
bevel.setIndex(triangles)

function beveled(size: XYZ, radius: number) {
  const g = bevel.clone(), p = g.getAttribute('position')
  const r = Math.min(radius, Math.min(...size) * .49)
  for (let i = 0; i < p.count; i++) for (let j = 0; j < 3; j++)
    p.setComponent(i, j, faces.getComponent(i, j) * (size[j] - r * 2) + r * normal.getComponent(i, j))
  return g
}

// Bake each fixed collection of shapes into a single indexed, vertex-painted mesh.
// Local axes are the same as the road: forward, left, up.
export class Clay {
  low: boolean

  constructor(low = false) { this.low = low }
  positions: number[] = []
  normals: number[] = []
  colors: number[] = []
  indices: number[] = []
  base = new T.Matrix4()

  at(r: Road, s: number, side = 0, h = 0, turn = 0) {
    const p = r.at(s, side)
    this.base.makeRotationZ(p.yaw + turn).setPosition(p.x, p.y, p.z + h)
  }

  add(g: T.BufferGeometry, color: string, xyz: XYZ, rotation: XYZ = [0, 0, 0]) {
    const m = new T.Matrix4().makeRotationFromEuler(new T.Euler(...rotation, 'ZYX'))
    g.applyMatrix4(m.setPosition(...xyz).premultiply(this.base))
    const { position, normal, color: tint } = g.attributes
    const c = new T.Color(color), offset = this.positions.length / 3
    for (let i = 0; i < position.count; i++) {
      this.positions.push(position.getX(i), position.getY(i), position.getZ(i))
      this.normals.push(normal.getX(i), normal.getY(i), normal.getZ(i))
      const shade = .92 + .08 * normal.getZ(i)
      this.colors.push(c.r * shade * (tint?.getX(i) ?? 1), c.g * shade * (tint?.getY(i) ?? 1), c.b * shade * (tint?.getZ(i) ?? 1))
    }
    for (let i = 0; i < (g.index?.count ?? position.count); i++)
      this.indices.push(offset + (g.index?.getX(i) ?? i))
  }

  ball(c: string, p: XYZ, radii: XYZ, rot?: XYZ, n = 8) {
    if (this.low) n = n >= 12 ? 8 : 5
    this.add(new T.SphereGeometry(1, n, this.low ? (n === 8 ? 4 : 3) : Math.ceil(n * .6)).rotateX(half).scale(...radii), c, p, rot)
  }

  box(c: string, p: XYZ, size: XYZ, radius = 0, rot?: XYZ) {
    this.add(radius && (!this.low || radius >= .12) ? beveled(size, radius) : new T.BoxGeometry(...size), c, p, rot)
  }

  tube(c: string, p: XYZ, bottom: number, top: number, height: number, rot?: XYZ, n = 10) {
    this.add(new T.CylinderGeometry(top, bottom, height, this.low ? Math.min(n, 6) : n).rotateX(half), c, p, rot)
  }

  // Press painted features into the curved surface instead of leaving hard corners sticking out.
  round(radius: number) {
    for (let i = 0; i < this.positions.length; i += 3) {
      const p = this.positions, length = Math.hypot(p[i], p[i + 1], p[i + 2])
      if (length > radius) for (let j = i; j < i + 3; j++) p[j] *= radius / length
    }
  }

  geometry() {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.positions, 3))
    g.setAttribute('normal', new T.Float32BufferAttribute(this.normals, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3))
    g.setIndex(this.indices)
    return g
  }
}

export function paint(width: number, height: number, draw: (c: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  draw(canvas.getContext('2d')!)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}

export function dispose(root: T.Object3D) {
  const materials = new Set<T.Material & { map?: T.Texture | null }>()
  root.traverse(o => {
    if (o instanceof T.Mesh || o instanceof T.Points) {
      o.geometry.dispose()
      materials.add(o.material)
    }
    if (o instanceof T.InstancedMesh || o instanceof T.DirectionalLight) o.dispose()
  })
  for (const m of materials) {
    m.map?.dispose()
    m.dispose()
  }
}
