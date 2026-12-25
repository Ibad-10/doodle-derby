import type { Creature } from '../game'
import type { Road, Surface } from './course.js'
export const GRIP: Record<Surface, { friction: number; drag: number; solref: [number, number] }>
export function onRoad(race: Creature['race'], road: Road, floor?: string): Creature['race']
export function bestGear(gears: Creature['gears'], world: Surface): number
