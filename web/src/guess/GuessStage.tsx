import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react'
import { pace } from '../../../shared/guess'
import type { Doodle, Player, Room } from '../../../shared/protocol'
import { Coach } from '../camp/Coach'
import { Credits } from '../Credits'
import { cancelSpeech, heckle, isMuted, mute, narrating, title, watchMute, watchSpeech } from '../game'
import { GuessRound } from './GuessRound'
import roasts from './roasts.json'
import { stepMs, type GuessFeedItem } from './types'
import fan0 from './fan0.webp'
import fan1 from './fan1.webp'
import fan2 from './fan2.webp'
import './guess.css'

type Props = {
  room: Room
  you: string
  feed: GuessFeedItem[]
  now: number | (() => number)
  onGuess: (text: string) => void
  onReact: (emoji: string) => void
  onLeave: () => void
  onAgain?: () => void
  onRoom?: () => void
  onRace?: () => void
  result?: { correct: number; streak: number }
  best?: number
}

const colors = ['#64c7ff','#ffb63e','#ee93ce','#42d6ac','#c3afff']
const places = ['1st','2nd','3rd','4th','5th']
const shapes = [
  'M4 20a16 16 0 1 0 32 0 16 16 0 1 0-32 0',
  'M16 5Q20 1 24 5L36 27Q39 35 31 35H9Q1 35 4 27Z',
  'M11 4H29Q36 4 36 11V29Q36 36 29 36H11Q4 36 4 29V11Q4 4 11 4',
  'M16 4Q20 0 24 4L36 16Q40 20 36 24L24 36Q20 40 16 36L4 24Q0 20 4 16Z',
  'M20 3Q29 3 29 10Q38 10 37 19Q37 25 32 27Q33 37 24 37L20 34Q10 40 7 31L8 27Q0 23 4 15Q6 10 11 10Q11 3 20 3',
]
const icons = {
  leave:'M11 5l-7 7 7 7M5 12h15',
  sound:'M3 9h4l6-5v16l-6-5H3zM17 8q4 4 0 8M20 5q6 7 0 14',
  silent:'M3 9h4l6-5v16l-6-5H3zM17 9l5 6m0-6-5 6',
  send:'M3 3l19 9-19 9 3-9zM6 12h8',
  clock:'M12 5a8 8 0 1 1-.1 0M10 2h4m-2 7v4l3 2',
  tick:'M4 12l5 5 11-11',
  crown:'M2 6l5 5 5-8 5 8 5-5-3 13H5z',
  flame:'M12 2c2 7-4 6-2 12-3-1-4-4-4-5-7 15 16 18 14 4-1-5-4-7-8-11Z',
}
function Icon({ name }: { name: keyof typeof icons }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"
    strokeLinecap="round" strokeLinejoin="round"><path d={icons[name]}/></svg>
}
export function Face({ seat }: { seat: number }) {
  return <svg className="g-face" aria-hidden="true" viewBox="0 0 40 40" stroke="#172d4b" strokeWidth="2.4">
    <path fill={colors[seat]} d={shapes[seat]}/>
    <g strokeLinecap="round" transform={seat === 1 ? 'translate(0 3)' : undefined}>
      <path d="M15 16v3M25 16v3" strokeWidth="3.6"/><path d="M16 23q4 6 8 0" fill="none"/>
    </g>
  </svg>
}

export function World({ mood = '' }: { mood?: string }) {
  return <div className="g-world" aria-hidden="true">
    <div className="g-clouds"/>
    <div className="g-canyon"/>
    {[fan0,fan1,fan2,fan1].map((src,i) => <div className={`g-fan fan-${i}`} key={i}>
      <div className={mood}><img alt="" src={src}/><i/></div>
    </div>)}
  </div>
}

function say(line: GuessFeedItem) {
  if ('emoji' in line) return line.emoji
  return line.right ? 'got it!' : line.close ? 'So close!' : line.text.slice(0,40) || '...'
}

function Card({ p, seat, rank, name, status, solved, latest, mine, host }: {
  p: Player; seat: number; rank: number; name: string; status: string; solved: number
  latest?: GuessFeedItem; mine: boolean; host: boolean
}) {
  const card = useRef<HTMLDivElement>(null)
  const points = useRef<HTMLSpanElement>(null)
  const fly = useRef<HTMLSpanElement>(null)
  const last = useRef(p.points)
  const prev = useRef(rank)
  useLayoutEffect(() => {
    const el = card.current!
    const distance = prev.current-rank
    prev.current = rank
    const score = p.points
    const delta = score-last.current
    last.current = score
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
    if (distance && !reduced && getComputedStyle(el).order !== '0')
      el.animate([{translate:`0 ${distance*(el.offsetHeight+8)}px`},{translate:'0 0'}],{duration:310,easing:'ease-out'})
    if (delta <= 0 || reduced) { points.current!.textContent = String(p.points); return }
    const target = el.getBoundingClientRect()
    const sheet = el.closest('.g-stage')!.querySelector('.g-paper')!.getBoundingClientRect()
    const x = sheet.left+sheet.width/2-target.left-target.width/2
    const y = sheet.bottom-target.top-target.height/2
    fly.current!.textContent = `+${delta}`
    const flight = fly.current!.animate([{translate:`${x}px ${y}px`,opacity:1},{translate:'0 0',opacity:1,offset:.75},{opacity:0}],{ duration:850,easing:'ease-out' })
    const start = performance.now()
    let frame = 0
    const count = () => {
      const t = Math.min(1,(performance.now()-start)/650)
      points.current!.textContent = String(score-Math.round(delta*(1-t)**2))
      if (t < 1) frame = requestAnimationFrame(count)
    }
    count()
    return () => { cancelAnimationFrame(frame); flight.cancel() }
  }, [p.points, rank])
  return <div className="g-card" ref={card} data-you={mine} data-solved={solved >= 0}
    style={{'--rank':rank+1} as CSSProperties} role="group"
    aria-label={`${places[rank]}, ${name}, ${host ? 'Host, ' : ''}${p.bot ? 'CPU, ' : ''}${p.points} points, ${status}`}>
    <span className="g-place">{places[rank]}</span>
    <span className="g-portrait"><Face seat={seat}/>{solved >= 0 && <b><Icon name="tick"/></b>}</span>
    <span className="g-name" title={name}>{name}{host && status !== 'Host' && <Icon name="crown"/>}</span>
    <span className="g-state">{status}</span>
    <span className="g-points" ref={points}/>
    <span className="g-fly" ref={fly} aria-hidden="true"/>
    {latest && p.connected && <span key={say(latest)} className="g-bubble">{say(latest)}</span>}
  </div>
}

function Tiles({ d, typed, solved, answer }: { d: Doodle; typed: string; solved: boolean; answer?: string }) {
  const words = (answer || d.hint || '').slice(0,40).split(/\s+/)
  const letters = typed.replace(/\s/g,'')
  let i = 0
  return <div className={`g-tiles${answer ? ' g-answer' : ''}${solved ? ' g-hit' : ''}`} data-long={words.join('').length > 16}
    aria-label={answer || `Hint: ${d.hint?.replaceAll('_',' blank ')}`} role="img"
    style={{'--length':Math.min(18, words.join(' ').length)} as CSSProperties}>
    {words.map((word,w) => <span key={w} className="g-word">{w > 0 && ' '}{[...word].map(letter => {
      const index = i++
      const known = letter !== '_'
      return <span key={`${index}-${letter}`} className={`g-tile${known ? ' g-known' : ''}`}
        style={{ animationDelay:`${answer || solved ? index*60 : 0}ms` }}>
        {known ? letter : solved ? '' : letters[index]}
      </span>
    })}</span>)}
  </div>
}

function Log({ feed, name, players, solved }: { feed: GuessFeedItem[]; name: (id: string) => string; players: Player[]; solved: number }) {
  const list = useRef<HTMLDivElement>(null)
  const follow = useRef(true)
  useLayoutEffect(() => {
    if (follow.current) list.current!.scrollTop = list.current!.scrollHeight
  }, [feed, feed.length])
  return <aside className="g-log">
    <h2>Live guesses <small>{solved} solved</small></h2>
    <div role="log" aria-label="Live guesses" ref={list} onScroll={e => {
      const el = e.currentTarget
      follow.current = el.scrollHeight-el.scrollTop-el.clientHeight < 8
    }}>
      {!feed.length && <p>What could it be?</p>}
      {feed.map((line,i) => <div key={i} className={'g-line'+('right' in line && line.right ? ' won' : '')}>
        <Face seat={players.findIndex(p => p.id === line.player)}/>
        <span><strong>{name(line.player)}</strong> {'close' in line && line.close ? <mark>So close!</mark> : say(line)}</span>
      </div>)}
    </div>
  </aside>
}

function useSound() {
  const audio = useRef<AudioContext | null>(null)
  const muted = useSyncExternalStore(watchMute, isMuted)
  useEffect(() => () => { void audio.current?.close(); audio.current = null }, [])
  function unlock() {
    if (window.AudioContext && !muted) void (audio.current ??= new AudioContext()).resume()
  }
  function chime(...notes: number[]) {
    const ctx = audio.current
    if (!ctx || muted || document.hidden) return
    notes.forEach((hz,i) => {
      const tone = ctx.createOscillator(), gain = ctx.createGain(), at = ctx.currentTime+i*.085
      tone.frequency.value = hz
      gain.gain.setValueAtTime(.065,at)
      gain.gain.exponentialRampToValueAtTime(.0001,at+.22)
      tone.connect(gain).connect(ctx.destination)
      tone.start(at)
      tone.stop(at+.23)
    })
  }
  return { muted, unlock, chime }
}

type Jab = keyof typeof roasts
/** What the coach says about your guessing: a new joke each time, spoken as well. */
function useRoast() {
  const [line, say] = useState(roasts.start[0])
  const next = useRef<Partial<Record<Jab, number>>>({})
  const talking = useSyncExternalStore(watchSpeech, narrating)
  useEffect(() => cancelSpeech, [])
  function roast(kind: Jab) {
    const lines = roasts[kind]
    const i = next.current[kind] ?? Math.floor(Math.random()*lines.length)
    next.current[kind] = (i+1)%lines.length
    say(lines[i])
    heckle(`${kind}-${i}`, lines[i], kind === 'right' || kind === 'miss')
  }
  return { line, talking, roast }
}

function Finish({ room, you, onLeave, onAgain, onRoom, onRace, result }: Props) {
  const [credits, showCredits] = useState(false)
  const [copy, setCopy] = useState('Copy score')
  useEffect(() => {
    const change = () => showCredits(location.hash === '#credits')
    window.addEventListener('hashchange', change)
    return () => window.removeEventListener('hashchange', change)
  }, [])
  if (credits) return <Credits onBack={() => history.back()}/>
  const ranked = [...room.players].sort((a,b) => b.points-a.points)
  const name = (id: string) => id === you ? 'You' : ranked.find(p => p.id === id)?.name.slice(0,12) ?? 'Guest'
  const first = ranked[0]
  const headline = !first ? 'Finished!' : ranked.length === 1 ? `${first.points} points!` :
    first.points === ranked[1].points ? 'A tie!' : `${name(first.id)} ${first.id === you ? 'win' : 'wins'}!`
  async function copyScore() {
    try {
      const score = ranked.find(p => p.id === you)?.points ?? 0
      await navigator.clipboard.writeText(`${title} guess run: ${result!.correct}/10 right, ${score} points, best streak ${result!.streak}.`)
      setCopy('Copied!')
    } catch { setCopy('Copy unavailable') }
  }
  return <main className="g-stage g-menu"><World mood="cheer"/><section>
    <h1>{headline}</h1>
    {ranked.length > 1 && <p>{ranked.map(p => `${name(p.id)} ${p.points}`).join(' / ')}</p>}
    {result && <p>You got {result.correct} of 10. Best streak: {result.streak}.</p>}
    {!!room.awards?.length && <div className="g-awards">{room.awards.map((award,i) => <div key={i}>{name(award.player)}: {award.text}</div>)}</div>}
    {onAgain && room.host === you && <button className="g-gold" onClick={onAgain}>Play again</button>}
    <div className="g-actions">
      {result && <button onClick={copyScore}>{copy}</button>}
      {onRace && <button onClick={onRace}>Draw and race</button>}
      {onRoom && room.host === you && <button onClick={onRoom}>Back to the room</button>}
      <button onClick={onLeave}>Home</button><a href="#credits">Credits</a>
    </div>
  </section></main>
}

export function GuessStage(props: Props) {
  return props.room.phase === 'podium' && props.room.mode === 'guess' ? <Finish {...props}/> : <Play {...props}/>
}

function Play({ room, you, feed, now, onGuess, onReact, onLeave, best }: Props) {
  const root = useRef<HTMLElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const [text, type] = useState('')
  const [streak, setStreak] = useState(0)
  const { muted, unlock, chime } = useSound()
  const { line, talking, roast } = useRoast()
  const d = room.doodle
  const read = typeof now === 'function' ? now() : now
  const offset = useRef(read-Date.now())
  const previousRead = useRef(read)
  if (previousRead.current !== read && Math.abs(read-Date.now()-offset.current) > 150) offset.current = read-Date.now()
  previousRead.current = read
  const [tick, setTick] = useState(read)
  const time = Math.max(read,tick)
  const left = Math.max(0, Math.ceil(((d?.endsAt ?? time)-time)/1000))
  const answer = !left ? d?.answer : undefined
  const solved = d?.solved.includes(you) ?? false
  const artist = d?.artist === you && !!you
  const spectator = !room.players.some(p => p.id === you)
  const last = feed.at(-1)
  const close = last && 'close' in last && last.close
  const previous = useRef<GuessFeedItem | undefined>(undefined)
  useEffect(() => {
    const viewport = window.visualViewport
    const update = () => {
      root.current!.style.height = `${viewport?.height ?? window.innerHeight}px`
      root.current!.style.top = `${viewport?.offsetTop ?? 0}px`
    }
    update()
    viewport?.addEventListener('resize',update)
    viewport?.addEventListener('scroll',update)
    window.addEventListener('resize',update)
    const timer = room.code ? setInterval(() => setTick(Date.now()+offset.current),100) : undefined
    return () => {
      viewport?.removeEventListener('resize',update)
      viewport?.removeEventListener('scroll',update)
      window.removeEventListener('resize',update)
      clearInterval(timer)
    }
  }, [room.code])
  useEffect(() => { type('') }, [d?.startsAt, solved, answer])
  useEffect(() => {
    if (last && last !== previous.current && 'text' in last && last.player === you && !last.right) {
      if (last.close) chime(330)
      roast(last.close ? 'close' : 'wrong')
    }
    previous.current = last
  }, [last, close, you])
  useEffect(() => {
    if (left && left <= 3 && !solved) chime(660)
  }, [left])
  useEffect(() => {
    if (solved) {
      roast('right')
      const next = streak+1
      setStreak(next)
      if (next === 2) chime(523,659,784)
      else if (next === 3) chime(659,784,988,1319)
      else if (next === 5) chime(784,988,1175,1568,1976)
      else chime(523,784)
    }
  }, [solved, d?.startsAt])
  useEffect(() => {
    if (!answer || solved || artist || spectator) return
    roast('miss')
    if (streak) { setStreak(0); chime(392,262,131) }
  }, [answer])

  const { players } = room
  const name = (id: string) => id === you ? 'You' : players.find(p => p.id === id)?.name.slice(0,12) ?? 'Guest'
  const solo = players.length === 1
  // A solo solve ends the round early. Keep its original prize during the reveal.
  const duration = d && room.code ? d.endsAt-d.startsAt : Math.round(stepMs*pace(d?.index ?? 0))*5
  const step = d ? Math.max(0,Math.min(4,Math.floor(5*(Math.min(time,d.endsAt)-d.startsAt)/Math.max(1,duration)))) : 0
  const ranked = [...players].sort((a,b) => b.points-a.points)
  const closest = answer && d?.closest?.[0]
  const winner = d?.solved[0] ?? (closest && closest.player)
  const wrong = feed.find(line => 'text' in line && !line.right && !line.close && line.text)
  const wild = wrong && 'text' in wrong ? wrong.text.slice(0,40) : ''
  const cheering = (answer && winner) || (last && 'right' in last && last.right)
  const mood = cheering ? 'cheer' : close ? 'gasp' : ''
  const status = artist ? `${d?.solved.length} guessed yours!` : spectator ? 'Watching this doodle' :
    solved ? 'You got it!' : !left ? 'Time!' : close && last.player === you ? 'So close!' : ''
  const locked = !left || solved || artist || spectator || !d || time < d.startsAt
  return <main ref={root} className="g-stage" onPointerDown={unlock} onKeyDown={unlock}>
    <World mood={mood}/>
    {!d ? <div className="g-wait"><button onClick={onLeave}>Leave</button> {room.mode === 'derby' ? 'Your racer is nearly ready!' : 'Next doodle...'}</div> :
      <div className="g-grid">
        <header className="g-top">
          <button aria-label="Leave" onClick={onLeave}><Icon name="leave"/></button>
          <span className="g-count"><span>Doodle </span>{d.index+1}/{d.of}</span>
          <h1>Guess the <em>Doodle</em></h1>
          <span key={streak} className="g-streak" data-heat={streak >= 5 ? 5 : streak >= 3 ? 3 : streak}
            aria-label={`Streak: ${streak}`}><Icon name="flame"/>{streak}</span>
          <span className="g-prize" aria-label={`${500-step*100} points`}>
            <span>{[0,1,2,3,4].map(n => <i key={n} data-empty={n < step}/>)}</span>{500-step*100}
          </span>
          <span className="g-clock" role="timer" data-late={left > 0 && left <= 5}><Icon name="clock"/>{left}s</span>
          <button aria-label={muted ? 'Turn sound on' : 'Mute'} onClick={() => mute(!muted)}><Icon name={muted?'silent':'sound'}/></button>
        </header>
        <aside className="g-players" aria-label="Players">
          <h2>{solo ? 'Your score' : 'Players'}</h2>
          {players.map((p,seat) => {
            const latest = [...feed].reverse().find(line => line.player === p.id)
            const hit = d.solved.indexOf(p.id)
            const state = !p.connected ? 'Rejoining' : p.id === d.artist ? 'Artist' : hit >= 0 ? `${places[hit]}!` :
              latest && 'close' in latest && latest.close ? 'Close!' : p.id === room.host ? 'Host' : p.bot ? 'CPU' : ''
            return <Card key={p.id} p={p} seat={seat} rank={ranked.indexOf(p)} name={name(p.id)}
              status={state} solved={hit} latest={latest} mine={p.id === you} host={p.id === room.host}/>
          })}
          {solo && <div className="g-best"><Icon name="crown"/>{best ? `Best: ${best}` : 'Set your best!'}</div>}
          {solo && <p>It gets faster, with fewer letters!</p>}
        </aside>
        <div className="g-paper">
          {d.artist && <span>{artist ? 'Your doodle' : `By ${name(d.artist)}`}</span>}
          <GuessRound key={d.startsAt} doodle={d} offset={offset.current} streamed={room.mode === 'guess' && !!room.code}/>
        </div>
        <Log feed={feed} name={name} players={players} solved={d.solved.length}/>
        <div className="g-coach">
          <Coach speaking={talking} desert/>
          <span aria-live="polite" key={line}>{line}</span>
          {!solo && <button aria-label="Send applause" onClick={() => onReact('\uD83D\uDC4F')}>{'\uD83D\uDC4F'}</button>}
        </div>
        <Tiles key={d.startsAt} d={d} answer={answer} solved={solved} typed={locked ? '' : text}/>
        <div className="g-entry">
          {answer && <div className="g-recap" role="status">
            {closest && <span><Icon name="crown"/>Closest: {name(closest.player)} +{closest.points}</span>}
            {wild && <span>Wildest: {wild}</span>}
            {!closest && !wild && <span>{solved ? 'You got it!' : `${d.solved.length} solved it`}</span>}
          </div>}
          {!artist && !spectator && <form onSubmit={e => {
            e.preventDefault()
            const guess = text.trim().slice(0,40)
            if (!locked && guess) onGuess(guess)
            type('')
            input.current?.focus({preventScroll:true})
          }}>
            <input ref={input} id="guess-box" aria-label="Your guess" value={locked ? '' : text} tabIndex={answer ? -1 : 0}
              placeholder={solved ? 'You got it!' : !left ? 'Time!' : 'Type a guess...'} readOnly={locked}
              maxLength={40} autoComplete="off" autoCapitalize="off" spellCheck={false} enterKeyHint="send"
              onChange={e => type(e.target.value)}/>
            <button className="g-gold" aria-label="Guess" disabled={locked || !text.trim()}><Icon name={solved ? 'tick' : 'send'}/></button>
          </form>}
          {!answer && <span className={artist || spectator ? 'g-notice' : 'g-sr'} role="status">{status}</span>}
        </div>
        {answer && winner && <div className="g-confetti" aria-hidden="true" style={{color:colors[players.findIndex(p => p.id === winner)]}}>
          {Array.from({length:32},(_,i) => <i key={i} style={{left:`${i%2*77+i*7%23}%`,animationDelay:`${i*47%580}ms`}}/>)}
        </div>}
      </div>}
  </main>
}
