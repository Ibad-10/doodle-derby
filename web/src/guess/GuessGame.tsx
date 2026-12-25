import { useEffect, useReducer, useRef, useState } from 'react'
import { GuessStage, World } from './GuessStage'
import { LocalMatch } from './local'
import type { GuessFixture } from './types'

export function GuessGame({ onExit, onRace, five = false }: { onExit: () => void; onRace: () => void; five?: boolean }) {
  const used = useRef(new Set<string>())
  const [fixture, setFixture] = useState<GuessFixture>()
  const [match, setMatch] = useState<LocalMatch>()
  const [failed, setFailed] = useState(false)
  const [attempt, retry] = useState(0)
  const [record, setRecord] = useState(() => {
    try { return Number(localStorage.getItem('guess-best')) || 0 } catch { return 0 }
  })
  const [, refresh] = useReducer(n => n+1, 0)
  const finished = match?.room.phase === 'podium'

  useEffect(() => {
    const controller = new AbortController()
    setFailed(false)
    fetch('/fixtures/guess.json', { signal: controller.signal })
      .then(res => res.json() as Promise<GuessFixture>)
      .then(data => {
        if (controller.signal.aborted) return
        setMatch(new LocalMatch(data.doodles, used.current, five))
        setFixture(data)
      })
      .catch(() => { if (!controller.signal.aborted) setFailed(true) })
    return () => controller.abort()
  }, [attempt, five])

  useEffect(() => {
    if (!match || finished) return
    const timer = setInterval(() => { match.advance(Date.now()); refresh() }, 100)
    return () => clearInterval(timer)
  }, [match, finished])

  useEffect(() => {
    if (!finished || !match || five) return
    const best = Math.max(record, match.room.players[0].points)
    setRecord(best)
    try { localStorage.setItem('guess-best', String(best)) } catch { /* Keep it for this visit. */ }
  }, [finished, match, five, record])

  if (!match || !fixture) return <main className="g-stage g-menu"><World/><section>
    <h1>{failed ? 'Could not open the doodles' : 'Sharpening crayons...'}</h1>
    {failed && <button onClick={() => retry(n => n+1)}>Try again</button>}
    <button onClick={onExit}>Leave</button>
  </section></main>

  return <GuessStage room={match.room} you="0" now={Date.now()} feed={match.feed} best={record}
    result={{ correct: match.correct, streak: match.best }} onRace={onRace}
    onAgain={() => setMatch(new LocalMatch(fixture.doodles, used.current, five))}
    onGuess={text => { match.advance(Date.now(), { text }); refresh() }}
    onReact={emoji => { match.advance(Date.now(), { emoji }); refresh() }} onLeave={onExit}/>
}
