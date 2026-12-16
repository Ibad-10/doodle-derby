import type { Object3D } from 'three'

/** The player's drawing as a puffy toy, bound to the live physics of one racer. */
export type DoodleSkin = {
  /** Add to the racer's z-up group (the simulator's own axes). */
  object3D: Object3D
  /** Call once per frame, after the physics step. Well under 1 ms. */
  update(): void
  /** Removes object3D from its parent and frees the geometry, texture and materials. */
  dispose(): void
  /** How it was built: 'legs' (drawn legs follow the physics legs), 'wheels' or 'rigid' (drawing on the torso, clay legs below) or 'chain' (legless). */
  report: { mode: string; mirrored: boolean; open: boolean; triangles: number; vertices: number; ms: number }
}

/**
 * Builds the toy from the doodle PNG (data URL). Never throws: resolves to null when the drawing
 * cannot be read or bound, and the caller keeps the plain clay body.
 */
export function makeDoodleSkin(doodleDataUrl: string, plan: object | null | undefined, racer: object): Promise<DoodleSkin | null>
