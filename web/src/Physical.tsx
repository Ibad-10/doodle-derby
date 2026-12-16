import { useEffect, useRef } from 'react'
import { useReducedMotion } from 'motion/react'
import { sound, title } from './game'

export function Letters() {
  const ref = useRef<HTMLHeadingElement>(null!)
  const still = useReducedMotion()
  useEffect(() => {
    if (still) return
    const nodes = Array.from(ref.current.querySelectorAll('i'))
    let frame = 0,
      previous = 0,
      drag = -1,
      x = 0,
      y = 0
    const blocks = nodes.map((el, i) => ({
      el,
      x: 0,
      y: -innerHeight * (0.58 + Math.random() * 0.42 + (i < 6 ? 0.34 : 0)),
      vx: 0,
      vy: 0,
      home: el.style.transform,
      cx: 0,
      cy: 0,
      radius: 0,
    }))
    // Each felt letter has a spring to its typeset position and a padded collision disc.
    function step(now: number) {
      const dt = Math.min(0.025, (now - previous) / 1000)
      previous = now
      let moving = false
      blocks.forEach((b, i) => {
        if (i === drag) return
        b.vx += (-160 * b.x - 15 * b.vx) * dt
        b.vy += (-170 * b.y - 16 * b.vy) * dt
        b.x += b.vx * dt
        b.y += b.vy * dt
        if (b.y > 7 && b.vy > 0) b.vy *= -0.41
      })
      for (let i = 0; i < blocks.length; i++) {
        const a = blocks[i]
        for (let j = 0; j < i; j++) {
          const b = blocks[j]
          const dx = a.cx + a.x - b.cx - b.x,
            dy = a.cy + a.y - b.cy - b.y,
            d = Math.hypot(dx, dy) || 1
          const overlap = a.radius + b.radius - d
          if (overlap <= 0) continue
          const force = overlap * 7 + Math.max(0, ((b.vx - a.vx) * dx) / d + ((b.vy - a.vy) * dy) / d) * 0.63
          if (i !== drag) {
            a.vx += (dx / d) * force
            a.vy += (dy / d) * force
          }
          if (j !== drag) {
            b.vx -= (dx / d) * force
            b.vy -= (dy / d) * force
          }
        }
      }
      for (const b of blocks) {
        if (Math.abs(b.x) + Math.abs(b.y) + Math.abs(b.vx) + Math.abs(b.vy) > 0.4) moving = true
        b.el.style.transform = `translate(${b.x}px,${b.y}px) rotate(${b.vx * 0.018 + b.x * 0.1}deg) ${b.home}`
      }
      if (moving || drag >= 0) frame = requestAnimationFrame(step)
      else {
        frame = 0
        blocks.forEach((b) => (b.el.style.transform = b.home))
      }
    }
    const wake = () => {
      if (!frame) frame = requestAnimationFrame(step)
    }
    function down(e: PointerEvent) {
      if (drag >= 0) return
      drag = nodes.indexOf(e.currentTarget as HTMLElement)
      nodes[drag].setPointerCapture(e.pointerId)
      x = e.clientX
      y = e.clientY
      wake()
    }
    function move(e: PointerEvent) {
      if (drag < 0 || !nodes[drag].hasPointerCapture(e.pointerId)) return
      const b = blocks[drag]
      b.x += e.clientX - x
      b.y += e.clientY - y
      b.vx = (e.clientX - x) * 28
      b.vy = (e.clientY - y) * 28
      x = e.clientX
      y = e.clientY
    }
    function release() {
      drag = -1
      sound('bong')
    }
    nodes.forEach((el) => {
      el.addEventListener('pointerdown', down)
      el.addEventListener('pointermove', move)
      el.addEventListener('lostpointercapture', release)
    })
    let disposed = false
    function measure() {
      if (disposed) return
      for (const b of blocks) {
        b.el.style.transform = b.home
        const bounds = b.el.getBoundingClientRect()
        b.cx = bounds.x + bounds.width / 2
        b.cy = bounds.y + bounds.height / 2
        b.radius = Math.min(bounds.width * 0.34, bounds.height * 0.32)
      }
      wake()
    }
    document.fonts.ready.then(measure)
    window.addEventListener('resize', measure)
    return () => {
      disposed = true
      window.removeEventListener('resize', measure)
      cancelAnimationFrame(frame)
      nodes.forEach((el) => {
        el.removeEventListener('pointerdown', down)
        el.removeEventListener('pointermove', move)
        el.removeEventListener('lostpointercapture', release)
      })
    }
  }, [still])
  return (
    <h1 ref={ref} className="logo" aria-label={title}>
      {title.split(' ').map((word) => (
        <span key={word}>
          {[...word].map((l, i) => {
            const n = i - (word.length - 1) / 2
            return (
              <i
                key={i}
                data-letter={l}
                style={{ transform: `translateY(${n * n * 0.021}em) rotate(${n * 4 + (i % 2 ? 2 : -2)}deg)` }}
              >
                {l}
              </i>
            )
          })}
        </span>
      ))}
    </h1>
  )
}

export function Pile({ party = false }: { party?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null!)
  const still = useReducedMotion()
  useEffect(() => {
    if (still) return
    const canvas = ref.current,
      g = canvas.getContext('2d')!
    const w = (canvas.width = innerWidth),
      h = (canvas.height = innerHeight)
    const r = party ? 10 : 7
    const stacks = new Uint8Array(Math.ceil(w / (2 * r)))
    const count = Math.min(190, stacks.length * 3)
    const pieces = Array.from({ length: count }, (_, i) => ({
      y: -r - ((i * h) / count) * (party ? 2 : 4),
      v: 0,
      bin: Math.floor(Math.random() * stacks.length),
      offset:Math.random()*.55-.275,
      rest: false,
      color: party ? ['#db213c', '#ecab32', '#3ba379', '#f7ecb0'][i % 4] : '#f8ffff',
    }))
    let frame = 0,
      prev = 0
    function tick(t: number) {
      const dt = Math.min(0.05, (t - prev) / 1000)
      prev = t
      g.clearRect(0, 0, w, h)
      let awake = false
      for (const p of pieces) {
        if (!p.rest) {
          awake = true
          p.v = Math.min(party ? 900 : 125, p.v + dt * (party ? 1450 : 160))
          p.y += p.v * dt
          const floor = h - r - stacks[p.bin] * r * 1.65
          if (p.y >= floor) {
            const lower=[p.bin-1,p.bin+1].find(i=>stacks[i]+1<stacks[p.bin])
            if(lower!==undefined){
              p.bin=lower
              continue
            }
            p.y = floor
            if (p.v > 130) p.v *= -0.33
            else {
              p.rest = true
              stacks[p.bin]++
            }
          }
        }
        if (p.y < -r) continue
        const x = (p.bin + 0.5 + p.offset) * r * 2
        g.fillStyle = p.color
        g.beginPath()
        g.arc(x, p.y, r, 0, 7)
        g.fill()
        if (party) {
          g.fillStyle = '#fff9'
          g.beginPath()
          g.arc(x - 3, p.y - 4, 3, 0, 7)
          g.fill()
        }
      }
      if (awake) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [party, still])
  return <canvas className="pile" ref={ref} aria-hidden />
}
