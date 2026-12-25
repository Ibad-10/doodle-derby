import { useEffect, useReducer, useState } from 'react'
import { GuessStage, World } from './GuessStage'
import { LocalMatch } from './local'
import type { FixtureDoodle, GuessFixture } from './types'

// Words this browser has had lately, so that a new visit does not begin with them again.
const SEEN = 'guess-seen'
function seen() {
  try { return new Set<string>(JSON.parse(localStorage.getItem(SEEN) ?? '[]')) } catch { return new Set<string>() }
}

export function GuessGame({ onExit, onRace, five = false }: { onExit: () => void; onRace: () => void; five?: boolean }) {
  const [used] = useState(seen)
  const [doodles, setDoodles] = useState<FixtureDoodle[]>()
  const [match, setMatch] = useState<LocalMatch>()
  const [failed, setFailed] = useState(false)
  const [attempt, retry] = useState(0)
  const [record, setRecord] = useState(() => {
    try { return Number(localStorage.getItem('guess-best')) || 0 } catch { return 0 }
  })
  const [beaten, beat] = useState(false)
  const [, refresh] = useReducer(n => n+1, 0)
  const finished = match?.room.phase === 'podium'

  useEffect(() => {
    const controller = new AbortController()
    setFailed(false)
    fetch('/fixtures/guess.json', { signal: controller.signal })
      .then(res => res.json() as Promise<GuessFixture>)
      .then(data => {
        if (controller.signal.aborted) return
        const all = data.doodles.map(d => ({ ...d, strokes: d.strokes.map(points => ({ color: '#263544', size: 9, points })) }))
        setMatch(new LocalMatch(all, used, five))
        setDoodles(all)
      })
      .catch(() => { if (!controller.signal.aborted) setFailed(true) })
    return () => controller.abort()
  }, [attempt, five, used])

  useEffect(() => {
    if (match) try { localStorage.setItem(SEEN, JSON.stringify([...used])) } catch { /* Only for this visit. */ }
  }, [match, used])

  useEffect(() => {
    if (!match || finished) return
    const timer = setInterval(() => { match.advance(Date.now()); refresh() }, 100)
    return () => clearInterval(timer)
  }, [match, finished])

  useEffect(() => {
    if (!finished || !match || five) return
    const best = match.room.players[0].points
    if (best <= record) return
    setRecord(best)
    beat(true)
    try { localStorage.setItem('guess-best', String(best)) } catch { /* Keep it for this visit. */ }
  }, [finished, match, five, record])

  if (!match || !doodles) return <main className="g-stage g-menu"><World/><section>
    <h1>{failed ? 'Could not open the doodles' : 'Sharpening crayons...'}</h1>
    {failed && <button onClick={() => retry(n => n+1)}>Try again</button>}
    <button onClick={onExit}>Leave</button>
  </section></main>

  return <GuessStage room={match.room} you="0" now={Date.now()} feed={match.feed} best={five ? undefined : record}
    record={beaten} onRace={onRace}
    onAgain={() => { beat(false); setMatch(new LocalMatch(doodles, used, five)) }}
    onGuess={text => { match.advance(Date.now(), { text }); refresh() }}
    onReact={emoji => { match.advance(Date.now(), { emoji }); refresh() }} onLeave={onExit}/>
}
