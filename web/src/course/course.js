// The road, shared by the physics, the picture and the camera. MuJoCo axes: x forward at the start, y left, z up, metres.
// s is metres along the middle of the road; side is metres to the left of it. Everybody races the same road in one shared world.
import { PARTS } from './obstacles.js'
export { PARTS, area, facing, gap, pose } from './obstacles.js'

const STEP = 0.25, RAD = Math.PI / 180
const ease = (u) => u * u * (3 - 2 * u)

/** sections: [metres, turn in degrees (left is positive), rise in metres, surface]. Joins are smooth: turn and rise ease in and out.
 *  start: height of the start line, chosen so no road goes below 0; the drawn skins keep themselves above 0. */
export const COURSES = {
  desert: {
    id: 'desert', name: 'Sun Beetle Canyon', width: 10,
    sections: [[8, 0, 0, 'sand'], [14, 35, 0.6, 'sand'], [12, -50, 0.6, 'sand'], [14, -20, -1.2, 'sand'], [14, 40, 0, 'mud'], [12, 10, 1.2, 'sand'], [14, -45, -1.2, 'sand'], [12, 0, 0, 'sand']],
    obstacles: [
      { kind: 'pots', s: 15 }, { kind: 'cart', s: 27 }, { kind: 'boulder', s: 41, way: 'across' }, { kind: 'geyser', s: 53 },
      { kind: 'beetle', s: 71 }, { kind: 'boulder', s: 82, way: 'along' }, { kind: 'buckets', s: 93 },
    ],
  },
  mountain: {
    id: 'mountain', name: 'Last Lift', width: 10, start: 0.4,
    sections: [[8, 0, 0, 'snow'], [14, -30, 1, 'snow'], [12, 45, 0.6, 'snow'], [10, 0, 0, 'snow'], [10, -25, -1, 'snow'], [14, 15, 0, 'ice'], [12, 20, -1, 'snow'], [8, 0, 0, 'snow']],
    obstacles: [
      { kind: 'boots', s: 15 }, { kind: 'logs', s: 27 }, { kind: 'lift', s: 40 }, { kind: 'zipper', s: 60 },
      { kind: 'plough', s: 70 }, { kind: 'snowball', s: 76 },
    ],
  },
  jungle: {
    id: 'jungle', name: 'Hippo Hollow', width: 10,
    sections: [[8, 0, 0, 'grass'], [16, -45, 1, 'grass'], [14, 15, .6, 'grass'], [14, 45, -1, 'grass'],
      [12, 25, 0, 'mud'], [16, -45, .6, 'grass'], [12, -20, -1.2, 'grass'], [10, 0, 0, 'grass']],
    obstacles: [
      { kind: 'boulder', s: 14 }, { kind: 'pots', s: 26 }, { kind: 'logs', s: 40 }, { kind: 'beetle', s: 56 },
      { kind: 'geyser', s: 68 }, { kind: 'boulder', s: 80 }, { kind: 'pots', s: 92 },
    ],
  },
  candy: {
    id: 'candy', name: 'Jam Jamboree', width: 10,
    sections: [[8, 0, 0, 'jelly'], [12, 25, .6, 'jelly'], [16, 40, .6, 'jelly'], [14, -35, 0, 'sand'],
      [16, -45, -1.2, 'jelly'], [14, 15, 1, 'jelly'], [12, 30, -1, 'jelly'], [8, 0, 0, 'jelly']],
    obstacles: [
      { kind: 'pots', s: 14 }, { kind: 'geyser', s: 25 }, { kind: 'boulder', s: 39 }, { kind: 'buckets', s: 53 },
      { kind: 'logs', s: 67 }, { kind: 'geyser', s: 79 }, { kind: 'boulder', s: 91 },
    ],
  },
}

/** Samples a course every 25 cm. points: { s, x, y, z, yaw }. */
export function road(course) {
  let x = 0, y = 0, z = course.start ?? 0, yaw = 0, s = 0
  const points = [{ s, x, y, z, yaw }], surfaces = []
  for (const [length, turn, rise, world] of course.sections) {
    const n = Math.round(length / STEP), yaw0 = yaw, z0 = z, from = s
    for (let i = 1; i <= n; i++) {
      const next = yaw0 + turn * RAD * ease(i / n), mid = (yaw + next) / 2
      x += Math.cos(mid) * STEP; y += Math.sin(mid) * STEP
      z = z0 + rise * ease(i / n); yaw = next; s += STEP
      points.push({ s, x, y, z, yaw })
    }
    surfaces.push({ world, from, to: s })
  }
  const length = s
  /** The road at s, with straight run-off before the start and after the finish. */
  function at(s, side = 0) {
    const i = Math.min(points.length - 2, Math.max(0, Math.floor(s / STEP))), a = points[i], b = points[i + 1], u = (s - a.s) / STEP, inside = s >= 0 && s <= length
    const yaw = inside ? a.yaw + (b.yaw - a.yaw) * u : s < 0 ? points[0].yaw : points.at(-1).yaw
    const z = inside ? a.z + (b.z - a.z) * u : s < 0 ? points[0].z : points.at(-1).z
    return { x: a.x + (b.x - a.x) * u - Math.sin(yaw) * side, y: a.y + (b.y - a.y) * u + Math.cos(yaw) * side, z, yaw, slope: inside ? (b.z - a.z) / STEP : 0 }
  }
  /** Where a place in the world is on the road: { s, side }. Pass the last s; it looks near there, so it is quick and cannot jump to another part. */
  function find(x, y, near = 0) {
    let best = Infinity, k = 0
    const last = points.length - 1, lo = Math.min(last, Math.max(0, Math.floor((near - 4) / STEP))), hi = Math.max(0, Math.min(last, Math.ceil((near + 6) / STEP))) // before the start and after the finish: the end point
    for (let i = lo; i <= hi; i++) { const d = (points[i].x - x) ** 2 + (points[i].y - y) ** 2; if (d < best) { best = d; k = i } }
    const p = points[k], dx = x - p.x, dy = y - p.y
    return { s: p.s + dx * Math.cos(p.yaw) + dy * Math.sin(p.yaw), side: -dx * Math.sin(p.yaw) + dy * Math.cos(p.yaw) }
  }
  const surface = (s) => (surfaces.find((f) => s < f.to) ?? surfaces.at(-1)).world
  const obstacles = course.obstacles.map((o, id) => ({ ...o, id, at, parts: PARTS[o.kind] }))
  return { course, points, surfaces, obstacles, length, width: course.width, at, find, surface }
}
/** Five start places across the road, middle first. */
export const STARTS = [0, 1.8, -1.8, 3.6, -3.6]
