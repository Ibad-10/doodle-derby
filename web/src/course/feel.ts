// How hits, jumps and landings feel: a spring in every body and a short knock on the camera. Numbers only; Runner.tsx and Race.tsx draw them.
import type { Heat, HeatEvent } from './heat'

const STIFF = 260, DAMP = 15
export function makeFeel(heat: Heat, still: boolean) {
  // stretch: 0 is normal, 0.2 is a fifth taller and thinner. dizzy: seconds of stars left.
  const bodies = heat.racers.map(() => ({ stretch: 0, v: 0, dizzy: 0 }))
  let knock = 0, age = 9, rush = 0
  function step(dt: number, events: HeatEvent[]) {
    for (const e of events) {
      const b = bodies[e.i], mine = e.i === heat.me
      let hard = 0
      if (e.type === 'jump') b.v += 3.6
      if (e.type === 'launch') { b.v += 6; hard = 0.07; if (mine) rush = 1 }
      if (e.type === 'land') { b.v -= 2.5 + 4.5 * e.power; hard = 0.05 * e.power }
      if (e.type === 'hit' || e.type === 'snow') { b.v -= 7; b.dizzy = 1.5; hard = e.type === 'hit' ? 0.17 : 0.1 }
      if (e.type === 'fall') { b.dizzy = Math.max(b.dizzy, 1.2); hard = 0.07 }
      if (e.type === 'up') { b.v += 4; b.dizzy = 0 }
      if (e.type === 'boost') { b.v += 2; if (mine) rush = Math.max(rush, 0.6) }
      if (mine && hard > knock * Math.exp(-9 * age)) { knock = hard; age = 0 }
    }
    age += dt
    const me = heat.racers[heat.me], pull = me.boost > 0 ? 0.8 : me.sprinting ? 0.6 : 0
    rush += (pull - rush) * (1 - Math.exp(-dt / 0.35))
    bodies.forEach((b, i) => {
      const r = heat.racers[i], flying = r.high > r.meta.z0 + 0.35
      const rest = flying ? Math.min(0.17, Math.abs(r.data.qvel[2]) * 0.045) : 0
      b.dizzy = Math.max(0, b.dizzy - dt)
      for (let left = Math.min(dt, 0.1); left > 0; left -= 0.008) {
        const h = Math.min(left, 0.008)
        b.v += (STIFF * (rest - b.stretch) - DAMP * b.v) * h
        b.stretch = Math.max(-0.42, Math.min(0.4, b.stretch + b.v * h))
      }
      if (still) b.stretch = b.v = 0
    })
  }
  return {
    bodies, step,
    /** Metres to move the camera up and to the side. */
    get kick(): [number, number] {
      const a = still ? 0 : knock * Math.exp(-9 * age)
      return [a * Math.cos(44 * age), 0.6 * a * Math.sin(37 * age)]
    },
    /** 0 to 1: how much the view opens for speed. */
    get rush() { return still ? 0 : rush },
  }
}
export type Feel = ReturnType<typeof makeFeel>
