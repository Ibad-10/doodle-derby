import { useEffect, useRef } from 'react'
import { getStroke } from 'perfect-freehand'
import type { Doodle, Stroke } from '../../../shared/protocol'

type Piece = { stroke: Stroke; start: number; end: number; length: number }
type Trace = { points: number[][]; x: number; y: number; angle: number }

function strokeLength(points: number[]) {
  if (points.length <= 2) return 12
  let length = 0
  for (let i = 2; i < points.length; i += 2) length += Math.hypot(points[i] - points[i - 2], points[i + 1] - points[i - 1])
  return Math.max(4, length)
}

function makePlan(strokes: Stroke[], duration: number): Piece[] {
  const lengths = strokes.map((stroke) => strokeLength(stroke.points))
  const total = lengths.reduce((sum, length) => sum + length, 0)
  if (!total || duration <= 0) return strokes.map((stroke) => ({ stroke, start: 0, end: 0, length: strokeLength(stroke.points) }))
  const gaps = Math.max(0, strokes.length - 1)
  const weights = Array.from({ length: gaps }, (_, i) => 0.78 + ((i * 29) % 5) * 0.11)
  const wantedPauses = weights.reduce((sum, weight) => sum + weight, 0)
  const pauseScale = gaps ? Math.min(duration * 0.18, gaps * 240) / wantedPauses : 0
  const pauseTotal = weights.reduce((sum, weight) => sum + weight * pauseScale, 0)
  const drawSpan = Math.max(1, duration - pauseTotal)
  const speed = total / drawSpan
  const raw = lengths.map((length, i) => length / (speed * (0.82 + ((i * 37) % 5) * 0.1)))
  const fit = drawSpan / raw.reduce((sum, span) => sum + span, 0)
  const pieces: Piece[] = []
  let at = 0
  for (let i = 0; i < strokes.length; i++) {
    if (i) at += weights[i - 1] * pauseScale
    const span = raw[i] * fit
    pieces.push({ stroke: strokes[i], start: at, end: at + span, length: lengths[i] })
    at += span
  }
  return pieces
}

function allPoints(stroke: Stroke) {
  const points: number[][] = []
  for (let i = 0; i + 1 < stroke.points.length; i += 2) points.push([stroke.points[i], stroke.points[i + 1]])
  return points
}

function trace(flat: number[], amount: number): Trace {
  const x = flat[0] ?? 0
  const y = flat[1] ?? 0
  if (amount <= 0) return { points: [], x, y, angle: 0 }
  if (flat.length <= 2) return { points: [[x, y]], x, y, angle: 0 }
  const points: number[][] = [[x, y]]
  let used = 0
  for (let i = 2; i < flat.length; i += 2) {
    const x0 = flat[i - 2], y0 = flat[i - 1], x1 = flat[i], y1 = flat[i + 1]
    const dx = x1 - x0, dy = y1 - y0
    const length = Math.hypot(dx, dy)
    if (!length) continue
    if (used + length >= amount) {
      const share = (amount - used) / length
      const px = x0 + dx * share
      const py = y0 + dy * share
      points.push([px, py])
      return { points, x: px, y: py, angle: Math.atan2(dy, dx) }
    }
    points.push([x1, y1])
    used += length
  }
  const last = flat.length - 2
  return {
    points,
    x: flat[last],
    y: flat[last + 1],
    angle: Math.atan2(flat[last + 1] - flat[last - 1], flat[last] - flat[last - 2]),
  }
}

function paint(g: CanvasRenderingContext2D, stroke: Stroke, points: number[][]) {
  if (!points.length) return
  g.fillStyle = g.strokeStyle = stroke.color
  if (points.length === 1) {
    g.beginPath()
    g.arc(points[0][0], points[0][1], stroke.size * 0.48, 0, Math.PI * 2)
    g.fill()
    return
  }
  const outline = getStroke(points, { size: stroke.size, thinning: 0.52, smoothing: 0.6, streamline: 0.42, last: true })
  if (outline.length > 2) {
    g.beginPath()
    for (const [x, y] of outline) g.lineTo(x, y)
    g.fill()
    return
  }
  g.lineCap = g.lineJoin = 'round'
  g.lineWidth = stroke.size
  g.beginPath()
  for (const [x, y] of points) g.lineTo(x, y)
  g.stroke()
}

function crayon(g: CanvasRenderingContext2D, at: Trace, color: string) {
  g.save()
  g.translate(at.x, at.y)
  g.rotate(at.angle)
  g.shadowColor = '#26354455'
  g.shadowBlur = 3
  g.shadowOffsetY = 3
  g.fillStyle = '#f4c98f'
  g.beginPath()
  g.moveTo(1, 0)
  g.lineTo(-13, -6)
  g.lineTo(-13, 6)
  g.closePath()
  g.fill()
  g.shadowColor = 'transparent'
  g.fillStyle = color
  g.beginPath()
  g.roundRect(-55, -7, 43, 14, 5)
  g.fill()
  g.fillStyle = '#ffffff55'
  g.fillRect(-45, -7, 5, 14)
  g.fillRect(-24, -7, 4, 14)
  g.fillStyle = '#00000022'
  g.fillRect(-55, 3, 43, 4)
  g.restore()
}

// The original samples have ordered points, but no timestamps. Reserve a breath in each fifth.
export function GuessRound({ doodle, offset, streamed }: { doodle: Doodle; offset: number; streamed: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const { strokes, startsAt, endsAt, answer } = doodle
  const previous = useRef({ count: 0, first: 0, step: -1 })
  useEffect(() => {
    const g = canvas.current!.getContext('2d')!
    const media = matchMedia('(prefers-reduced-motion: reduce)')
    const duration = Math.max(1, endsAt - startsAt)
    const stepMs = duration / 5
    const elapsed = () => Math.max(0, Date.now() + offset - startsAt)
    const step = Math.min(4, Math.floor(elapsed()/stepMs))
    // A network round supplies only the ink released so far. Don't replay old strokes.
    const old = previous.current
    if (streamed && strokes.length !== old.count) {
      previous.current = { count: strokes.length, first: old.count, step }
    }
    const { first, step: from } = previous.current
    const plan = makePlan(strokes.slice(first), streamed ? stepMs : duration)
    let frame = 0
    let last = -1
    function draw() {
      const t = elapsed()
      const group = Math.floor(t/stepMs)
      const progress = media.matches ? 1 : Math.min(1, t%stepMs / (stepMs*.82))
      const time = answer ? duration : (group + progress - (streamed ? from : 0))*stepMs
      if (!answer && t < duration && (!streamed || group <= from)) frame = requestAnimationFrame(draw)
      if (time === last) return
      last = time
      g.clearRect(0,0,512,512)
      for (let i=0; i<first && i<strokes.length; i++) paint(g,strokes[i],allPoints(strokes[i]))
      for (const piece of plan) {
        if (time >= piece.end || answer) {
          paint(g,piece.stroke,allPoints(piece.stroke))
          continue
        }
        if (time < piece.start) break
        const fraction = (time-piece.start)/Math.max(1,piece.end-piece.start)
        const part = trace(piece.stroke.points, piece.length*fraction)
        paint(g,piece.stroke,part.points)
        if (!media.matches && progress < 1) crayon(g,part,'#df3c39')
        break
      }
    }
    draw()
    return () => cancelAnimationFrame(frame)
  }, [strokes, startsAt, endsAt, answer, offset, streamed])
  return <canvas ref={canvas} width="512" height="512" role="img" aria-label="A doodle drawing itself"/>
}
