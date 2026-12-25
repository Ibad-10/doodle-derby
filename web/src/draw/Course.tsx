import type { Course } from '../game'
import { GROUND, RIDDLES, TURNS, worldFor } from '../../../shared/worlds'

// The three clues of each course are the same three places in its world's list, so a shuffle always changes the clue.
export function clue(course: Course) {
  const list = RIDDLES[worldFor(course.track)], i = course.texts?.indexOf(course.text) ?? -1, at = TURNS.indexOf(course.id)
  if (Object.values(RIDDLES).some((lines) => lines.includes(course.text))) return course.text // a room sends its own, maybe before its track is known
  return i < 0 || at < 0 ? list.at(-1)! : list[(at >> 1) * 3 + i % 3]
}

const ground: Record<string, [string, string, string]> = {
  sand: ['#ffd66e','#c77931','M4 36Q20 34 40 17Q52 7 70 24L94 37M33 31Q55 22 65 31'],
  ice: ['#92e9fa','#348ac5','M12 29L38 12L55 14L65 8L87 27M24 39L45 23M46 34L55 27M61 37L72 28'],
  snow: ['#fff','#83b6e2','M9 35Q8 18 26 22Q36 0 55 15Q78 9 80 30L92 38M30 36Q42 25 56 33'],
  grass: ['#96dc6b','#328351','M9 38L10 19L26 29L27 12L43 28L55 9L62 25L83 14L80 30L92 25L91 38'],
  mud: ['#c78056','#75412e','M6 34Q23 12 38 22Q47 31 64 17Q81 14 91 36M29 34Q37 31 45 36'],
  jelly: ['#ff97be','#b93c76','M17 36L24 15Q27 6 44 11Q53 16 65 10Q78 10 80 21L86 37M32 28L36 20'],
}

export function Terrain({ course }: { course: Course }) {
  const track = GROUND[worldFor(course.track)]
  return <div className="ink-ground" aria-label="Ground">
    {track.map((name,i)=>{
      const [top,side,path] = ground[name] ?? ground.sand
      return <span key={i}>
        <svg viewBox="0 0 100 64" aria-hidden strokeLinejoin="round" strokeLinecap="round" strokeWidth="3">
          <path fill={side} stroke="#172d4b" d="M5 34L17 29H84L95 34L87 54Q51 66 13 54Z"/>
          <ellipse cx="50" cy="35" rx="45" ry="11" fill={top} stroke="#172d4b"/>
          <path d={path} fill={top} stroke={side}/>
          <path d="M23 39l5 1m47-2 3-1" stroke="white"/>
        </svg>
        {name}
      </span>
    })}
  </div>
}
