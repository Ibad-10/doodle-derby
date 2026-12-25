// The end of a round, and of the match: Podium.tsx with what the room decided.
import { useEffect, useMemo, useState } from 'react'
import { ROUNDS } from '../../../shared/protocol'
import type { World } from '../../../shared/worlds'
import { colourPicture } from '../Crayon'
import { roll, silence, hushMusic, voiceFor, type Creature } from '../game'
import script from '../lines.json'
import { Podium, placeName, reveal } from '../Podium'
import { restoreClay } from '../Sculpture'
import { quit, voting, type RoomClient, type Snapshot } from '../room'
import { clay, lent, picture, type Cast } from './cast'

export default function Show({ client, snapshot, cast, world, home }: {
  client: RoomClient; snapshot: Snapshot; cast: Cast; world: World; home: () => void
}) {
  const { you, drawings } = snapshot, room = snapshot.room!, { players, results = [], awards = [] } = room
  const champion = room.phase === 'champion', host = room.host === you
  const mine = players.findIndex(p => p.id === you)
  const [vote, choose] = useState<string>()
  // Everybody next to their own drawing, also people who raced a lent animal.
  const dressed = useMemo(() => cast.looks.map((c, i): Creature => {
    const lines = drawings[players[i].id]
    if (!lines || !lent(c.id)) return c
    return { ...c, cutout: c.cutout ?? c.doodle, doodle: picture(lines).doodle }
  }), [])
  const [team, colour] = useState<Creature[]>()
  useEffect(() => {
    let here = true
    void Promise.all(dressed.map(async (c, i) => {
      if (players[i].bot) return { ...c, doodle: await colourPicture(c).catch(() => c.doodle) }
      const path = cast.looks[i].skin_url
      if (path?.startsWith('/skins/')) { const bytes = await clay(path).catch(() => undefined); if (bytes) restoreClay(c, bytes) }
      return c
    })).then(x => { if (here) colour(x) })
    return () => { here = false }
  }, [dressed])
  const seats = [...results].sort((a, b) => a.place - b.place).map(r => ({ i: players.findIndex(p => p.id === r.player), points: r.points, time: r.time })).filter(x => x.i >= 0)
  const people = players.map((p, i) => ({ p, i, points: p.points, time: 0 as number | null })).filter(x => !x.p.bot).sort((a, b) => b.points - a.points)
  const row = champion ? people : seats, rank = row.findIndex(x => x.i === mine), dnf = !champion && row[rank]?.time === null
  const name = (id: string) => id === you ? 'You' : players.find(p => p.id === id)?.name ?? 'Somebody'
  const [cup, second] = people, tie = champion && second && cup.points === second.points
  const headline = champion ? tie ? 'A tie for the cup!' : cup.i === mine ? 'You won the cup!' : `${cup.p.name} wins the cup!` :
    rank < 0 ? `Round ${room.round}` : dnf ? 'You didn’t finish' : <>You came <em>{placeName(rank)}!</em></>
  const others = people.filter(x => x.i !== mine && drawings[x.p.id])
  const jab = dnf ? script.podium.closed[0] : rank === 0 ? script.podium.first[0] : rank === row.length - 1 ? script.race.last[0] : script.race.pace[3]
  // After the round every animal says something, as in the solo game.
  const calls = useMemo(() => cast.looks.map(c => lent(c.id) ? voiceFor(lent(c.id)!, true) : voiceFor(c.id)), [])
  const [singing, light] = useState(-1), shown = !!team
  useEffect(() => {
    if (!shown || champion) return
    let stopped = false
    const t = setTimeout(() => void roll(row.map(x => calls[x.i]), light, reveal(row.length), () => stopped), 1500)
    return () => { stopped = true; clearTimeout(t); light(-1); hushMusic(false); silence() }
  }, [shown, champion])
  const ask = voting(room) && !vote && others.length > 0
  if (!team) return null
  return <>
    <Podium key={room.phase} team={team} order={row.map(x => x.i)} mine={mine} labels={players.map(p => p.name)} world={world} seed={room.courseSeed}
      headline={headline} champion={champion} time={champion ? undefined : row[rank]?.time} dnf={dnf} missed={row.map(x => x.time === null)} points={row.map(x => x.points)}
      line={ask ? undefined : awards.find(a => a.player === you)?.text ?? (rank < 0 ? undefined : jab)} spotlight={singing} home={home}
      room={champion && host ? () => client.send({ t: 'next' }) : undefined}
      again={!host ? undefined : champion ? () => client.start('derby') : () => client.send({ t: 'next' })}
      mainLabel={champion ? 'Play again' : room.round === ROUNDS ? 'Who won the cup?' : 'Next round'}
      choices={[
        { name: 'Points', content: people.map(x => <div className="score-line" key={x.p.id}>{name(x.p.id)}{quit(x.p) && ' (left)'}<b>{x.points}</b></div>) },
        ...(awards.length ? [{ name: 'Awards', content: awards.map((a, i) => <div className="score-line" key={i}>{name(a.player)}<b>{a.text}</b></div>) }] : []),
      ]}/>
    {ask && <aside className="r-vote" aria-label="Vote"><b>Best drawing?</b>{others.map(x =>
      <button key={x.p.id} aria-label={`Vote for ${x.p.name}`} onClick={() => { choose(x.p.id); client.send({ t: 'vote', player: x.p.id }) }}>
        <img src={team[x.i].doodle} alt=""/></button>)}</aside>}
  </>
}
