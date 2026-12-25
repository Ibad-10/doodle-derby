import { useEffect, useRef, useState, type CSSProperties } from 'react'
import type { Player, Room, Stroke } from '../../../shared/protocol'
import { Coach } from '../camp/Coach'
import { Credits } from '../Credits'
import { title } from '../game'
import { colors, Face, Icon, places, World } from './GuessStage'
import { Leaders } from './Leaders'
import './finish.css'

/** One doodle of the match that just ended, as this player saw it. */
export type Seen = { index: number; answer: string; strokes: Stroke[]; got: boolean }
type Props = {
  room: Room; you: string; seen: Seen[]; best?: number; record?: boolean
  onLeave: () => void; onAgain?: () => void; onRoom?: () => void; onRace?: () => void
}

// From how many of ten: stars, title and what the coach thinks of it.
const verdicts = [
  [10, 3, 'Eagle eye!', 'All ten. I have nothing to be rude about. I hate it.'],
  [8, 3, 'Sharp eye!', 'Annoyingly good. I had jokes ready and everything.'],
  [5, 2, 'Not bad!', 'Half eagle, half potato.'],
  [2, 1, 'Squinter!', 'You were looking at the screen, yes?'],
  [0, 0, 'Eye test needed!', 'I have booked you in for nine tomorrow.'],
] as const

function longest(seen: Seen[]) {
  let run = 0, most = 0
  for (const x of seen) most = Math.max(most, run = x.got ? run + 1 : 0)
  return most
}

function Count({ to }: { to: number }) {
  const text = useRef<HTMLElement>(null)
  useEffect(() => {
    const el = text.current!
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const start = performance.now()
    let frame = 0
    const tick = () => {
      const t = Math.min(1, (performance.now() - start) / 1100)
      el.textContent = String(Math.round(to * (1 - (1 - t) ** 3)))
      if (t < 1) frame = requestAnimationFrame(tick)
    }
    tick()
    return () => { cancelAnimationFrame(frame); el.textContent = String(to) }
  }, [to])
  return <><b ref={text} aria-hidden="true">{to}</b><span className="g-sr">{to}</span></>
}

function Rostrum({ players, seats, name }: { players: Player[]; seats: Player[]; name: (p: Player) => string }) {
  const top = Math.max(1, players[0].points)
  return <ol className="e-rostrum">{players.map(p => {
    const place = players.filter(x => x.points > p.points).length
    return <li key={p.id} data-first={place === 0} style={{ '--tall': p.points / top, '--tint': colors[seats.indexOf(p)] } as CSSProperties}>
      <Face seat={seats.indexOf(p)}/><span>{name(p)}</span>
      <div><strong>{places[place]}</strong><small>{p.points}</small></div>
    </li>
  })}</ol>
}

export function Finish({ room, you, seen, best, record, onLeave, onAgain, onRoom, onRace }: Props) {
  const [credits, showCredits] = useState(false)
  const [copy, setCopy] = useState('Copy score')
  useEffect(() => {
    const change = () => showCredits(location.hash === '#credits')
    window.addEventListener('hashchange', change)
    return () => window.removeEventListener('hashchange', change)
  }, [])
  if (credits) return <Credits onBack={() => history.back()}/>
  const ranked = [...room.players].sort((a, b) => b.points - a.points)
  const me = room.players.find(p => p.id === you), points = me?.points ?? 0
  const name = (p?: Player) => p?.id === you ? 'You' : p?.name.slice(0, 12) ?? 'Guest'
  const alone = ranked.length < 2, right = seen.filter(x => x.got).length, streak = longest(seen)
  // Somebody who came in halfway is judged on the doodles they saw.
  const [, stars, called, joke] = verdicts.find(([from]) => right >= from * seen.length / 10)!
  const judged = seen.length > 0 // not after a reload on this screen
  const headline = alone ? judged ? called : 'Finished!' : ranked[0].points === ranked[1].points ? 'A tie!' :
    `${name(ranked[0])} ${ranked[0] === me ? 'win' : 'wins'}!`
  async function copyScore() {
    try {
      await navigator.clipboard.writeText(`${title}, Guess the Doodle: ${points} points, ${right}/${seen.length} right, best streak ${streak}.\n${seen.map(x => x.got ? '🟩' : '🟥').join('')}`)
      setCopy('Copied!')
    } catch { setCopy('Copy unavailable') }
  }
  return <main className="g-stage g-menu g-end"><World mood="cheer"/><section>
    <header>
      {alone && judged && <div className="e-stars" role="img" aria-label={`${stars} of 3 stars`}>{[0, 1, 2].map(i =>
        <svg key={i} viewBox="0 0 40 40" data-won={i < stars} style={{ animationDelay: `${.25 + i * .22}s` }} aria-hidden="true"><path d="M20 3l5 11 12 1.5-9 8 2.5 12.5L20 30 9.5 36 12 23.5l-9-8L15 14z"/></svg>)}</div>}
      <h1>{headline}</h1>
      {alone ? <p className="e-score"><Count to={points}/> points{record && <mark>New best!</mark>}</p> :
        <Rostrum players={ranked} seats={room.players} name={name}/>}
    </header>
    <div className="e-you">
      {judged && <>
        <ul className="e-facts">
          <li><b>{right}<small>/{seen.length}</small></b>right</li>
          <li data-hot={streak >= 3}><b><Icon name="flame"/>{streak}</b>best streak</li>
          {best !== undefined && <li><b><Icon name="crown"/>{Math.max(best, points)}</b>your best</li>}
        </ul>
        <ol className="e-doodles" aria-label="The doodles">{seen.map((x, i) => <li key={x.index} data-got={x.got} style={{ animationDelay: `${.3 + i * .06}s` }}>
          <svg viewBox="-16 -16 544 544" aria-hidden="true">{x.strokes.map((s, j) => <polyline key={j} points={s.points.join(' ')}/>)}</svg>
          <span>{x.answer}</span><i role="img" aria-label={x.got ? 'right' : 'missed'}>{x.got ? '✓' : '✕'}</i>
        </li>)}</ol>
      </>}
      {judged && <div className="g-coach"><Coach speaking={false} desert/><span>{joke}</span></div>}
      {!alone && !!room.awards?.length && <ul className="e-awards">{room.awards.map((a, i) => {
        const p = room.players.find(x => x.id === a.player)
        return <li key={i}>{p && <Face seat={room.players.indexOf(p)}/>}<span><b>{name(p)}:</b> {a.text}</span></li>
      })}</ul>}
    </div>
    <div className="e-board">
      <h2>World ranking</h2>
      <Leaders points={points} called={alone ? undefined : me?.name}/>
    </div>
    <footer>
      {onAgain && room.host === you && <button className="g-gold" onClick={onAgain}>Play again</button>}
      <div className="g-actions">
        {judged && <button onClick={copyScore}>{copy}</button>}
        {onRace && <button onClick={onRace}>Draw and race</button>}
        {onRoom && room.host === you && <button onClick={onRoom}>Back to the room</button>}
        <button onClick={onLeave}>Home</button><a href="#credits">Credits</a>
      </div>
    </footer>
  </section></main>
}
