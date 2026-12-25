// The leaderboard of Guess the Doodle. rooms/ keeps it, web/ shows it.
export const POINTS_MAX = 5000 // ten doodles, all named at the first step
export type BoardRow = { rank: number; name: string; points: number; you?: true }
/** Best game of each player: of this UTC day, and of the last seven. players: on the board today.
 *  would: the place today of a score that is not on the board yet. next: who is just above. */
export type GuessBoard = { today: BoardRow[]; week: BoardRow[]; you?: { rank: number; points: number }; players: number; would?: { rank: number; next?: BoardRow } }
