import { useState } from 'react'
import { TouchControls } from '../Controls'
import type { Client } from './fake'

const faces: Record<string, string> = {penguin:'🐧', camel:'🐫', lizard:'🦎', spider:'🕷️', snake:'🐍'}

// Scripted photo finish only. The live race supplies the track and poses.
export default function TrackPreview({ client }: { client: Client }) {
  const { room, you, watching } = client
  const [x, steer] = useState(0)
  const [jump, hop] = useState(false)
  const [sprint, boost] = useState(false)
  const rival = room.players.find(p => p.id !== you)
  return <>
    <div className="heat">
      <h1>{watching ? 'Watching this round' : 'Drag left or right to steer!'}</h1>
      <div className="lanes">
        {room.players.map((p,i) => <div key={p.id} style={{ animationDelay: `${i * .32}s` }}>
          <span style={p.id !== you ? undefined : { translate: `${x * 36}px ${jump ? -32 : sprint ? -18 : 0}px` }}>
            {faces[p.creatureId!]}
            <b>{p.id === you ? (watching ? 'Bot' : 'You') : p.name}</b>
          </span>
        </div>)}
      </div>
    </div>
    {!watching && <TouchControls steer={steer} jump={hop} sprint={boost} ammo={client.ammo} target={!!rival}
      toss={() => rival && client.send({ t:'toss', target:rival.id })}/>}
  </>
}
