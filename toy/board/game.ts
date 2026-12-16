// Stand-in for ../web/src/game.ts on the test page: the same names Draw.tsx imports, with silent sounds.
export type Course = { id: string; text: string; texts?: string[]; hint?: string; track: [string, number][] }
export const sound = (_name: string) => {}
export function effect(_kind: 'bells' | 'scratch' | 'crowd') {}
