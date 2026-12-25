import * as T from 'three'
import { Clay, cream, ink } from './clay'
import type { Library } from './models'

export function collection(parts: Record<string, (k: Clay) => void>) {
  const models: Library = {}
  for (const [name, make] of Object.entries(parts)) for (const low of [false, true]) {
    const k = new Clay(low)
    make(k)
    models[name + (low ? 'Low' : '')] = k.geometry()
  }
  return models
}

export function eyes(k: Clay, x: number, y: number, z: number, size: number) {
  for (const d of [-1, 1]) {
    k.ball(cream, [x, y*d, z], [size*.65, size, size*1.12], undefined, 7)
    k.ball(ink, [x-size*.57, y*d, z], [size*.25, size*.58, size*.69], undefined, 6)
    if (!k.low) k.ball('#ffffff', [x-size*.8, y*d+.02, z+.04], [.021,.027,.027], undefined, 4)
  }
}

// Keep the tapered end profile used by logFaces on tight bends.
export function twist(k: Clay, colors: string[]) {
  for (const d of [-1,1]) {
    const end = [[.398,.92],[.35,1.04],[.192,1.212],[.048,1.23],[0,1.23]]
    const cap = new T.LatheGeometry(end.map(([r,z]) => new T.Vector2(r,z)), 16)
    k.add(cap.rotateX(d*Math.PI/2), colors[0], [0,0,0])
  }
  const n = 12
  for (let i = 0; i < n; i++) {
    const g = new T.CylinderGeometry(.395, .395, 1.84, 1, 8, true, i*Math.PI/6, Math.PI/6).rotateX(Math.PI/2)
    const p = g.attributes.position, normal = g.attributes.normal
    for (let j = 0; j < p.count; j++) {
      const a = Math.atan2(p.getY(j), p.getX(j)) + p.getZ(j)*1.75
      normal.setXYZ(j, Math.cos(a), Math.sin(a), 0)
      p.setXYZ(j, .395*Math.cos(a), .395*Math.sin(a), p.getZ(j))
    }
    k.add(g, colors[Math.floor(i/2) % colors.length], [0,0,0])
  }
}
