export type Surface = 'sand' | 'ice' | 'snow' | 'grass' | 'mud' | 'jelly'
export type Kind = 'pots' | 'cart' | 'boulder' | 'geyser' | 'beetle' | 'buckets' | 'boots' | 'logs' | 'lift' | 'zipper' | 'plough' | 'snowball'
export type CourseDef = { id: string; name: string; width: number; sections: [number, number, number, Surface][]; obstacles: { kind: Kind; s: number; side?: number }[] }
export type Point = { s: number; x: number; y: number; z: number; yaw: number }
export type Road = {
  course: CourseDef; points: Point[]; surfaces: { world: Surface; from: number; to: number }[]; length: number; width: number
  at(s: number, side?: number): Omit<Point, 's'> & { slope: number }
  find(x: number, y: number, near?: number): { s: number; side: number }
  surface(s: number): Surface
}
export const COURSES: Record<string, CourseDef>
export const STARTS: number[]
export function road(course: CourseDef): Road
