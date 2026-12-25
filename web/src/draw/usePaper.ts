import { useLayoutEffect, useRef, type PointerEvent } from 'react'

type Event = PointerEvent<HTMLDivElement>
type Contact = { x: number; y: number }
type Gesture = {
  fingers: Map<number, Contact>
  start: number
  moved: boolean
  pair: boolean
  touch: boolean
}

function span(fingers: Map<number, Contact>) {
  const [a, b] = fingers.values()
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, distance: Math.hypot(a.x - b.x, a.y - b.y) }
}

// Move the paper, not the stroke coordinates or the bitmap sent to the game.
export function usePaper(ink: {
  start: (e: Event) => void
  move: (e: Event, drawing: boolean) => void
  end: (cancelled: boolean) => void
  discard: () => void
  undo: () => void
  hasMarks: () => boolean
}) {
  const sheet = useRef<HTMLDivElement>(null!)
  const layer = useRef<HTMLDivElement>(null!)
  const gesture = useRef<Gesture>({ fingers: new Map(), start: 0, moved: false, pair: false, touch: false })

  function place(size: number, x: number, y: number) {
    const { width: w, height: h } = sheet.current.getBoundingClientRect()
    const clamped = (offset: number, limit: number) =>
      size < limit ? (limit - size) / 2 : Math.min(0, Math.max(limit - size, offset))
    layer.current.style.transform = `translate(${clamped(x,w)}px,${clamped(y,h)}px) scale(${size / 512})`
  }
  function centre(fit: boolean) {
    const { width: w, height: h } = sheet.current.getBoundingClientRect()
    const size = fit ? Math.min(w,h) : Math.max(w,h)
    place(size, (w - size) / 2, (h - size) / 2)
  }
  useLayoutEffect(() => {
    let width = 0, height = 0
    let wide = innerWidth > innerHeight
    const size = () => {
      const box = sheet.current.getBoundingClientRect()
      const nowWide = innerWidth > innerHeight
      if (!width || wide !== nowWide) centre(ink.hasMarks())
      else {
        // Browser chrome moves without a turn. Keep the same focus and zoom.
        const old = layer.current.getBoundingClientRect()
        const fit = old.width <= Math.min(width,height) + .5
        const side = fit ? Math.min(box.width,box.height) :
          old.width * Math.max(box.width,box.height) / Math.max(width,height)
        place(side, box.width/2 - (box.x + width/2 - old.x) * side/old.width,
          box.height/2 - (box.y + height/2 - old.y) * side/old.width)
      }
      wide = nowWide
      width = box.width
      height = box.height
    }
    size()
    const observer = new ResizeObserver(size)
    observer.observe(sheet.current)
    return () => observer.disconnect()
  }, [])

  function down(e: Event) {
    const g = gesture.current
    const touch = e.pointerType === 'touch'
    if (e.button !== 0 || (touch && Math.max(e.width,e.height) > 40)) return
    if (g.fingers.size) {
      // Once the pen or finger is drawing, resting a hand must not turn it into a pinch.
      if (!g.touch || !touch || g.pair || g.moved || e.timeStamp - g.start > 260) return
      g.pair = true
      ink.discard()
    } else {
      g.start = e.timeStamp
      g.touch = touch
      g.moved = g.pair = false
      ink.start(e)
    }
    e.currentTarget.setPointerCapture(e.pointerId)
    g.fingers.set(e.pointerId, { x: e.clientX, y: e.clientY })
  }
  function move(e: Event) {
    const g = gesture.current
    const last = g.fingers.get(e.pointerId)
    if (!last) return
    if (Math.hypot(e.clientX-last.x,e.clientY-last.y) > 5) g.moved = true
    if (!g.pair) {
      ink.move(e, g.moved)
      return
    }
    if (g.fingers.size !== 2 || !g.moved) return
    const a = span(g.fingers)
    last.x = e.clientX
    last.y = e.clientY
    const b = span(g.fingers)
    const box = sheet.current.getBoundingClientRect()
    const old = layer.current.getBoundingClientRect()
    const size = Math.max(Math.min(box.width,box.height),
      Math.min(5 * Math.max(box.width,box.height), old.width * b.distance / Math.max(1,a.distance)))
    place(size, b.x - box.x - (a.x - old.x) * size / old.width, b.y - box.y - (a.y - old.y) * size / old.height)
  }
  function up(e: Event) {
    const g = gesture.current
    if (!g.fingers.delete(e.pointerId)) return
    const cancelled = e.type !== 'pointerup'
    if (!g.pair) ink.end(cancelled)
    else {
      if (cancelled) g.moved = true
      if (!g.fingers.size && !g.moved && e.timeStamp - g.start < 320) ink.undo()
    }
  }
  return { sheet, layer, centre, handlers: {
    onPointerDown: down, onPointerMove: move, onPointerUp: up, onPointerCancel: up, onLostPointerCapture: up,
  } }
}
