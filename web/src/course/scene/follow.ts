import type { Road } from '../course.js'

export type Level = 0 | 1 | 2

// The settled high-follow rig from the track design. Three uses (x, z, -y).
export function follow(r: Road, s: number, portrait: boolean, orbit = 0, elevation = 0) {
  const p = r.at(s)
  const angle = p.yaw + .35 * (r.at(s + 4).yaw - p.yaw) + orbit
  const point = (d: number, h: number): [number, number, number] =>
    [p.x + d * Math.cos(angle), p.z + h, -(p.y + d * Math.sin(angle))]
  return {
    eye: point(-5.4, 4.15 + elevation),
    target: point(portrait ? 5 : 4.6, .45),
    fov: portrait ? 65 : 60,
  }
}

// Boris Bikes' rolling frame windows and one recovery attempt (MIT, see CREDITS.md).
export function pace() {
  let skip = 30, elapsed = 0, fast = 0, tried = false
  const samples: number[] = []
  return (ms: number, level: Level): Level => {
    if (skip-- > 0) return level
    samples.push(ms)
    elapsed += ms
    if (elapsed < 1500 || samples.length < 12) return level
    samples.sort((a, b) => a - b)
    const slow = samples[samples.length >> 1] > 21
    fast = samples[Math.floor(samples.length * .9)] < 18 ? fast + 1 : 0
    elapsed = samples.length = 0
    if (slow && level > 0) {
      skip = 12
      return level === 2 ? 1 : 0
    }
    if (!tried && fast >= 5 && level < 2) {
      tried = true
      skip = 12
      return level === 0 ? 1 : 2
    }
    return level
  }
}
