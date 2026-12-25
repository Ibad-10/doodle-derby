import type { Course } from '../game'

// Each of the original courses has three shuffled clues. The middle one often
// refers to the old theme, so don't echo the long fixture text on the card.
const clues: Record<string, string[]> = {
  lake: ['Who can sprint on sand and skate?', 'Who can fetch a pie across the ice?', 'Who dares to skate after the dunes?'],
  peak: ['Who can beat a penguin on ice?', 'Who delivers mail on a glacier?', 'Who slides on a fluffy belly?'],
  ridge: ['Who can cross three seasons?', 'Who can tow a cart over ice?', 'Who can dance on snow and sand?'],
  village: ['Who slides, stomps and hops?', 'Who can catch a runaway biscuit?', 'Who can dodge a snowball?'],
  garden: ['Who loves a muddy bath?', 'Who can sneak through the gate?', 'Who can sniff out a muddy trail?'],
  party: ['Who can race on a wobbly cake?', 'Who can bounce all the way?', 'Who can chase a rolling pudding?'],
}

export function clue(course: Course) {
  const i = course.texts?.indexOf(course.text) ?? -1
  if (clues[course.id] && i >= 0) return clues[course.id][i % 3]
  // The live solo endpoint omits the list. Give it a distinct clue so
  // switching to any of the three local variants always changes the prompt.
  if (course.track.length && clues[course.id]) {
    const [first] = course.track
    return `Who can dash from ${first[0]} to ${course.track.at(-1)![0]}?`
  }
  if (course.text && course.text.length <= 76 && !/santa|christmas|north pole|rudolph|sleigh/i.test(course.text))
    return course.text
  return clues[course.id]?.[0] ?? 'Who can race across this ground?'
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
  const track = course.track.length ? course.track.map(([name])=>name) :
    course.id === 'lake' ? ['sand','ice'] : /snow|mountain/.test(course.id) ? ['snow','ice'] : ['sand','mud']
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
