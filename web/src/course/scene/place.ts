import type { Road } from '../course.js'

export function verge(r: Road, s: number, side: number, radius: number) {
  const p = r.at(s, side), clearance = r.width / 2 + radius + .04
  for (const q of r.points) {
    if ((q.x - p.x) ** 2 + (q.y - p.y) ** 2 < clearance ** 2) return false
  }
  for (const end of [-1, 1]) for (let i = .5; i <= 16; i += .5) {
    const q = r.at((end < 0 ? 0 : r.length) + end * i)
    if ((q.x - p.x) ** 2 + (q.y - p.y) ** 2 < clearance ** 2) return false
  }
  return true
}

export function busy(r: Road, s: number) {
  return r.obstacles.some(o => Math.abs(s - o.s) < (o.kind === 'plough' ? 8 :
    o.kind === 'snowball' || o.way === 'along' ? 12 : o.kind === 'logs' || o.kind === 'cart' ? 4 : 2))
}

// A camera or remote racer can jump anywhere. World X is not progress on a bend.
export function locate(r: Road, x: number, y: number) {
  let near = 0, best = Infinity
  for (let i = 0; i < r.points.length; i += 4) {
    const p = r.points[i], d = (x - p.x) ** 2 + (y - p.y) ** 2
    if (d < best) { best = d; near = p.s }
  }
  return r.find(x, y, near)
}
