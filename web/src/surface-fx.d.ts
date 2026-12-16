import type { Camera, Object3D } from 'three'

/** Sand splashes, ice scratches and sprays, snow puffs: one instance for all racers. */
export type SurfaceFx = {
  /** Add to the z-up group (the simulator's own axes), the same group the clay bodies live in. */
  object3D: Object3D
  /** Call once per frame after the physics step (reads racer.events, so before the next racer.update). About 0.1-0.2 ms, no allocation. */
  update(dt: number, camera?: Camera): void
  /** Removes object3D and frees its geometry and materials. */
  dispose(): void
}

/**
 * racers: the live Racer objects (read only). opts.quality: 'high' (2200 particles + 300 ground marks) or 'low' (a quarter).
 * opts.lane(racer, index): where racer `index` is drawn sideways; pass the game's lane() so effects sit under each racer
 * (default: the Snowplay formula lanes[i] + 0.74 * tanh(racer.y)). opts.colors: ground tints { sand, ice, snow, grass, mud, jelly } as hex strings. Surfaces: sand, ice, snow, grass, mud, jelly.
 * 2 draw calls in total.
 */
export function makeSurfaceFx(
  racers: object[],
  opts?: { quality?: 'high' | 'low'; lane?: (racer: any, index: number) => number; colors?: { sand?: string; ice?: string; snow?: string; grass?: string; mud?: string; jelly?: string } },
): SurfaceFx
