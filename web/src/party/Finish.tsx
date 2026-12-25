import { useEffect, useState } from 'react'
import { ROUNDS } from '../../../shared/protocol'
import { fixtures, request, type Creature } from '../game'
import { colourPicture } from '../Crayon'
import { Podium, placeName } from '../Podium'
import { setting } from '../camp/replay'
import type { Art } from '../Draw'
import type { Client, Scene } from './fake'

export default function Finish({ client, art, scene, home }: {
  client: Client; art?: Art; scene: Scene; home: () => void
}) {
  const { room, you, vote, send } = client
  const { players, results = [], awards = [] } = room
  const champion = room.phase === 'champion'
  const [team, setTeam] = useState<Creature[]>()
  const [error, fail] = useState(false)
  const order = [...results].sort((a,b) => a.place - b.place)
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
          if (p.id === you && art?.strokes?.length) return { ...c, doodle: art.doodle, colors: art.colors, skin_url:undefined }
          return { ...c, doodle: await colourPicture(c).catch(() => c.doodle) }
        }))
        if (!active) return
        setTeam(team)
      }).catch(() => { if (active) fail(true) })
    return () => { active = false }
  }, [ids, room.courseId, art, you])
  const title = `Round ${room.round} results`
  if (error) return <section className="paper ticket">Couldn’t unpack the racers.<button className="link" onClick={home}>Home</button></section>
  if (!team) return <section className="paper ticket"><h1>{title}</h1><button onClick={home}>Home</button></section>
  const result=order[rank]
  const dnf=result?.time===null
  const cup=standings[0]
  const headline=champion && cup ? cup.id===you?'You won the cup!':`${cup.name} wins the cup!` :
    !result?title:dnf?'You didn’t finish':<>You came <em>{placeName(result.place-1)}!</em></>
  const place=setting({id:room.courseId??'',track:team[0].race.meta.track}),world=place==='snow'?'mountain':place
  const next=room.host===you?()=>send({t:'next'}):undefined
  const canVote=!champion && mine>=0 && eligible.length>0
  return <Podium key={room.phase} team={team} order={order.map(r=>players.findIndex(p=>p.id===r.player))}
    mine={mine} labels={players.map(p=>p.bot?`${p.name} CPU`:p.name)} world={world} seed={room.courseSeed}
    headline={headline} time={champion?undefined:result?.time} dnf={dnf} missed={order.map(r=>r.time===null)}
    points={order.map(r=>r.points)} line={awards.find(a=>a.player===you)?.text}
    again={champion?home:next} mainLabel={champion?'Home':room.round===ROUNDS?'Crown champion':undefined}
    initial={scene==='awards'?'Awards':scene==='vote'&&canVote?'Vote':undefined}
    choices={[
      {name:'Points',content:<><b>{champion?'Final points':'Match points'}</b>
        {standings.map(p=><div className="score-line" key={p.id}>{p.name}<b>{p.points}</b></div>)}</>},
      ...(canVote?[{name:'Vote',content:<>
        <p>{vote?'Vote counted!':'Best drawing?'}</p>
        <div className="ballot">{eligible.map(p=>
          <button key={p.id} disabled={!!vote} aria-pressed={vote===p.id} onClick={()=>send({t:'vote',player:p.id})}>
            <img alt="" src={team[players.indexOf(p)].doodle}/>{p.name}
          </button>)}</div></>}]:[]),
      {name:'Awards',content:awards.length?awards.map((a,i)=>
        <div className="score-line" key={i}>{players.find(p=>p.id===a.player)?.name}<b>{a.text}</b></div>):<p>Votes are still coming in.</p>},
      ...(!champion?[{name:'Home',action:home}]:[]),
    ]}/>
}
