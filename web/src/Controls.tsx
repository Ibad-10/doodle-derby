import { useRef, useState, type PointerEvent, type ReactNode } from 'react'
import type { Creature } from './game'
import './controls.css'

const touch = () => matchMedia('(pointer: coarse)').matches
const PULL = 46 // pixels of drag for a full turn

export type TouchProps = {
  /** -1 is left, 1 is right. */
  steer: (amount: number) => void
  jump: (held: boolean) => void
  sprint: (held: boolean) => void
  toss: () => void
  ammo: number
  target: boolean
  /** 0 to 1, shown on Sprint. */
  energy?: number
  /** The free way round what comes next: 1 left, -1 right. */
  way?: -1 | 0 | 1
  /** A tap on Sprint gives a boost now. */
  shift?: boolean
  /** Throws sand instead of snow. */
  sand?: boolean
  /** Slides out of the picture, after the line. */
  away?: boolean
}
const Icon = ({ children }: { children: ReactNode }) => (
  <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{children}</svg>
)

export function TouchControls({ steer, jump, sprint, toss, ammo, target, energy, way = 0, shift = false, sand = false, away = false }: TouchProps) {
  const drag = useRef<{ id: number; x: number } | null>(null)
  const nub = useRef<HTMLElement>(null), pad = useRef<HTMLSpanElement>(null)
  const [keys] = useState(() => !touch())
  function move(e: PointerEvent) {
    if (drag.current?.id !== e.pointerId) return
    const dx = Math.max(-PULL, Math.min(PULL, e.clientX - drag.current.x))
    nub.current!.style.translate = `${dx}px 0`
    steer(Math.abs(dx) < 6 ? 0 : dx / PULL)
  }
  function hold(set: (held: boolean) => void) {
    return {
      onPointerDown(e: PointerEvent) { e.currentTarget.setPointerCapture(e.pointerId); set(true) },
      onLostPointerCapture() { set(false) },
      onContextMenu(e: { preventDefault: () => void }) { e.preventDefault() },
    }
  }
  return <div className={'thumbs' + (away ? ' away' : '')}>
    <div className="steering" onPointerDown={e => {
      if (drag.current) return
      drag.current = { id: e.pointerId, x: e.clientX }
      e.currentTarget.setPointerCapture(e.pointerId)
      // The pad comes to the thumb.
      const box = e.currentTarget.getBoundingClientRect(), { offsetWidth: w, offsetHeight: h } = pad.current!
      pad.current!.style.left = `${Math.max(6, Math.min(box.width - w, e.clientX - box.left - w / 2))}px`
      pad.current!.style.bottom = `${Math.max(6, Math.min(box.height * .5, box.bottom - e.clientY - h / 2))}px`
    }} onPointerMove={move} onLostPointerCapture={e => {
      if (drag.current?.id !== e.pointerId) return
      drag.current = null
      nub.current!.style.translate = pad.current!.style.left = pad.current!.style.bottom = ''
      steer(0)
    }}><span ref={pad}>
      <b className={way > 0 ? 'free' : ''}>{keys ? '←' : '‹'}</b><i ref={nub}/><b className={way < 0 ? 'free' : ''}>{keys ? '→' : '›'}</b>
    </span></div>
    <button className="throw" aria-label={`Throw a ${sand ? 'sandball' : 'snowball'}, ${ammo} left`} disabled={!ammo || !target} onClick={toss}>
      <Icon><circle cx="15" cy="12" r="6"/><path d="M2 8h4M1 12h5M2 16h4"/></Icon>×{ammo}
    </button>
    <button className="hop" {...hold(jump)}><Icon><path d="M6 12l6-6 6 6M6 19l6-6 6 6"/></Icon>Jump{keys && <kbd>Space</kbd>}</button>
    <button className={'boost' + (shift ? ' now' : '')} {...hold(sprint)}>
      <Icon><path d="M5 6l6 6-6 6M12 6l6 6-6 6"/></Icon>{shift ? 'Tap!' : 'Sprint'}{keys && <kbd>Shift</kbd>}
      {energy !== undefined && <em><i style={{ width: `${100 * energy}%` }}/></em>}
    </button>
  </div>
}

/** The race reads thumbs by itself now. main.tsx still mounts this; it can go when that line goes. */


/** Waits for the player before the countdown, and shows how to steer, jump and throw. */
export function Controls({ start }: { start: () => void }) {
  const [phone] = useState(touch)
  const moves: [string[], string, string][] = [
    ...(phone ? [] : [[['↑'], 'Run', 'Hold it to run. Let go to stop. W works too.'] as [string[], string, string]]),
    [phone ? ['‹', '›'] : ['←', '→'], 'Steer', phone ? 'Drag on the left. Your racer runs by itself.' : 'A and D work too.'],
    [[phone ? 'Jump' : 'Space'], 'Jump', 'Hop over trouble, or onto a launch pad.'],
    [[phone ? 'Sprint' : 'Shift'], 'Sprint', 'Hold to run faster. Tap it as the ground changes for a boost.'],
    [[phone ? '×3' : 'F'], 'Throw', 'Bonks the racer just ahead. New ground, new balls.'],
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
      <button autoFocus onClick={start}>
        Start race
      </button>
    </section>
  )
}
