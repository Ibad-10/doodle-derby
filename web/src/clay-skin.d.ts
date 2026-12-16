import type { Object3D } from 'three'

/** The player's clay sculpture (GLB from make_skin), bound to the live physics of one racer. */
export type ClaySkin = {
  /** Add to the racer's z-up group (the simulator's own axes). Hide the plain body and its legs while it is shown. */
  object3D: Object3D
  /** Call once per frame, after the physics step. A few matrix writes (about 0.01-0.05 ms). */
  update(): void
  /** Removes object3D from its parent and frees the geometry and the cloned materials. */
  dispose(): void
  /**
   * How it was bound: 'legs' (clay legs follow the physics legs), 'chain' (legless body bends with the chain) or
   * 'ride' (the whole sculpture rides on the torso; style 'waddle' | 'trot' | 'ripple' | 'slither' | 'car').
   * reason says why skinning was not used; ms is the one-off fit time.
   */
  report: { ok: boolean; mode: 'legs' | 'chain' | 'ride'; style: string; reason: string; ms: number; metrics: Record<string, unknown> }
}

/**
 * Fits the sculpture to the racer once (well under 150 ms) and returns the skin. Never throws.
 * Returns null only when the GLB has no usable mesh; the caller then keeps the plain clay body.
 * opts.guess: what the player drew; anything with wheels (car, bike, bus...) rides as a car.
 */
export function makeClaySkin(gltfScene: Object3D, racer: object, opts?: { guess?: string; mode?: 'legs' | 'chain' | 'ride' }): ClaySkin | null

/**
 * Same result, but yields a frame between the fitting phases so no block of main-thread work is long:
 * 12-60 ms per creature once the page is warm, and at most about 70 ms per block for the first creature on a cold page
 * (the sync version can take about 150 ms then). Prefer this one during the countdown.
 */
export function makeClaySkinAsync(gltfScene: Object3D, racer: object, opts?: { guess?: string; mode?: 'legs' | 'chain' | 'ride' }): Promise<ClaySkin | null>
