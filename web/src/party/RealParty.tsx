import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { RACERS, type FromRoom } from '../../../shared/protocol'
import { title } from '../game'
import { GuessStage, World, Face } from '../guess/GuessStage'
import type { GuessFeedItem } from '../guess/types'
import { createRoom, RoomClient, type RoomError } from '../room'
import './lobby.css'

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
export default function RealParty({ name, code, home, opened }: {
  name: string; code: string; home: () => void; opened: (code: string) => void
}) {
  const [client, setClient] = useState<RoomClient>()
  const [failed, fail] = useState(false)
  const [attempt, again] = useState(0)
  useEffect(() => {
    let gone = false, mine: RoomClient | undefined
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
  return client ? <InRoom client={client} home={home} opened={opened} retry={() => again(n => n + 1)}/> :
    <Notice text={['Opening the room…', '']} home={home}/>
}

function Notice({ text, home, retry }: { text: [string, string]; home: () => void; retry?: () => void }) {
  return <main className="g-stage g-menu"><World/><section role="status">
    <h1>{text[0]}</h1>{text[1] && <p>{text[1]}</p>}
    {retry && <button className="g-gold" onClick={retry}>Try again</button>}
    <div className="g-actions"><button onClick={home}>Home</button></div>
  </section></main>
}

function InRoom({ client, home, opened, retry }: {
  client: RoomClient; home: () => void; opened: (code: string) => void; retry: () => void
}) {
  const { status, error, you, room } = useSyncExternalStore(client.subscribe, client.getSnapshot)
  const [feed, setFeed] = useState<GuessFeedItem[]>([])
  const typed = useRef('')
  const here = status === 'open'
  useEffect(() => { if (here) opened(client.code) }, [here])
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
    retry={error === 'full' || error === 'no-room' || error === 'version' ? undefined : retry}/>
  if (!room || !you) return <Notice text={error ? offline : ['Opening the room…', '']} home={home}/>
  const react = (emoji: string) => client.send({ t: 'react', emoji })
  return <>
    {room.phase === 'lobby' ? <Lobby client={client} feed={feed} react={react} home={home}/> :
      <GuessStage room={room} you={you} feed={feed} now={() => client.now()} onLeave={home} onReact={react}
        onGuess={text => { typed.current = text; client.send({ t: 'guess', text }) }} onAgain={() => client.start('guess')}/>}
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
          <b>{p ? p.id === you ? 'You' : p.name : 'Free'}</b>
          {p?.id === host && <small>Host</small>}
          {last && 'emoji' in last && last.player === p?.id && <output key={feed.length}>{last.emoji}</output>}
        </li>
      })}
    </ul>
    <div className="g-actions">{reactions.map(x => <button key={x} aria-label={`Send ${x}`} onClick={() => react(x)}>{x}</button>)}</div>
    {host === you ? <button className="g-gold" onClick={() => client.start('guess')}>Guess the Doodle</button> :
      <p>Waiting for {players.find(p => p.id === host)?.name ?? 'the host'} to start…</p>}
    <div className="g-actions"><button onClick={home}>Leave</button></div>
  </section></main>
}
