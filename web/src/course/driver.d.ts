import type { Buttons, Racer } from '../sim.js'
import type { Kind } from './course.js'
export function dice(seed: number): () => number
/** way: 1 step left, -1 step right, 0 no free way. */
export function foresee(r: Racer): { kind: Kind; id: number; in: number; way: -1 | 0 | 1 } | null
export function makeDriver(r: Racer, options?: { skill?: number; seed?: number }): () => Buttons
