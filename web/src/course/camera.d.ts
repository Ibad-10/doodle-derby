import type { Racer } from '../sim.js'
import type { Road } from './course.js'
type Rig = { back: number; up: number; ahead: number; fov: number }
export type View = { position: [number, number, number]; target: [number, number, number]; fov: number }
export const RIGS: { portrait: Rig; landscape: Rig }
export function makeCamera(road: Road, still?: boolean): (dt: number, r: Racer, portrait: boolean) => View
