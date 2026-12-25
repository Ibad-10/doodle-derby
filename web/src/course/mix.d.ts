import type { CourseDef, Kind } from './course.js'
import type { World } from '../../../shared/worlds'
export const REACH: Record<Kind, [number, number]>
export function mix(world: World, seed: number): CourseDef & { id: World; seed: number }
