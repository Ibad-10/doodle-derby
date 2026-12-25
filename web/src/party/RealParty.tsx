import { lazy, Suspense, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { RACERS, type FromRoom } from '../../../shared/protocol'
import camel from '../stage/camel.webp'
import { isMuted, soundtrack, title, watchMute } from '../game'
import { GuessStage, World, Face } from '../guess/GuessStage'
import type { GuessFeedItem } from '../guess/types'
import { createRoom, RoomClient, type RoomError } from '../room'
import './lobby.css'
import './derby.css'

const loadMatch = () => import('./Match')
const Match = lazy(loadMatch)

const reactions = ['👏', '🔥', '😂', '💛']
const problems: Partial<Record<RoomError, [string, string]>> = {
  'no-room': ['No such room', 'Check the four letters with your friend.'],
  full: ['This room is full', `Only ${RACERS} can play. Make your own room!`],
  name: ['Try another name', 'That one did not work.'],
  version: ['There is a new version', 'Reload the page to play.'],
  moved: ['You moved!', 'You are playing this room in another tab.'],
  closed: ['Room closed', 'Everybody had left, so it was tidied away.'],
}
const offline: [string, string] = ['No connection', 'The rooms did not answer. Try again in a moment.']

/** A room on the real server. code '' makes a new one. */
export default function RealParty({ name, code, home, opened, ask }: {
  name: string; code: string; home: () => void; opened: (code: string) => void
  ask: () => void // no name, and the room does not know this player any more
}) {
  const [client, setClient] = useState<RoomClient>()
  const [failed, fail] = useState(false)
  const [attempt, again] = useState(0)
  useEffect(() => {
    let gone = false, mine: RoomClient | undefined
    if (!name) void loadMatch().then(m => m.preload(), () => {}) // back in the middle of a game: the race comes along with the room
    fail(false)
    void (async () => {
      try {
        mine = code ? new RoomClient(code, name) : await createRoom(name)
        if (gone) return mine.leave()
        setClient(mine)
      } catch { if (!gone) fail(true) }
    })()
    return () => { gone = true; mine?.leave(); setClient(undefined) }
  }, [attempt])
  if (failed) return <Notice text={offline} home={home} retry={() => again(n => n + 1)}/>
  return client ? <InRoom client={client} home={home} opened={opened} ask={ask} retry={() => again(n => n + 1)}/> :
    <Notice text={['Opening the room…', '']} home={home}/>
}

function Notice({ text, home, retry }: { text: [string, string]; home: () => void; retry?: () => void }) {
  return <main className="g-stage g-menu"><World/><section role="status">
    <h1>{text[0]}</h1>{text[1] && <p>{text[1]}</p>}
    {retry && <button className="g-gold" onClick={retry}>Try again</button>}
    <div className="g-actions"><button onClick={home}>Home</button></div>
  </section></main>
}

function InRoom({ client, home, opened, ask, retry }: {
  client: RoomClient; home: () => void; opened: (code: string) => void; ask: () => void; retry: () => void
}) {
  const snapshot = useSyncExternalStore(client.subscribe, client.getSnapshot), { status, error, you, room } = snapshot
  const [feed, setFeed] = useState<GuessFeedItem[]>([])
  const typed = useRef('')
  const here = status === 'open', quiet = useSyncExternalStore(watchMute, isMuted)
  const racing = room?.mode === 'derby' && room.phase !== 'lobby' // Match has its own music
  useEffect(() => { if (!racing) return soundtrack('title') }, [racing, quiet])
  useEffect(() => { if (here) opened(client.code) }, [here])
  const unknown = error === 'name' && !client.named
  useEffect(() => { if (unknown) ask() }, [unknown])
  useEffect(() => client.on((m: FromRoom) => {
    const line: GuessFeedItem | undefined = m.t === 'react' ? { player: m.player, emoji: m.emoji } :
      m.t !== 'guess' ? undefined :
      // The room never repeats a guess that would give the answer away, so show our own from here.
      { player: m.player, right: m.right, close: m.close, text: m.text || (m.player === client.getSnapshot().you && !m.right ? typed.current : '') }
    if (line) setFeed(old => [...old, line].slice(-40))
  }), [client])
  const drawing = room?.doodle?.startsAt
  useEffect(() => setFeed([]), [drawing, room?.phase])

  if (status === 'over') return <Notice text={error && problems[error] || offline} home={home}
    retry={error === 'full' || error === 'no-room' || error === 'version' ? undefined : error === 'name' ? ask : retry}/>
  if (!room || !you) return <Notice text={error ? offline : ['Opening the room…', '']} home={home}/>
  const react = (emoji: string) => client.send({ t: 'react', emoji })
  const guess = (text: string) => { typed.current = text; client.send({ t: 'guess', text }) }
  return <>
    {room.phase === 'lobby' ? <Lobby client={client} feed={feed} react={react} home={home}/> :
      room.mode === 'derby' ? <Suspense fallback={<main className="g-stage"><World/></main>}>
        <Match client={client} snapshot={snapshot} feed={feed} react={react} guess={guess} home={home}/></Suspense> :
      <GuessStage room={room} you={you} feed={feed} now={() => client.now()} onLeave={home} onReact={react} onGuess={guess} onAgain={() => client.start('guess')} onRoom={() => client.send({ t: 'next' })}/>}
    {status === 'lost' && <p className="r-lost" role="status">Connection lost. Finding the room again…</p>}
  </>
}

function Lobby({ client, feed, react, home }: {
  client: RoomClient; feed: GuessFeedItem[]; react: (emoji: string) => void; home: () => void
}) {
  const { room, you } = client.getSnapshot()
  const [note, tell] = useState('')
  const { players, code, host } = room!
  const last = feed.filter(x => 'emoji' in x).at(-1)
  // The race, the physics and the drawing board come while people wait for each other.
  useEffect(() => { void loadMatch().then(m => m.preload(), () => {}) }, [])
  async function invite() {
    const url = `${location.origin}/?room=${code}`
    try {
      if (navigator.share) await navigator.share({ title, url })
      else { await navigator.clipboard.writeText(url); tell('Link copied!') }
    } catch (e) { if ((e as Error).name !== 'AbortError') tell('Send your friends the four letters.') }
  }
  return <main className="g-stage g-menu"><World mood={last ? 'cheer' : ''}/><section className="r-lobby">
    <p>Room code</p>
    <h1 aria-label={`Room code ${[...code].join(' ')}`}>{[...code].map((c, i) => <span key={i} aria-hidden="true">{c}</span>)}</h1>
    <button onClick={invite}>Invite friends</button>
    <p role="status">{note}</p>
    <ul aria-label="Players">
      {Array.from({ length: RACERS }, (_, i) => {
        const p = players[i]
        return <li key={i} data-empty={!p || undefined} data-away={p && !p.connected || undefined}>
          {p ? <Face seat={i}/> : <i aria-hidden="true">?</i>}
          <b title={p?.name}>{p ? p.id === you ? 'You' : p.name : 'Free'}</b>
          {p?.id === host && <small>Host</small>}
          {last && 'emoji' in last && last.player === p?.id && <output key={feed.length}>{last.emoji}</output>}
        </li>
      })}
    </ul>
    <div className="g-actions">{reactions.map(x => <button key={x} aria-label={`Send ${x}`} onClick={() => react(x)}>{x}</button>)}</div>
    {host === you ? <div className="r-games">
      <button onClick={() => client.start('derby')}><span className="r-run"><i style={{ backgroundImage: `url(${camel})` }}/></span>Draw and race</button>
      <button onClick={() => client.start('guess')}><span className="r-guess-it"><svg viewBox="0 0 120 76" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="16" y="4" width="66" height="70" rx="4" fill="white" stroke="none" transform="rotate(-5 49 39)"/>
        <path className="r-doodle" pathLength="1" strokeDasharray="1" stroke="#172d4b" strokeWidth="3.6" d="M31 57Q25 36 33 27L32 15L42 23Q49 21 56 23L66 14L65 28Q72 40 66 56Q49 65 31 57M41 36v1M57 36v1M46 45q3 4 6 0M24 42l9 2M75 40l-9 3"/>
        <circle cx="97" cy="30" r="17" fill="#ffce46" stroke="#172d4b" strokeWidth="3"/><path stroke="#172d4b" strokeWidth="4.4" d="M91 26q1-7 7-6 7 2 4 8-4 3-4 6M98 40v.5"/>
      </svg></span>Guess the Doodle</button>
    </div> :
      <p>Waiting for {players.find(p => p.id === host)?.name ?? 'the host'} to start…</p>}
    <div className="g-actions"><button onClick={home}>Leave</button></div>
  </section></main>
}
