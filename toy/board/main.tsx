// Test page for the drawing board: the game's own stage and style sheets around Draw.tsx. ?page=riddle shows the riddle.
import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Draw, Riddle, type Art } from './Draw'
import '../../web/src/style.css'
import '../../web/src/responsive.css'
import type { Course } from './game'

const course: Course = {
  id: 'lake',
  text: 'Warm sand first, then a lake of ice before the bells ring. Who could make this trip without slipping?',
  hint: 'Wide feet grip the ice.',
  track: [
    ['sand', 14],
    ['ice', 12],
  ],
}
function App() {
  const [page, show] = useState(new URLSearchParams(location.search).get('page') || 'draw')
  const [art, keep] = useState<Art>()
  return (
    <div className={'stage page-' + page}>
      {page === 'riddle' && <Riddle course={course} go={() => show('draw')} />}
      {page === 'draw' && (
        <Draw
          course={course}
          done={(a) => {
            ;(window as unknown as { __art: Art }).__art = a
            keep(a)
            show('done')
          }}
        />
      )}
      {page === 'done' && art && (
        <div className="paper">
          <img src={art.doodle} width="256" height="256" alt="The exported drawing" />
          <p>{art.colors.join(' ')}</p>
        </div>
      )}
    </div>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
