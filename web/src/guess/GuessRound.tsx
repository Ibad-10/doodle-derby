import { useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent } from 'react'
import { getStroke } from 'perfect-freehand'
import { useReducedMotion } from 'motion/react'
import type { Stroke } from '../../../shared/protocol'
import type { Judge } from '../../../shared/guess'
import type { GuessFeedItem, GuessResult, RoundDoodle } from './types'
import './guess.css'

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

function scatter(text: string, index: number) {
  let hash = index * 97
  for (const letter of text) hash = (hash * 31 + letter.charCodeAt(0)) % 997
  return hash
}

function useClock(now: number) {
  const offset = useRef(now - performance.now())
  const [time, setTime] = useState(now)
  useEffect(() => {
    const measured = now - performance.now()
    if (Math.abs(measured - offset.current) > 250) offset.current = measured
  }, [now])
  useEffect(() => {
    let raf = 0
    const tick = () => {
      setTime(performance.now() + offset.current)
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [])
  return time
}

export function GuessRound({
  doodle,
  now,
  onGuess,
  feed,
  solved,
  mine,
}: {
  doodle: RoundDoodle
  now: number
  onGuess: (text: string) => GuessResult
  feed: GuessFeedItem[]
  solved: string[]
  mine: boolean
}) {
  const reduced = useReducedMotion()
  const root = useRef<HTMLElement | null>(null)
  const canvas = useRef<HTMLCanvasElement | null>(null)
  const [text, setText] = useState('')
  const [note, setNote] = useState<{ kind: Judge | 'wait'; text: string }>()
  const [shakes, setShakes] = useState(0)
  const time = useClock(now)
  const duration = Math.max(1, doodle.endsAt - doodle.startsAt)
  const plan = useMemo(() => makePlan(doodle.strokes, duration), [doodle.strokes, duration])
  const left = Math.max(0, doodle.endsAt - time)
  const over = time >= doodle.endsAt
  const revealed = !!doodle.answer

  useEffect(() => {
    const view = window.visualViewport
    if (!view) return
    const update = () => {
      const keyboard = Math.max(0, window.innerHeight - view.height - view.offsetTop)
      root.current?.style.setProperty('--keyboard', `${keyboard}px`)
    }
    update()
    view.addEventListener('resize', update)
    view.addEventListener('scroll', update)
    window.addEventListener('resize', update)
    return () => {
      view.removeEventListener('resize', update)
      view.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
    }
  }, [])

  useEffect(() => {
    const g = canvas.current?.getContext('2d')
    if (!g) return
    g.clearRect(0, 0, 512, 512)
    const elapsed = Math.max(0, time - doodle.startsAt)
    let pen: Trace | null = null
    for (const piece of plan) {
      if (reduced || elapsed >= piece.end || revealed) {
        paint(g, piece.stroke, allPoints(piece.stroke))
        continue
      }
      if (elapsed < piece.start) break
      const share = Math.min(1, Math.max(0, (elapsed - piece.start) / Math.max(1, piece.end - piece.start)))
      const eased = share * share * (3 - 2 * share)
      const part = trace(piece.stroke.points, piece.length * eased)
      paint(g, piece.stroke, part.points)
      pen = part
      break
    }
    if (pen && !reduced && !revealed) crayon(g, pen, '#df3c39')
  }, [plan, time, reduced, revealed, doodle.startsAt])

  function submit(event: FormEvent) {
    event.preventDefault()
    const guess = text.trim().slice(0, 40)
    if (!guess || mine || over || revealed) return
    const result = onGuess(guess)
    if (!result) return
    if (result === 'right') {
      setText('')
      setNote({ kind: 'right', text: 'yes!' })
    } else if (result === 'close') {
      setNote({ kind: 'close', text: 'close!' })
    } else {
      setNote({ kind: 'wrong', text: 'not it' })
      setShakes((n) => n + 1)
    }
  }

  const feedStart = Math.max(0, feed.length - 5)
  const recent = feed.slice(feedStart)
  return (
    <section className="guess-round" ref={root} aria-label="Guess the doodle">
      <div className="guess-table">
        <div className="guess-hud">
          <span>
            Doodle {doodle.index + 1} of {doodle.of}
          </span>
          {doodle.level && <b>{doodle.level}</b>}
          <strong aria-label={`${Math.ceil(left / 1000)} seconds left`}>{Math.ceil(left / 1000)}</strong>
        </div>
        <div className="guess-sheet">
          <canvas ref={canvas} width="512" height="512" aria-label="A doodle drawing itself" />
          <div className="guess-feed" aria-live="polite">
            {recent.map((item, i) => {
              const seed = scatter(`${item.player}${item.text}`, i)
              const style = {
                '--x': `${7 + (seed % 43)}%`,
                '--y': `${15 + ((seed >> 3) % 46)}%`,
                '--d': `${4.4 + (seed % 5) * 0.35}s`,
              } as CSSProperties
              return (
                <span key={`${feedStart + i}-${item.player}-${item.text}`} className={item.right ? 'right' : item.close ? 'close' : ''} style={style}>
                  <b>{item.player.slice(0, 12)}</b> {item.right ? 'got it!' : item.close ? 'is close' : item.text.slice(0, 40)}
                </span>
              )
            })}
          </div>
          {revealed && (
            <div className="guess-reveal" aria-live="polite">
              {Array.from({ length: 12 }, (_, i) => {
                const angle = (i / 12) * Math.PI * 2
                return (
                  <i
                    key={i}
                    style={
                      {
                        '--x': `${Math.cos(angle) * 92}px`,
                        '--y': `${Math.sin(angle) * 70 - 24}px`,
                        '--c': ['#df3c39', '#e9b72f', '#13916e', '#2482cd', '#f06ba8'][i % 5],
                      } as CSSProperties
                    }
                  />
                )
              })}
              <div>
                <small>time for the big reveal</small>
                <h2>It was {doodle.answer!.slice(0, 40)}!</h2>
              </div>
            </div>
          )}
        </div>
      </div>
      <div className="guess-entry">
        {mine ? (
          <div className="guess-artist">
            <b>Your doodle is being guessed</b>
            <span>{solved.length ? `${solved.length} got it` : 'watch them squint'}</span>
          </div>
        ) : (
          <>
            <form onSubmit={submit} data-shake={shakes} className={note?.kind === 'wrong' ? 'wrong' : ''}>
              <label htmlFor="guess-box">What is it?</label>
              <input
                id="guess-box"
                value={text}
                onChange={(event) => {
                  setText(event.target.value)
                  setNote(undefined)
                }}
                maxLength={40}
                autoComplete="off"
                enterKeyHint="done"
                disabled={over || revealed}
              />
              <button type="submit" disabled={over || revealed || !text.trim()}>
                Guess
              </button>
            </form>
            <div className={`guess-note ${note?.kind ?? ''}`} aria-live="polite">
              {over && !revealed ? 'time!' : note?.text}
            </div>
          </>
        )}
      </div>
    </section>
  )
}
