import { useEffect, useRef, useState } from 'react'
import { ROUNDS } from '../../../shared/protocol'
import { fixtures, request, type Creature } from '../game'
import { colourPicture } from '../Crayon'
import { Podium, reveal } from '../Podium'
import type { Art } from '../Draw'
import type { Client, Scene } from './fake'
import { Share } from './Share'

export default function Finish({ client, art, scene, home }: {
  client: Client; art?: Art; scene: Scene; home: () => void
}) {
  const { room, you, vote, send } = client
  const { players, results = [], awards = [] } = room
  const champion = room.phase === 'champion'
  const [panel, show] = useState(scene === 'awards' || scene === 'vote' ? scene : 'podium')
  const [team, setTeam] = useState<Creature[]>()
  const [error, fail] = useState(false)
  const [visible, set] = useState(0)
  const frame = useRef<HTMLCanvasElement>(null)
  const order = [...results].sort((a,b) => a.place - b.place)
  const sequence = reveal(order.length)
  const rank = client.watching ? -1 : order.findIndex(r => r.player === you)
  const mine = client.watching ? -1 : players.findIndex(p => p.id === you)
  const standings = players.filter(p => !p.bot).sort((a,b) => b.points - a.points)
  const eligible = players.filter(p => !p.bot && p.id !== you)
  const ids = players.map(p => p.creatureId).join(',')
  useEffect(() => {
    let active = true
    // In the live room resolve each creatureId to the animal built from that player's drawing.
    Promise.all([fixtures(room.courseId!), request<{creature:Creature}>('/fixtures/workshop.json')])
      .then(async ([bots, demo]) => {
        const team = await Promise.all(players.map(async p => {
          const c = bots.find(b => b.name.toLowerCase() === p.creatureId) ?? demo.creature
          if (p.id === you && art?.strokes?.length) return { ...c, doodle: art.doodle, colors: art.colors }
          return { ...c, doodle: await colourPicture(c).catch(() => c.doodle) }
        }))
        if (!active) return
        setTeam(team)
      }).catch(() => { if (active) fail(true) })
    return () => { active = false }
  }, [ids, room.courseId, art, you])
  useEffect(() => {
    if (!team) return
    if (champion || matchMedia('(prefers-reduced-motion: reduce)').matches) { set(order.length); return }
    const timers = sequence.map((_,i) => setTimeout(() => set(i + 1), 350 + i * 680))
    return () => timers.forEach(clearTimeout)
  }, [team, champion, order.length])
  const title = champion ? `${standings[0].name} wins the cup!` : `Round ${room.round} results`
  if (error) return <section className="paper ticket">Couldn’t unpack the racers.<button className="link" onClick={home}>Home</button></section>
  if (!team) return <section className="paper ticket"><h1>{title}</h1><button onClick={home}>Home</button></section>
  return <section className="paper ticket finish">
    <h1>{title}</h1>
    <div className="spread">
      <div>
        <Podium order={order.map(r => players.findIndex(p => p.id === r.player))} team={team} frame={frame}
          labels={players.map(p => client.watching && p.id === you ? 'Bot' : p.name)} points={order.map(r => r.points)} shown={visible}
          spotlight={visible === order.length ? -1 : sequence[visible - 1] ?? -1}/>
        {rank >= 0 && <Share ready={visible === order.length} frame={frame} count={order.length} rank={rank} doodle={team[mine].doodle}/>}
      </div>
      <div>
        {!champion && <div className="tabs">
          <button aria-pressed={panel === 'podium'} onClick={() => show('podium')}>Points</button>
          {mine >= 0 && eligible.length > 0 && <button aria-pressed={panel === 'vote'} onClick={() => show('vote')}>Vote</button>}
          <button aria-pressed={panel === 'awards'} onClick={() => show('awards')}>Awards</button>
        </div>}
        {champion || panel === 'podium' ? <>
          <h2>{champion ? 'Final points' : 'Match points'}</h2>
          {standings.map(p => <div className="score-line" key={p.id}>{p.name}<b>{p.points}</b></div>)}
        </> : panel === 'vote' ? <>
          <h2>{vote ? 'Vote counted!' : 'Best drawing?'}</h2>
          <div className="ballot">{eligible.map(p =>
            <button key={p.id} disabled={!!vote} aria-pressed={vote === p.id} onClick={() => send({t:'vote', player:p.id})}>
              <img alt="" src={team[players.indexOf(p)].doodle}/>{p.name}
            </button>)}</div>
        </> : <div className="prizes">{awards.length ? awards.map((a,i) =>
          <div className="score-line" key={i}>{players.find(p => p.id === a.player)?.name}<b>{a.text}</b></div>) : <p>Votes are still coming in.</p>}</div>}
        {champion ? <button className="big" onClick={home}>Home</button> :
          room.host === you ? <button className="big" onClick={() => send({t:'next'})}>{room.round === ROUNDS ? 'Crown champion' : 'Next round'}</button> :
          <p>Waiting for the host</p>}
      </div>
    </div>
  </section>
}
