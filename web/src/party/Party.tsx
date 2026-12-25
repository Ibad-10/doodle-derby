import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { ROUNDS, type Stroke, type ToRoom } from '../../../shared/protocol'
import { Draw, type Art } from '../Draw'
import { title } from '../game'
import { Skater } from './Title'
import { advance, fake, sample, send, type Client, type Scene } from './fake'

const Finish = lazy(() => import('./Finish'))
const TrackPreview = lazy(() => import('./TrackPreview'))
const reactions = ['👏', '🔥', '😂', '💛']
const messages = {
  wrong: ['No such room', 'Check the four letters with your host.', 'Try another code'],
  full: ['All seats taken', 'This room is full. Try another code or start your own.', 'Try another code'],
  lost: ['Lost the room', 'Hang tight. Your spot is saved.', 'Reconnect'],
  returning: ['Back on track!', 'You’re connected again.', 'Return to game'],
  late: ['Race in progress', 'Watch this round. You’re in for the next one!', 'Watch'],
  'host-left': ['The host left', 'You’re holding the starting flag now.', 'Take the flag'],
  limit: ['Out of clay today', 'Try again tomorrow or race a ready-made animal.', 'Race a loaner'],
}

function Faces({ room, you, small = false }: Pick<Client,'room'|'you'> & { small?: boolean }) {
  return <div className={'faces' + (small ? ' tiny' : '')}>
    {room.players.map(p => <div key={p.id} title={p.name + (p.drawn ? ' finished' : '')}>
      <span className={'bean' + (p.bot && !small ? ' asleep' : '')}>
        <i/>{small && p.drawn && <b>✓</b>}
      </span>
      {!small && <><b>{p.name}</b><small>{p.bot ? 'Bot' : p.id === room.host ? (p.id === you ? 'You host' : 'Host') : p.id === you ? 'You' : 'Ready'}</small></>}
    </div>)}
  </div>
}

function Lobby({ client }: { client: Client }) {
  const { room, you, send, reaction } = client
  const [status, set] = useState('')
  const url = location.origin + '/?room=' + room.code
  async function invite(share: boolean) {
    try {
      if (share && navigator.share) await navigator.share({ title, url })
      else { await navigator.clipboard.writeText(share ? url : room.code); set(share ? 'Link copied!' : 'Code copied!') }
    } catch (e) {
      if ((e as Error).name !== 'AbortError') set('Pass along the four letters instead.')
    }
  }
  return <section className="paper ticket lobby">
    <div>
      <h1>Room code</h1>
      <strong className="room-code">{room.code}</strong>
      <div className="pair">
        <button className="honey" onClick={() => invite(true)}>Share link</button>
        <button className="honey" onClick={() => invite(false)}>Copy code</button>
      </div>
      <p role="status">{status || 'Friends can take a sleeping bot’s spot.'}</p>
    </div>
    <div>
      <Faces room={room} you={you}/>
      <div className="emotes">{reactions.map(emoji => <button key={emoji} onClick={() => send({t:'react', emoji})}>{emoji}</button>)}
        {reaction && <output>{reaction}</output>}
      </div>
      {room.host === you ? <button className="big" onClick={() => send({ t: 'start' })}>Start</button> :
        <p>Waiting for {room.players.find(p => p.id === room.host)?.name} to start</p>}
    </div>
  </section>
}

function Clock({ client }: { client: Client }) {
  const [now, set] = useState(client.now)
  useEffect(() => {
    const id = setInterval(() => set(client.now()), 200)
    return () => clearInterval(id)
  }, [client.now])
  return <strong role="timer">{Math.max(0, Math.ceil(((client.room.phaseEndsAt ?? now) - now) / 1000))}s</strong>
}

function sketch(lines: Stroke[]) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 512
  const g = canvas.getContext('2d')!
  g.fillStyle = 'white'
  g.fillRect(0,0,512,512)
  g.lineCap = g.lineJoin = 'round'
  for (const { points, color, size } of lines) {
    g.strokeStyle = color
    g.lineWidth = size
    g.beginPath()
    for (let i = 0; i < points.length; i += 2) g.lineTo(points[i], points[i + 1])
    g.stroke()
  }
  return canvas.toDataURL()
}

// Replace this preview with GuessRound (room) and GuessGame (stand-alone).
function GuessPreview({ client, play }: { client: Client; play?: () => void }) {
  const d = client.room.doodle!
  const [text, set] = useState('')
  const solved = d.solved.includes(client.you)
  const [count, show] = useState(1)
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || d.answer) { show(d.strokes.length); return }
    const tick = setInterval(() => {
      const n = Math.ceil((client.now() - d.startsAt) / 750)
      show(n)
      if (n >= d.strokes.length) clearInterval(tick)
    }, 150)
    return () => clearInterval(tick)
  }, [d.startsAt, d.answer])
  return <section className="paper ticket postcard">
    <img className="polaroid" alt="Mystery drawing" src={sketch(d.strokes.slice(0, count))}/>
    <form onSubmit={e => { e.preventDefault(); client.send({ t:'guess', text: text.trim() }); set('') }}>
      <h1>{d.answer ? `It’s a ${d.answer}!` : 'Guess the Doodle'}</h1>
      {!d.answer && <Clock client={client}/>}
      {client.feedback && <p role="status">{client.feedback}</p>}
      {!d.answer && !solved && d.artist !== client.you &&
        <><input required maxLength={32} value={text} placeholder="Your guess" aria-label="Your guess" onChange={e => set(e.target.value)}/>
        <button className="big">Guess</button></>}
      {play && (d.answer || solved) && <button type="button" onClick={play}>Draw and race</button>}
    </form>
  </section>
}

function Drawing({ client, done, preview }: { client: Client; done: (art: Art, answer: string) => void; preview: boolean }) {
  const { room, you } = client
  const [art, setArt] = useState<Art | undefined>(() => preview ?
    { doodle: sketch(sample), colors: ['#174940'], strokes: sample, idea: 'Chicken' } : undefined)
  const [answer, setAnswer] = useState(art?.idea || '')
  const sent = useRef(false)
  const end = room.phaseEndsAt
  function submit(a: Art, text: string) {
    if (sent.current) return
    sent.current = true
    done(a, text.trim() || a.idea || 'Lizard')
  }
  useEffect(() => {
    if (!art || end === null || sent.current) return
    const id = setTimeout(() => submit(art, answer), Math.max(0, end - client.now()))
    return () => clearTimeout(id)
  }, [art, answer, end])
  const faces = <Faces room={room} you={you} small/>
  if (end === null) return <section className="paper ticket"><h1>Waiting for the clock</h1>{faces}</section>
  if (room.players.find(p => p.id === you)?.drawn) return <section className="paper ticket">
    <h1>{art?.strokes?.length === 0 ? 'A bot will lend you a racer!' : 'Doodle sent!'}</h1>
    {faces}<p>Waiting for the last few lines…</p><Clock client={client}/>
  </section>
  if (art) return <section className="paper ticket postcard">
    <img className="polaroid" alt="Your drawing" src={art.doodle}/>
    <form onSubmit={e => { e.preventDefault(); submit(art, answer) }}>
      <h1>What did you draw?</h1>
      <Clock client={client}/>
      <input aria-label="Your animal" maxLength={32} value={answer} onFocus={e => e.target.select()} onChange={e => setAnswer(e.target.value)}/>
      <button className="big">That’s it!</button>{faces}
    </form>
  </section>
  return <Draw course={{id: room.courseId!, text: room.riddle!, track: []}}
    clock={{end, now: client.now, faces, first: () => client.send({ t:'stroke' })}}
    done={a => {
      setArt(a)
      setAnswer(a.idea || 'Lizard')
      if (client.now() >= end) submit(a, '')
    }}/>
}

type Props = { scene: Scene; name: string; code: string; home: () => void; play: () => void; retry: () => void }

export default function Party({ scene, name, code, home, play, retry }: Props) {
  const [step, count] = scene.split('-')
  const [s, set] = useState(() => fake(step === 'podium' ? step : scene, name, Number(count) || undefined, code))
  const [art, save] = useState<Art>()
  const { room, notice } = s
  const standalone = scene === 'guess'
  const sendMessage = (m: ToRoom) => set(prev => send(prev, m))
  const client: Client = { ...s, now: Date.now, send: sendMessage }
  // The preview retains the last heat. The cup, like the live room, uses match totals.
  if (room.phase==='champion') {
    const results = room.players.filter(p=>!p.bot).sort((a,b)=>b.points-a.points).map((p,i)=>({
      player:p.id, place:i+1, points:p.points, time:null, falls:0,
    }))
    client.room = {...room,results}
  }
  // The real client supplies snapshots and its server-adjusted clock instead of these scripted beats.
  useEffect(() => {
    if (notice) return
    if ((room.phase === 'lobby' || room.phase === 'podium') && room.host !== s.you) {
      const timer = setTimeout(() => set(advance), 10000)
      return () => clearTimeout(timer)
    }
    if (room.phase !== 'draw') return
    const timers = room.players.filter(p => p.id !== s.you && !p.bot && !p.drawn).map((p,i) =>
      setTimeout(() => set(prev => ({ ...prev, room: { ...prev.room,
        players: prev.room.players.map(q => q.id === p.id ? { ...q, drawn: true } : q),
      } })), 10000 + 8000 * i))
    return () => timers.forEach(clearTimeout)
  }, [room.phase, notice, s.you, room.host])
  useEffect(() => {
    if (!room.phaseEndsAt || notice || (standalone && room.doodle?.answer)) return
    if (room.phase === 'draw' && !room.players.find(p => p.id === s.you)?.drawn) return
    const timer = setTimeout(() => set(prev => {
      if (prev.room.phase === 'reveal' && prev.room.doodle?.answer) return {
        ...prev, room: { ...prev.room, doodle: undefined, phaseEndsAt: Date.now() + 2500 },
      }
      return advance(prev)
    }), Math.max(0, room.phaseEndsAt - Date.now()))
    return () => clearTimeout(timer)
  }, [room, notice, standalone])
  useEffect(() => {
    if (!s.reaction) return
    const timer = setTimeout(() => set(prev => ({ ...prev, reaction: undefined })), 1200)
    return () => clearTimeout(timer)
  }, [s.reaction])
  useEffect(() => {
    const lost = () => set(prev => ({ ...prev, notice: 'lost' }))
    const back = () => set(prev => prev.notice === 'lost' ? { ...prev, notice: 'returning' } : prev)
    window.addEventListener('offline', lost)
    window.addEventListener('online', back)
    return () => { window.removeEventListener('offline', lost); window.removeEventListener('online', back) }
  }, [])
  function resume() {
    if (notice === 'wrong' || notice === 'full') return retry()
    if (notice === 'lost' && !navigator.onLine) return
    if (notice === 'late') return set({ ...s, notice: undefined, room: {
      ...room, phaseEndsAt: Date.now() + (room.phaseEndsAt! - room.raceStartsAt!),
    } })
    if (notice === 'limit') return set(fake('race', name))
    set({ ...s, notice: notice === 'lost' ? 'returning' : undefined })
  }
  const message = notice && messages[notice as keyof typeof messages]
  const screen = () => {
    switch (room.phase) {
      case 'lobby': return <Lobby client={client}/>
      case 'riddle': return <section className="paper ticket clue">
        <h1>Round {room.round} of {ROUNDS}</h1>
        <p>{room.riddle}</p>
        Pencils ready in <Clock client={client}/>
      </section>
      case 'draw': return <Drawing key={room.round} client={client} preview={scene === 'answer'}
        done={(a, answer) => {
          save(a)
          sendMessage({ t:'drawn', answer, strokes: a.strokes ?? [], creatureId: a.strokes?.length ? 'lizard' : 'snake' })
        }}/>
      case 'reveal': return room.doodle ? <GuessPreview client={client} play={standalone ? play : undefined}/> :
        // Training camp slot: only show the racers after guessing is over.
        <section className="paper ticket camp"><Skater/><h1>Warming up!</h1><Faces room={room} you={s.you} small/></section>
      case 'race': return <TrackPreview client={client}/>
      default: return <Finish client={client} art={art} scene={scene} home={home}/>
    }
  }
  return <>
    <Suspense fallback={<button onClick={home}>Back to title</button>}>
      {notice !== 'wrong' && notice !== 'full' && notice !== 'late' && screen()}
    </Suspense>
    {message && <div className="veil"><section role="alertdialog" className="paper ticket">
      <h1>{message[0]}</h1><p>{message[1]}</p><button onClick={resume}>{message[2]}</button>
      <button className="link" onClick={home}>Home</button>
    </section></div>}
  </>
}
