import type { World } from '../../../shared/worlds'

export type Surface = 'sand' | 'ice' | 'snow' | 'grass' | 'mud' | 'jelly'
export type Kind = 'pots' | 'cart' | 'boulder' | 'geyser' | 'beetle' | 'buckets' | 'boots' | 'logs' | 'lift' | 'zipper' | 'plough' | 'snowball'
export type ObstacleDef = { kind: Kind; s: number; side?: number; way?: 'across' | 'along' }
export type CourseDef = { id: string; name: string; width: number; start?: number; sections: [number, number, number, Surface][]; obstacles: ObstacleDef[] }
export type Point = { s: number; x: number; y: number; z: number; yaw: number }
export type Place = Omit<Point, 's'> & { slope: number }
/** solid: bumps and throws. launch: a jump pad, good to hit. splash: water that shoves. show: only for looks. */
export type Part = {
  name: string
  shape: 'box' | 'sphere' | 'capsule' | 'cylinder'
  /** Half sizes. box [x, y, z], sphere [r], capsule and cylinder [r, half length] along local z. */
  size: number[]
  role: 'solid' | 'launch' | 'splash' | 'show'
}
export type Pose = { position: [number, number, number]; quaternion: [number, number, number, number] }
/** An obstacle on a road. It can go straight into pose(). */
export type Obstacle = ObstacleDef & { id: number; at: Road['at']; parts: Part[] }
export type Road = {
  course: CourseDef; points: Point[]; surfaces: { world: Surface; from: number; to: number }[]; obstacles: Obstacle[]; length: number; width: number
  at(s: number, side?: number): Place
  find(x: number, y: number, near?: number): { s: number; side: number }
  surface(s: number): Surface
}
export const COURSES: Record<string, CourseDef & { id: World }>
export const STARTS: number[]
export function road(course: CourseDef): Road
/**
 * The moving parts of each kind, in the order pose() returns them:
 * pots: pot0-2. cart: cart0-1. boulder: rock. geyser: jet0-2 (below the road when quiet). beetle: shell, head, wing0-1.
 * buckets: water0-3 (falls from the bucket, then below the road), bucket0-3. boots: boot0-3. logs: log0-2, rope0-2.
 * lift: bag, cabin. zipper: jaw0-1. plough: blade0-1 (posts stand still at 5.2 m each side). snowball: ball.
 */
export const PARTS: Record<Kind, Part[]>
/** Place of every part at race second t (may be negative). MuJoCo axes: x forward, y left, z up; quaternion [w, x, y, z]. Pure. */
export function pose(o: Obstacle, t: number): Pose[]
/** The stretch of road an obstacle can touch: [from, to] in metres. */
export function area(o: Obstacle): [number, number]
/** The road's direction at a place, as a quaternion. */
export function facing(p: Place): Pose['quaternion']
/** Metres from a point to the skin of a part; negative inside. */
export function gap(part: Part, pose: Pose, x: number, y: number, z: number): number
