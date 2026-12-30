export type Result = { track: string; time: number; place: number; at?: number }

/** How many races a creature remembers. */
export const KEPT = 60

/** Every race from both copies once, oldest first. */
export function mergeResults(a: Result[], b: Result[]): Result[] {
  const all = new Map([...a, ...b].map((r) => [[r.at, r.track, r.time, r.place].join('|'), r]))
  return [...all.values()].sort((x, y) => (x.at ?? 0) - (y.at ?? 0)).slice(-KEPT)
}
