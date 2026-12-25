// The race camera: behind and above, looking down the road. Numbers from lab/track/DESIGN.md. Same axes as course.js.
export const RIGS = { portrait: { back: 5.4, up: 4.15, ahead: 5, fov: 65 }, landscape: { back: 5.4, up: 4.15, ahead: 4.6, fov: 60 } }
const AIM = 0.45, TURN = Math.PI / 4, STAY = 0.72 // looks 45 cm above the ground; turns 45 degrees a second at most; keeps a little to the middle, away from trees and tents
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), part = (dt, time) => 1 - Math.exp(-dt / time)

/** One camera for one race. Call it once a picture: it returns { position, target, fov }. still: reduced motion. */
export function makeCamera(road, still = false) {
  let s, side, z, yaw, away = 0
  return function follow(dt, r, portrait) {
    if (s === undefined) { s = r.s; side = r.side; z = road.at(s).z; yaw = road.at(s).yaw }
    const down = r.downFor > 0 || r.dazed > 0
    s += (r.s - s) * part(dt, 0.09)
    side += (r.side - side) * part(dt, 0.22)
    const here = road.at(s, side), next = road.at(s + 4, side), bend = wrap(Math.atan2(next.y - here.y, next.x - here.x) - here.yaw)
    z += (here.z - z) * part(dt, 0.2)
    // After a knock it keeps its last direction and steps back, so the tumble stays in the picture.
    if (!down) yaw += Math.max(-TURN * dt, Math.min(TURN * dt, wrap(here.yaw + 0.35 * bend - yaw) * part(dt, 0.18)))
    away += ((down && !still ? 1 : 0) - away) * part(dt, down ? 0.08 : 0.2)
    const { back, up, ahead, fov } = portrait ? RIGS.portrait : RIGS.landscape, c = Math.cos(yaw), k = Math.sin(yaw), b = back + 0.8 * away, eye = road.at(s, side * STAY), aim = road.at(s, side * 0.86)
    return { position: [eye.x - c * b, eye.y - k * b, z + up + 0.5 * away], target: [aim.x + c * ahead, aim.y + k * ahead, z + AIM], fov }
  }
}
