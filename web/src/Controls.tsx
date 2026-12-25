import { useEffect, useRef, useState, type PointerEvent } from 'react'
import type { Creature } from './game'
import './controls.css'

const touch = () => matchMedia('(pointer: coarse)').matches

export type TouchProps = {
  steer: (amount: number) => void
  jump: (held: boolean) => void
  sprint: (held: boolean) => void
  toss: () => void
  ammo: number
  target: boolean
}

export function TouchControls({ steer, jump, sprint, toss, ammo, target }: TouchProps) {
  const drag = useRef<{id: number; x: number} | null>(null)
  const nub = useRef<HTMLElement>(null)
  function move(e: PointerEvent) {
    if (drag.current?.id !== e.pointerId) return
    const dx = Math.max(-42, Math.min(42, e.clientX - drag.current.x))
    nub.current!.style.translate = `${dx}px 0`
    steer(Math.abs(dx) < 6 ? 0 : dx / 42)
  }
  function hold(set: (held: boolean) => void) {
    return {
      onPointerDown(e: PointerEvent) { e.currentTarget.setPointerCapture(e.pointerId); set(true) },
      onLostPointerCapture() { set(false) },
    }
  }
  return <div className="thumbs">
    <div className="steering" onPointerDown={e => {
      if (drag.current) return
      drag.current = {id: e.pointerId, x: e.clientX}
      e.currentTarget.setPointerCapture(e.pointerId)
    }} onPointerMove={move} onLostPointerCapture={e => {
      if (drag.current?.id !== e.pointerId) return
      drag.current = null
      nub.current!.style.translate = ''
      steer(0)
    }}><span>‹ <i ref={nub}/> ›</span></div>
    <button className="throw" disabled={!ammo || !target} onClick={toss}>Snow ×{ammo}</button>
    <button className="hop" {...hold(jump)}>Jump</button>
    <button className="boost" {...hold(sprint)}>Sprint</button>
  </div>
}

// The current solo Heat owns its input set. Remove this adapter when Race mounts TouchControls directly.
function key(code: string, held: boolean) {
  window.dispatchEvent(new KeyboardEvent(held ? 'keydown' : 'keyup', { code }))
}
export function SoloTouch({ gears }: { gears: Creature['gears'] }) {
  const [snow, setSnow] = useState<{ammo:number; target:boolean}>()
  useEffect(() => {
    if (!touch()) return
    let world = '', last = ''
    function sync() {
      const surface = document.querySelector('.race .surface')?.textContent
      const button = document.querySelector<HTMLButtonElement>('.race .toss')
      if (!surface || !button) {
        if (last) setSnow(undefined)
        last = world = ''
        return
      }
      if (world !== surface) {
        world = surface
        key('KeyW', true)
        const i = gears.findIndex(g => g.world === world)
        if (i >= 0) key(`Digit${i + 1}`, true)
      }
      const state = button.textContent + String(button.disabled)
      if (state !== last) {
        last = state
        setSnow({ammo: Number(button.textContent?.match(/\d+$/)?.[0]), target: !button.disabled})
      }
    }
    const watch = new MutationObserver(sync)
    watch.observe(document.querySelector('.stage')!, {subtree:true, childList:true, characterData:true, attributeFilter:['disabled']})
    const resume = () => { world = ''; sync() }
    window.addEventListener('focus', resume)
    sync()
    return () => {
      window.removeEventListener('focus', resume)
      watch.disconnect()
      for (const code of ['KeyW','KeyA','KeyD','ShiftLeft','Space']) key(code, false)
    }
  }, [gears])
  return snow ? <TouchControls {...snow} steer={v => { key('KeyA',v < 0); key('KeyD',v > 0) }}
    jump={v => key('Space',v)} sprint={v => key('ShiftLeft',v)} toss={() => key('KeyF',true)}/> : null
}

/** Waits for the player before the countdown, and shows how to steer, jump and throw snow. */
export function Controls({ gears, start }: { gears: Creature['gears']; start: () => void }) {
  const [phone] = useState(touch)
  const moves: [string[], string, string][] = phone
    ? [
        [['‹', '›'], 'Steer', 'Drag anywhere on the left. Your racer runs by itself.'],
        [['Jump'], 'Jump', 'Hop over the canes.'],
        [['Sprint'], 'Sprint', 'Hold for a burst of speed.'],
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
      {!phone && <p className="gear-tip">
        <b>Match your gear to the ground.</b> Press{' '}
        {gears.map((g, i) => (
          <span key={i}>
            <kbd>{i + 1}</kbd> on {g.world}
            {i < gears.length - 1 ? ', ' : '.'}
          </span>
        ))}
      </p>}
      <button autoFocus onClick={start}>
        Start race
      </button>
    </section>
  )
}
