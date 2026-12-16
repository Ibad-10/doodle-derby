import { useState } from 'react'
import type { Creature } from './game'
import './controls.css'

const touch = () => matchMedia('(pointer: coarse), (max-width: 800px)').matches

/** Waits for the player before the countdown, and shows how to steer, jump and throw snow. */
export function Controls({ gears, start }: { gears: Creature['gears']; start: () => void }) {
  const [phone] = useState(touch)
  const moves: [string[], string, string][] = phone
    ? [
        [['GO'], 'Run', 'Hold it down. Your racer stops when you let go.'],
        [['<', '>'], 'Steer', 'Move around the obstacles.'],
        [['Jump'], 'Jump', 'Hop over the canes.'],
        [['Sprint'], 'Sprint', 'Hold it with GO. It uses up your stamina.'],
        [['Snow'], 'Throw a snowball', 'Hits the rival just ahead of you. You have 3. Pass a gift to refill.'],
      ]
    : [
        [['↑', 'W'], 'Run', 'Hold it down. Your racer stops when you let go.'],
        [['←', '→'], 'Steer', 'A and D work too. Move around the obstacles.'],
        [['Space'], 'Jump', 'Hop over the canes.'],
        [['Shift'], 'Sprint', 'Hold it with ↑. It uses up your stamina.'],
        [['F'], 'Throw a snowball', 'Hits the rival just ahead of you. You have 3. Pass a gift to refill.'],
      ]
  return (
    <section className="paper controls" aria-labelledby="controls-title">
      <h1 id="controls-title">How to race</h1>
      <ul>
        {moves.map(([keys, what, how]) => (
          <li key={what}>
            <span>
              {keys.map((k) => (
                <kbd key={k}>{k}</kbd>
              ))}
            </span>
            <div>
              <b>{what}</b>
              <p>{how}</p>
            </div>
          </li>
        ))}
      </ul>
      <p className="gear-tip">
        <b>Match your gear to the ground.</b> {phone ? 'Tap' : 'Press'}{' '}
        {gears.map((g, i) => (
          <span key={i}>
            <kbd>{i + 1}</kbd> on {g.world}
            {i < gears.length - 1 ? ', ' : '.'}
          </span>
        ))}
      </p>
      <button autoFocus onClick={start}>
        Start race
      </button>
    </section>
  )
}
