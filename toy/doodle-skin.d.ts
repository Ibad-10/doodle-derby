import type { Object3D } from 'three'

/** The player's drawing as a plush toy, bound to the live physics of one racer. */
export type DoodleSkin = {
  /** Add to the racer's z-up group (the simulator's own axes). */
  object3D: Object3D
  /** Call once per frame, after the physics step. Well under 1 ms. */
  update(): void
  /** Removes object3D from its parent and frees the geometry, textures and materials. */
  dispose(): void
  /**
   * How it was built: 'legs' (drawn legs follow the physics legs), 'wheels' (drawn wheels roll, clay legs below),
   * 'rigid' (drawing on the torso, clay legs below) or 'chain' (legless).
   */
  report: { mode: string; mirrored: boolean; open: boolean; triangles: number; vertices: number; ms: number }
}

/**
 * Builds the toy from the doodle PNG (data URL). Never throws: resolves to null when the drawing
 * cannot be read or bound, and the caller keeps the plain clay body.
 *
 * `colors` is optional: the creature's colours, main colour first ('#rrggbb'). It is used only when the
 * drawing has no bright colour of its own (black or dark ink), so pass `creature.colors` for the CPU rivals.
 * Without it such a drawing gets a bright colour picked from a small fixed set.
 */
export function makeDoodleSkin(
  doodleDataUrl: string,
  plan: object | null | undefined,
  racer: object,
  colors?: string[] | null,
): Promise<DoodleSkin | null>
