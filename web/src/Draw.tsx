import { World } from './camp/Backdrop'
import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { getStroke } from 'perfect-freehand'
import { useReducedMotion } from 'motion/react'
import { sound, effect, cue, loadClips, stopCues, type Course } from './game'
import { setting } from './camp/replay'
import { clue, Terrain } from './draw/Course'
import { usePaper } from './draw/usePaper'
import { strokes, type Op, type Pour } from './party/strokes'
import type { Stroke } from '../../shared/protocol'
import './draw.css'

export type Art = { doodle: string; colors: string[]; strokes?: Stroke[]; idea?: string }

const N = 512
const crayons: [string, string][] = [
  ['Ink', '#263544'],
  ['Red', '#df3c39'],
  ['Orange', '#eb8229'],
  ['Gold', '#e9b72f'],
  ['Green', '#13916e'],
  ['Blue', '#2482cd'],
  ['Pink', '#f06ba8'],
  ['Purple', '#8a56c2'],
  ['Sky', '#4fbff0'],
  ['Teal', '#1fb3a4'],
  ['Lime', '#8ccf3f'],
  ['Brown', '#9a5b34'],
  ['Peach', '#f7a97c'],
  ['Lilac', '#b79ce8'],
  ['Mint', '#7fdcb4'],
  ['Lemon', '#f6e04b'],
  ['Grey', '#8b98a5'],
  ['Black', '#14181c'],
]
const sizes = [5, 10, 16, 24, 36]
type Tool = 'pen' | 'fill' | 'eraser' | 'line' | 'circle' | 'rect'
const tools: [Tool, string, string, string][] = [
  ['pen', 'Pen', 'P', 'M4 20l4.5-1L20 7.5 16.5 4 5 15.5z M14 6.5l3.5 3.5'],
  ['fill', 'Fill', 'B', 'M5 12l7-7 7 7-6.5 6.5a2 2 0 0 1-2.8 0L5 13.8a1.3 1.3 0 0 1 0-1.8z M9 4l3 3 M19.5 15.5s1.8 2.2 1.8 3.6a1.8 1.8 0 0 1-3.6 0c0-1.4 1.8-3.6 1.8-3.6z'],
  ['eraser', 'Eraser', 'E', 'M4 15.5L13.5 6l5.5 5.5L12 18.5H7z M9.5 10l5.5 5.5 M12 18.5h8'],
  ['line', 'Line', 'L', 'M5 19L19 5'],
  ['circle', 'Circle', 'C', 'M12 4.5a7.5 7.5 0 1 0 0 15a7.5 7.5 0 1 0 0-15z'],
  ['rect', 'Rectangle', 'R', 'M4.5 6.5h15v11h-15z'],
]
const icon = {
  clock: 'M10 2h4 M18 6l2-2 M12 9v5l3 1 M20 14a8 8 0 1 1-16 0 8 8 0 1 1 16 0',
  check: 'M4 12l5 5L20 6',
  more: 'M5 12h.2 M11.9 12h.2 M18.8 12h.2',
  close: 'M6 6l12 12M6 18L18 6',
  shuffle: 'M3 6h3c6 0 6 12 12 12h3m-3-3 3 3-3 3 M3 18h3q2 0 4-3 M14 9q2-3 4-3h3m-3-3 3 3-3 3',
  mirror: 'M12 3v2.5 M12 8v2.5 M12 13v2.5 M12 18v3 M9 8l-5 4 5 4z M15 8l5 4-5 4z',
  undo: 'M8.5 5L4 9.5 8.5 14 M4 9.5h10a5.5 5.5 0 0 1 0 11h-3',
  redo: 'M15.5 5L20 9.5 15.5 14 M20 9.5H10a5.5 5.5 0 0 0 0 11h3',
}
const Icon = ({ d }: { d: string }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d={d} />
  </svg>
)

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))

/** Draws one finished or unfinished mark. Everything on the page is a list of these, replayed in order. */
function draw(g: CanvasRenderingContext2D, op: Op) {
  if (op.kind === 'clear') {
    g.fillStyle = '#fff'
    g.fillRect(0, 0, N, N)
    return
  }
  if (op.kind === 'fill') {
    for (const p of op.pours) pour(g, p, rgb(op.color))
    return
  }
  g.lineCap = g.lineJoin = 'round'
  g.fillStyle = g.strokeStyle = op.color
  for (const flip of op.kind !== 'path' && op.mirror ? [false, true] : [false]) {
    const X = (x: number) => (flip ? N - x : x)
    g.beginPath()
    if (op.kind === 'pen') {
      const outline = getStroke(
        op.points.map(([x, y]) => [X(x), y]),
        { size: op.size, thinning: 0.52, smoothing: 0.6, streamline: 0.42, last: true },
      )
      for (const [x, y] of outline) g.lineTo(x, y)
      g.fill()
      continue
    }
    g.lineWidth = op.size
    if (op.kind === 'path') {
      for (const [x, y] of op.points) g.lineTo(x, y)
      if (op.close) g.closePath()
    } else {
      const ax = X(op.a[0]),
        bx = X(op.b[0]),
        ay = op.a[1],
        by = op.b[1]
      if (op.shape === 'line') {
        g.moveTo(ax, ay)
        g.lineTo(bx, by)
      } else if (op.shape === 'rect') g.rect(Math.min(ax, bx), Math.min(ay, by), Math.abs(bx - ax), Math.abs(by - ay))
      else g.ellipse((ax + bx) / 2, (ay + by) / 2, Math.abs(bx - ax) / 2, Math.abs(by - ay) / 2, 0, 0, 7)
    }
    g.stroke()
  }
}

/** Moves each pixel from the old colour towards the new one by its share in the mask (255 = all the way). */
function blend(d: Uint8ClampedArray, w: number, x0: number, y0: number, { mask, from, box }: Pour, to: number[]) {
  const r = to[0] - from[0],
    gr = to[1] - from[1],
    b = to[2] - from[2]
  for (let y = box[1]; y <= box[3]; y++)
    for (let x = box[0], i = y * N + x, j = 4 * ((y - y0) * w + x - x0); x <= box[2]; x++, i++, j += 4) {
      const m = mask[i]
      if (!m) continue
      const k = m / 255
      d[j] += r * k
      d[j + 1] += gr * k
      d[j + 2] += b * k
    }
}
/** Lays a remembered fill over the page again (undo and redo replay the page). */
function pour(g: CanvasRenderingContext2D, p: Pour, to: number[]) {
  const [x0, y0, x1, y1] = p.box,
    w = x1 - x0 + 1
  const im = g.getImageData(x0, y0, w, y1 - y0 + 1)
  blend(im.data, w, x0, y0, p, to)
  g.putImageData(im, x0, y0)
}

/**
 * Fill bucket. Finds the area of one colour around the point without leaking through gaps of about 6 px,
 * paints it, and returns how much of the fill each pixel took. Soft stroke edges take a part share, so no
 * pale ring is left beside the strokes.
 */
function bucket(g: CanvasRenderingContext2D, px: number, py: number, to: number[]): Pour | null {
  const sx = Math.min(N - 1, Math.max(0, Math.round(px))),
    sy = Math.min(N - 1, Math.max(0, Math.round(py)))
  const im = g.getImageData(0, 0, N, N),
    d = im.data,
    seed = sy * N + sx,
    S = N * N
  const from = [d[4 * seed], d[4 * seed + 1], d[4 * seed + 2]]
  if (Math.max(Math.abs(to[0] - from[0]), Math.abs(to[1] - from[1]), Math.abs(to[2] - from[2])) < 10) return null
  // how far each pixel is from the colour under the pointer; pixels far from it are walls, kept as one bit each
  // (a row is 16 words of 32 bits, so pixel i is bit i & 31 of word i >> 5)
  const TOL = 44
  const far = new Uint8Array(S),
    raw = new Uint32Array(S >> 5),
    wide = new Uint32Array(S >> 5),
    thick = new Uint32Array(S >> 5),
    reach = new Uint8Array(S)
  for (let i = 0, j = 0; i < S; i++, j += 4) {
    const f = Math.max(Math.abs(d[j] - from[0]), Math.abs(d[j + 1] - from[1]), Math.abs(d[j + 2] - from[2]))
    far[i] = f
    if (f > TOL) raw[i >> 5] |= 1 << (i & 31)
  }
  let stack = new Int32Array(S),
    rim = new Int32Array(S)
  let grow = -1,
    rims = 0,
    x0 = sx,
    x1 = sx,
    y0 = sy,
    y1 = sy
  for (const r of [3, 1, 0]) {
    // walls grown by r close gaps up to 2r wide; if the pointer sits in a narrow spot, try with thinner walls
    let wall = raw
    if (r) {
      for (let y = 0; y < N; y++)
        for (let k = 0; k < 16; k++) {
          const o = y * 16 + k,
            w = raw[o],
            before = k ? raw[o - 1] : 0,
            after = k < 15 ? raw[o + 1] : 0
          let v = w
          for (let s = 1; s <= r; s++) v |= (w << s) | (before >>> (32 - s)) | (w >>> s) | (after << (32 - s))
          wide[o] = v
        }
      for (let y = 0; y < N; y++)
        for (let k = 0; k < 16; k++) {
          let v = 0
          for (let u = Math.max(0, y - r), e = Math.min(N - 1, y + r); u <= e; u++) v |= wide[u * 16 + k]
          thick[y * 16 + k] = v
        }
      wall = thick
    }
    if ((wall[seed >> 5] >>> (seed & 31)) & 1) continue
    reach.fill(0)
    let sp = 0,
      count = 0
    rims = 0
    x0 = x1 = sx
    y0 = y1 = sy
    stack[sp++] = seed
    reach[seed] = 1
    while (sp) {
      const i = stack[--sp],
        x = i & (N - 1),
        y = i >> 9
      count++
      if (x < x0) x0 = x
      else if (x > x1) x1 = x
      if (y < y0) y0 = y
      else if (y > y1) y1 = y
      // a neighbour of the old colour behind a grown wall: the fill must come back up to the stroke there
      let shy = false
      for (let side = 0; side < 4; side++) {
        if (side === 0 ? x === 0 : side === 1 ? x === N - 1 : side === 2 ? y === 0 : y === N - 1) continue
        const n = side === 0 ? i - 1 : side === 1 ? i + 1 : side === 2 ? i - N : i + N
        if (reach[n]) continue
        if (!((wall[n >> 5] >>> (n & 31)) & 1)) {
          reach[n] = 1
          stack[sp++] = n
        } else if (far[n] <= TOL) shy = true
      }
      if (shy) rim[rims++] = i
    }
    if (count < 40 && r) continue
    grow = r ? r + 2 : 0
    break
  }
  if (grow < 0) return null
  // back up to the strokes: spread from the rim through pixels of the old colour only, one ring at a time
  for (let step = 0; step < grow && rims; step++) {
    let next = 0
    for (let k = 0; k < rims; k++) {
      const i = rim[k],
        x = i & (N - 1),
        y = i >> 9
      for (let v = -1; v <= 1; v++)
        for (let u = -1; u <= 1; u++) {
          const nx = x + u,
            ny = y + v,
            n = ny * N + nx
          if (nx < 0 || ny < 0 || nx >= N || ny >= N || reach[n] || far[n] > TOL) continue
          reach[n] = 1
          stack[next++] = n
          if (nx < x0) x0 = nx
          else if (nx > x1) x1 = nx
          if (ny < y0) y0 = ny
          else if (ny > y1) y1 = ny
        }
    }
    const swap = rim
    rim = stack
    stack = swap
    rims = next
  }
  x0 = Math.max(2, x0 - 3)
  y0 = Math.max(2, y0 - 3)
  x1 = Math.min(N - 3, x1 + 3)
  y1 = Math.min(N - 3, y1 + 3)
  const mask = new Uint8Array(S)
  for (let y = y0; y <= y1; y++)
    for (let x = x0, i = y * N + x0; x <= x1; x++, i++) {
      if (reach[i]) {
        mask[i] = 255
        continue
      }
      if (!(reach[i - 1] || reach[i + 1] || reach[i - N] || reach[i + N] || reach[i - 2] || reach[i + 2] || reach[i - 2 * N] || reach[i + 2 * N] || reach[i - N - 1] || reach[i - N + 1] || reach[i + N - 1] || reach[i + N + 1]))
        continue
      if (far[i] <= TOL) {
        // a stray pixel of the old colour boxed in by stroke edges is filled; one that opens onto more of the
        // old colour belongs to another area and is left alone
        const open = (n: number) => far[n] <= TOL && !reach[n]
        if (!open(i - 1) && !open(i + 1) && !open(i - N) && !open(i + N)) mask[i] = 255
        continue
      }
      // soft edge: the pixel is part stroke, part old colour; the old part takes the fill
      let peak = far[i]
      for (let v = -2; v <= 2; v++) for (let u = -2; u <= 2; u++) if (far[i + v * N + u] > peak) peak = far[i + v * N + u]
      const share = 1 - far[i] / peak
      if (share > 0.02) mask[i] = Math.round(255 * share)
    }
  const p = { mask, from, box: [x0, y0, x1, y1] }
  blend(d, N, 0, 0, p, to)
  g.putImageData(im, 0, 0, x0, y0, x1 - x0 + 1, y1 - y0 + 1)
  return p
}

// ---------------------------------------------------------------- ideas to trace

type Idea = { name: string; lines: { points: number[][]; close?: boolean; detail?: boolean }[]; fills: number[][] }
const oval = (cx: number, cy: number, rx: number, ry: number, n = 30) =>
  Array.from({ length: n }, (_, i) => [cx + rx * Math.cos((i / n) * Math.PI * 2), cy + ry * Math.sin((i / n) * Math.PI * 2)])
const flipped = (pts: number[][]) => pts.map(([x, y]) => [N - x, y])
const ideas: Idea[] = [
  {
    name: 'Camel',
    lines: [
      { points: [[100, 300], [104, 236], [165, 168], [215, 226], [265, 162], [322, 236], [366, 150], [398, 118], [446, 126], [452, 150], [412, 162], [388, 188], [376, 262], [372, 310]], close: true },
      { points: [[112, 302], [108, 432], [134, 432], [138, 306]] },
      { points: [[160, 306], [160, 432], [186, 432], [188, 308]] },
      { points: [[292, 308], [292, 432], [318, 432], [320, 308]] },
      { points: [[342, 308], [346, 432], [372, 432], [370, 300]] },
      { points: [[102, 250], [78, 296], [84, 330]] },
      { points: oval(424, 136, 4, 4, 10), close: true, detail: true },
    ],
    fills: [[220, 270]],
  },
  {
    name: 'Penguin',
    lines: [
      { points: oval(256, 268, 108, 172), close: true },
      { points: oval(256, 300, 66, 118), close: true },
      { points: [[240, 196], [256, 222], [272, 196]], close: true },
      { points: [[152, 240], [104, 330], [142, 348], [162, 310]] },
      { points: flipped([[152, 240], [104, 330], [142, 348], [162, 310]]) },
      { points: [[206, 432], [178, 466], [242, 466], [236, 438]], close: true },
      { points: flipped([[206, 432], [178, 466], [242, 466], [236, 438]]), close: true },
      { points: oval(226, 166, 6, 6, 10), close: true, detail: true },
      { points: oval(286, 166, 6, 6, 10), close: true, detail: true },
    ],
    fills: [[256, 120], [256, 320]],
  },
  {
    name: 'Car',
    lines: [
      { points: [[66, 330], [66, 262], [150, 250], [190, 180], [322, 178], [368, 250], [442, 262], [450, 330]], close: true },
      { points: oval(160, 336, 44, 44), close: true, detail: true },
      { points: oval(362, 336, 44, 44), close: true, detail: true },
      { points: oval(160, 336, 15, 15, 14), close: true, detail: true },
      { points: oval(362, 336, 15, 15, 14), close: true, detail: true },
      { points: [[206, 246], [222, 198], [262, 196], [262, 246]], close: true },
      { points: [[282, 246], [282, 196], [312, 197], [338, 246]], close: true },
    ],
    fills: [[110, 290], [240, 226], [300, 226]],
  },
  {
    name: 'Snake',
    lines: [
      {
        points: (() => {
          const top: number[][] = [],
            under: number[][] = []
          for (let i = 0; i <= 40; i++) {
            const t = i / 40,
              x = 60 + 370 * t,
              y = 270 + 78 * Math.sin(t * Math.PI * 2.6),
              w = 9 + 20 * Math.sin(Math.min(1, t * 1.25) * Math.PI * 0.5) + (t > 0.9 ? 60 * (t - 0.9) : 0)
            const slope = Math.atan2(78 * Math.PI * 2.6 * Math.cos(t * Math.PI * 2.6), 370)
            top.push([x + w * Math.sin(slope), y - w * Math.cos(slope)])
            under.push([x - w * Math.sin(slope), y + w * Math.cos(slope)])
          }
          return [...top, [458, 348], ...under.reverse()]
        })(),
        close: true,
      },
      { points: [[460, 348], [486, 344], [500, 332]], detail: true },
      { points: [[486, 344], [502, 354]], detail: true },
      { points: oval(424, 334, 5, 5, 10), close: true, detail: true },
    ],
    fills: [[245, 207]],
  },
  {
    name: 'Spider',
    lines: [
      { points: oval(256, 306, 96, 82), close: true },
      { points: oval(256, 196, 50, 44), close: true },
      ...[
        [[172, 268], [112, 212], [66, 250]],
        [[162, 298], [88, 282], [50, 336]],
        [[166, 326], [94, 350], [66, 416]],
        [[190, 362], [134, 406], [124, 462]],
      ].flatMap((leg) => [{ points: leg }, { points: flipped(leg) }]),
      { points: oval(238, 188, 7, 7, 10), close: true, detail: true },
      { points: oval(274, 188, 7, 7, 10), close: true, detail: true },
    ],
    fills: [[256, 320], [256, 212]],
  },
  {
    name: 'Dinosaur',
    lines: [
      { points: [[36, 332], [118, 292], [198, 238], [290, 232], [332, 246], [392, 122], [420, 94], [470, 104], [474, 128], [426, 140], [402, 164], [376, 276], [342, 322], [150, 332], [90, 346]], close: true },
      { points: [[172, 328], [166, 434], [206, 434], [208, 330]] },
      { points: [[300, 324], [300, 434], [340, 434], [340, 320]] },
      { points: [[210, 236], [226, 208], [246, 234], [264, 206], [284, 232]], detail: true },
      { points: oval(448, 112, 4, 4, 10), close: true, detail: true },
    ],
    fills: [[250, 285]],
  },
]
function sketch(g: CanvasRenderingContext2D, idea: Idea, scale: number) {
  g.clearRect(0, 0, N * scale, N * scale)
  g.lineCap = g.lineJoin = 'round'
  g.strokeStyle = '#233b43'
  g.lineWidth = scale < 1 ? 1.6 : 5
  if (scale === 1) g.setLineDash([2, 12])
  for (const l of idea.lines) {
    g.beginPath()
    for (const [x, y] of l.points) g.lineTo(x * scale, y * scale)
    if (l.close) g.closePath()
    g.stroke()
  }
}
function Thumb({ idea }: { idea: Idea }) {
  const ref = useRef<HTMLCanvasElement>(null!)
  useEffect(() => sketch(ref.current.getContext('2d')!, idea, 64 / N), [idea])
  return <canvas ref={ref} width="64" height="64" />
}

/** Desert and snow are pictures in draw.css. The other worlds use the painter of the training camp. */
function Behind({ course }: { course: Course }) {
  const land = setting(course)
  return land === 'jungle' || land === 'candy' ? <World land={land}/> : null
}
export function Riddle({
  course,
  go,
  shuffle,
}: {
  course: Course
  go: () => void
  shuffle: (what: 'riddle' | 'terrain' | 'today') => void
}) {
  useEffect(() => { void sound('close') }, [course])
  return <section className="ink-stage riddle" data-course={setting(course)}>
    <Behind course={course}/>
    <div className="ink-ticket">
      <div className="ink-note" key={course.text} aria-live="polite">
        {course.day ? <p className="ink-today">Today’s race, the same for everybody</p> :
          <button className="ink-today" onClick={() => shuffle('today')}>Today’s race</button>}
        <h1>{clue(course)}</h1>
        <Terrain course={course}/>
      </div>
      <div className="ink-shuffle">
        <button onClick={() => shuffle('riddle')}><Icon d={icon.shuffle}/>Shuffle riddle</button>
        <button onClick={() => shuffle('terrain')}><Icon d={icon.shuffle}/>Shuffle terrain</button>
      </div>
      <button className="ink-gold" onClick={go}>Start drawing <Icon d={tools[0][3]}/></button>
    </div>
  </section>
}

type Board = { base: HTMLCanvasElement; ops: Op[]; undone: Op[][]; live: Op | null; group: number; end: number }

type RoomClock = { end: number; now: () => number; faces: ReactNode; first: () => void }
export function Draw({ course, done, clock }: { course: Course; done: (a: Art) => void; clock?: RoomClock }) {
  const started = useRef(false)
  const ideaName = useRef<string>(undefined)
  function first() {
    if (!started.current) clock?.first()
    started.current = true
  }
  const reduced = useReducedMotion()
  const [leaving, lift] = useState<Art>()
  const drawer = useRef<HTMLDialogElement>(null!)
  const pendingFill = useRef<number[]>(null)
  const scratch = useRef(0)
  const canvas = useRef<HTMLCanvasElement>(null!),
    guide = useRef<HTMLCanvasElement>(null!),
    ring = useRef<HTMLDivElement>(null!)
  const store = useRef<Board>(null)
  if (!store.current) {
    const base = document.createElement('canvas')
    base.width = base.height = N
    draw(base.getContext('2d', { willReadFrequently: true })!, { kind: 'clear' })
    store.current = { base, ops: [], undone: [], live: null, group: 0, end: 0 }
  }
  const board = store.current
  const page = () => board.base.getContext('2d', { willReadFrequently: true })!
  const [tool, pick] = useState<Tool>('pen'),
    [color, select] = useState(crayons[0][1]),
    [size, width] = useState(sizes[1]),
    [mirror, reflect] = useState(false)
  const [left, set] = useState(() => clock ? Math.max(0, Math.ceil((clock.end - clock.now()) / 1000)) : 90),
    [message, alert] = useState(''),
    [tracing, trace] = useState(-1),
    [menu, open] = useState(false),
    [, refresh] = useState(0)

  const lastClear = () => {
    for (let i = board.ops.length - 1; i >= 0; i--) if (board.ops[i].kind === 'clear') return i
    return -1
  }
  /** The visible page: everything finished, plus the mark being made. */
  function show() {
    const g = canvas.current?.getContext('2d')
    if (!g) return
    g.drawImage(board.base, 0, 0)
    if (board.live) draw(g, board.live)
  }
  function replay() {
    const g = page()
    const from = lastClear()
    draw(g, { kind: 'clear' })
    for (let i = from + 1; i < board.ops.length; i++) draw(g, board.ops[i])
    show()
    refresh((n) => n + 1)
  }
  function commit(op: Op, drawn = false) {
    if (!drawn) draw(page(), op)
    board.ops.push(op)
    board.undone.length = 0
    show()
    refresh((n) => n + 1)
  }
  function undo() {
    const last = board.ops.pop()
    if (!last) return
    const chunk = [last]
    while (last.group && board.ops.at(-1)?.group === last.group) chunk.unshift(board.ops.pop()!)
    board.undone.push(chunk)
    replay()
  }
  function redo() {
    const chunk = board.undone.pop()
    if (!chunk) return
    board.ops.push(...chunk)
    replay()
  }
  const cleared = board.ops.at(-1)?.kind === 'clear'
  function clear() {
    ideaName.current = undefined
    if (cleared) undo()
    else if (board.ops.length) commit({ kind: 'clear' })
  }
  /** Fills at a point (and at its mirror image); true when something changed. */
  function fill(x: number, y: number, hex: string, both: boolean, group?: number) {
    const g = page(),
      to = rgb(hex),
      pours: Pour[] = []
    const t = performance.now()
    for (const at of both ? [x, N - x] : [x]) {
      const p = bucket(g, at, y, to)
      if (p) pours.push(p)
    }
    if (canvas.current) canvas.current.dataset.fillMs = (performance.now() - t).toFixed(1)
    if (pours.length) commit({ kind: 'fill', color: hex, pours, group }, true)
    return pours.length > 0
  }
  function inked() {
    const d = page().getImageData(0, 0, N, N).data
    for (let i = 0; i < d.length; i += 4) if (d[i] < 243 || d[i + 1] < 243 || d[i + 2] < 243) return true
    return false
  }
  function submit(expired = false) {
    if (leaving) return true
    if (board.live) {
      const op = board.live
      board.live = null
      commit(op)
    }
    const blank = !inked()
    if (blank && !(clock && expired)) {
      alert('Even a little squiggle can race!')
      return false
    }
    const from = lastClear()
    const used = board.ops.slice(from + 1).flatMap((o) => (o.kind === 'clear' || (o.kind === 'pen' && o.erase) ? [] : [o.color]))
    const art = { doodle: board.base.toDataURL('image/png'), colors: [...new Set(used.length ? used : [crayons[0][1]])],
      strokes: blank ? [] : strokes(board.ops.slice(from + 1)), idea: ideaName.current }
    drawer.current.close()
    if (expired || reduced || (clock && clock.end - clock.now() < 500)) done(art)
    else lift(art)
    return true
  }
  /** Draws one of the ideas for the player, in random colours, as a single step that Undo takes back. */
  function surprise() {
    first()
    const idea = ideas[Math.floor(Math.random() * ideas.length)],
      group = ++board.group
    const bright = crayons.slice(1, 16).map((c) => c[1])
    const any = () => bright.splice(Math.floor(Math.random() * bright.length), 1)[0]
    const body = any()
    ideaName.current = idea.name
    if (board.ops.length && !cleared) commit({ kind: 'clear', group })
    for (const l of idea.lines)
      commit({ kind: 'path', color: l.detail ? crayons[0][1] : body, size: l.detail ? 7 : 9, points: l.points, close: !!l.close, group })
    for (const [x, y] of idea.fills) fill(x, y, any(), false, group)
    trace(-1)
    drawer.current.close()
    paper.centre(true)
    alert('')
    effect('scratch')
  }

  useEffect(() => {
    if (leaving) {
      sound('close')
      const next = setTimeout(() => done(leaving), 330)
      return () => clearTimeout(next)
    }
    show()
    board.end = clock?.end ?? Date.now() + 90000
    void loadClips('draw')
    // run the fill once on a spare page while the player is still looking, so the first real fill is quick
    const warm = setTimeout(() => {
      const spare = document.createElement('canvas')
      spare.width = spare.height = N
      const g = spare.getContext('2d', { willReadFrequently: true })!
      draw(g, { kind: 'clear' })
      draw(g, { kind: 'shape', shape: 'circle', color: crayons[0][1], size: 10, a: [60, 60], b: [450, 450], mirror: false })
      bucket(g, 256, 256, [1, 2, 3])
      bucket(g, 10, 10, [1, 2, 3])
    }, 400)
    let previous = 180
    const timer = setInterval(() => {
      const halves = Math.max(0, Math.ceil((board.end - (clock?.now() ?? Date.now())) / 500))
      if (halves === previous) return
      const n = Math.ceil(halves / 2)
      if (halves < previous && n > 0) {
        if (previous > 60 && n <= 30 && n > 10) cue('thirty')
        if (previous > 20 && n <= 10) cue('ten')
        if (n <= 10 && (n <= 3 || Math.ceil(previous / 2) !== n)) cue('tick')
      }
      previous = halves
      set(n)
      if (!n) {
        if (submit(true)) {
          clearInterval(timer)
          cue('time')
        } else {
          board.end = Date.now() + 30000
          set(30)
        }
      }
    }, 75)
    return () => {
      clearInterval(timer)
      clearTimeout(warm)
    }
  }, [leaving, clock?.end])
  useEffect(() => {
    const g = guide.current?.getContext('2d')
    if (!g) return
    if (tracing < 0) g.clearRect(0, 0, N, N)
    else sketch(g, ideas[tracing], 1)
  }, [tracing])

  // keys: P B E L C R pick a tool, [ and ] change the size, Ctrl+Z and Ctrl+Y undo and redo
  const keys = useRef<(e: KeyboardEvent) => void>(null)
  keys.current = (e) => {
    if (leaving || (e.target as HTMLElement).closest?.('input, textarea')) return
    const k = e.key.toLowerCase()
    if (e.ctrlKey || e.metaKey) {
      if (k === 'z' && !e.shiftKey) undo()
      else if (k === 'y' || (k === 'z' && e.shiftKey)) redo()
      else return
      e.preventDefault()
      return
    }
    if (e.altKey) return
    const t = tools.find((q) => q[2].toLowerCase() === k)
    if (t) pick(t[0])
    else if (k === '[') width((s) => sizes[Math.max(0, sizes.indexOf(s) - 1)])
    else if (k === ']') width((s) => sizes[Math.min(sizes.length - 1, sizes.indexOf(s) + 1)])
  }
  useEffect(() => {
    const key = (e: KeyboardEvent) => keys.current?.(e)
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])

  const at = (e: { clientX: number; clientY: number }) => {
    const rect = canvas.current.getBoundingClientRect()
    return [((e.clientX - rect.x) * N) / rect.width, ((e.clientY - rect.y) * N) / rect.height]
  }
  /** The round preview of the pen at the pointer. */
  function hover(e: PointerEvent<HTMLDivElement>, on = true) {
    const r = ring.current,
      rect = e.currentTarget.getBoundingClientRect()
    if (!r) return
    r.style.display = on && e.pointerType !== 'touch' && tool !== 'fill' ? 'block' : 'none'
    r.style.left = `${e.clientX - rect.x}px`
    r.style.top = `${e.clientY - rect.y}px`
    r.style.width = r.style.height = `${Math.max(4, (size * canvas.current.getBoundingClientRect().width) / N)}px`
  }
  function down(e: PointerEvent<HTMLDivElement>) {
    const [x, y] = at(e)
    if (x < 0 || x > N || y < 0 || y > N) return
    alert('')
    if (tool === 'fill') {
      pendingFill.current = [x, y]
      return
    }
    board.live =
      tool === 'pen' || tool === 'eraser'
        ? { kind: 'pen', color: tool === 'eraser' ? '#ffffff' : color, size, points: [[x, y]], mirror, erase: tool === 'eraser' }
        : { kind: 'shape', shape: tool, color, size, a: [x, y], b: [x, y], mirror }
    hover(e)
    show()
  }
  function move(e: PointerEvent<HTMLDivElement>, drawing: boolean) {
    const op = board.live
    if (!op) return
    if (drawing && (op.kind !== 'pen' || !op.erase)) first()
    if (op.kind === 'pen') {
      const samples = e.nativeEvent.getCoalescedEvents?.()
      if (samples?.length) for (const sample of samples) op.points.push(at(sample))
      else op.points.push(at(e))
      if (drawing && !op.erase && e.timeStamp - scratch.current > 115) {
        effect('scratch')
        scratch.current = e.timeStamp
      }
    } else if (op.kind === 'shape') {
      let [x, y] = at(e)
      if (e.shiftKey) {
        // Shift keeps a line on the nearest 45 degrees, and makes the circle round and the rectangle square
        const dx = x - op.a[0],
          dy = y - op.a[1]
        if (op.shape === 'line') {
          const turn = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4),
            length = Math.hypot(dx, dy)
          x = op.a[0] + length * Math.cos(turn)
          y = op.a[1] + length * Math.sin(turn)
        } else {
          const side = Math.max(Math.abs(dx), Math.abs(dy))
          x = op.a[0] + (dx < 0 ? -side : side)
          y = op.a[1] + (dy < 0 ? -side : side)
        }
      }
      op.b = [x, y]
    }
    show()
  }
  function up(cancelled: boolean) {
    const pour = pendingFill.current
    pendingFill.current = null
    if (pour && !cancelled && fill(pour[0],pour[1],color,mirror)) first()
    const op = board.live
    board.live = null
    if (op) {
      if (op.kind !== 'pen' || !op.erase) first()
      commit(op)
    }
  }

  const paper = usePaper({
    start: down, move, end: up, undo, hasMarks: () => board.ops.length > 0 || !!board.live,
    discard() {
      pendingFill.current = null
      board.live = null
      show()
    },
  })
  const press = (label: string, on: boolean, act: () => void, body: ReactNode, key = '') => (
    <button key={label} type="button" aria-label={label} title={key ? `${label} (${key})` : label} aria-pressed={on} onClick={act}>
      {body}
    </button>
  )
  function choose(c: string) {
    select(c)
    if (tool === 'eraser') pick('pen')
    drawer.current.close()
  }
  const swatch = ([name,c]: [string,string]) =>
    press(name, color === c, () => choose(c), <i style={{ backgroundColor:c }}/>)
  const key = ([id,label,shortcut,d]: typeof tools[number]) =>
    press(label, tool === id, () => { pick(id); drawer.current.close() }, <Icon d={d}/>, shortcut)
  const shape = tools.slice(3).find(([id]) => id === tool)
  const extra = !crayons.slice(0,6).some(([,c]) => color === c)
  const more = () => { open(false); drawer.current.showModal() }
  return <section className="ink-stage board" data-course={setting(course)} inert={!!leaving}>
    <Behind course={course}/>
    <header className="ink-head">
      <h1>Draw your racer</h1>
      <p>{clue(course)}</p>
      <Terrain course={course}/>
      <div className="board-clock">
        <strong role="timer" key={left} className={left <= 10 ? 'urgent' : ''}>
          <Icon d={icon.clock}/>{left}s
        </strong>
        {!clock && <button aria-label="Add 30 seconds" onClick={() => {
          stopCues()
          board.end = Math.min(board.end + 30000, Date.now() + 300000)
          set(Math.ceil((board.end - Date.now()) / 1000))
        }}>+30 s</button>}
      </div>
      {clock?.faces}
    </header>
    <div className="board-sheet" ref={paper.sheet} {...paper.handlers}
      onPointerMove={e => { hover(e); paper.handlers.onPointerMove(e) }}
      onPointerLeave={e => hover(e,false)} onContextMenu={e => e.preventDefault()}>
      <div className="ink-layer" ref={paper.layer}>
        <canvas width={N} height={N} ref={canvas} data-tool={tool} aria-label="Drawing paper"/>
        <canvas className="board-guide" width={N} height={N} ref={guide} aria-hidden/>
      </div>
      <div className="board-ring" ref={ring}/>
      <b role="alert">{message}</b>
    </div>
    <div className="ink-tray">
      <div className="ink-colours" role="group" aria-label="Colours">
        {crayons.slice(0,6).map(swatch)}
        <button aria-label="More colours" aria-haspopup="dialog" onClick={more} aria-pressed={extra}>
          <i className={extra ? '' : 'ink-rainbow'} style={{ backgroundColor:color }}/>
        </button>
      </div>
      <div className="ink-tools" role="group" aria-label="Drawing tools">
        {tools.slice(0,3).map(key)}
        <button aria-label="Undo" title="Undo (Ctrl+Z)" disabled={!board.ops.length} onClick={undo}>
          <Icon d={icon.undo}/>
        </button>
        <button aria-label="More" aria-haspopup="dialog" onClick={more}
          className="ink-more" aria-pressed={!!shape || mirror || tracing>=0}>
          <Icon d={shape?.[3] ?? (mirror ? icon.mirror : icon.more)}/>
          More
        </button>
      </div>
      <button className="ink-gold" onClick={() => submit()}>Done <Icon d={icon.check}/></button>
    </div>
    <dialog ref={drawer} className="ink-drawer" aria-label="More tools"
      onClick={e => { if (e.target === drawer.current) drawer.current.close() }}>
      <div className="ink-content">
        <header>
          {menu ? <button onClick={() => open(false)}>Back</button> : <strong>More tools</strong>}
          <button aria-label="Close" onClick={() => drawer.current.close()}><Icon d={icon.close}/></button>
        </header>
        {menu ? <div className="ink-ideas">
          <p>Trace a racer. The dots stay behind.</p>
          {ideas.map((idea,i) => press(idea.name,tracing === i,() => {
            ideaName.current = tracing === i ? undefined : idea.name
            trace(tracing === i ? -1 : i)
            paper.centre(tracing !== i)
            drawer.current.close()
          },<><Thumb idea={idea}/>{idea.name}</>))}
        </div> : <>
          <div className="ink-box">
            <div className="ink-colours" role="group" aria-label="Extra colours">
              {crayons.slice(6).map(swatch)}
            </div>
            <label className="ink-custom">
              <i className="ink-rainbow"/>Any colour
              <input type="color" value={color} onChange={e => choose(e.target.value)}/>
            </label>
            <div className="ink-sizes" role="group" aria-label="Pen size">
              {sizes.map((n,i) => press(`Size ${i+1}`,size === n,() => width(n),
                <i style={{ width: 5+n*.72, background: tool === 'eraser' ? '#fff' : color }}/>))}
            </div>
          </div>
          <div className="ink-box">
            <div className="ink-shapes">
              {tools.slice(3).map(key)}
              {press('Mirror',mirror,() => reflect(!mirror),<Icon d={icon.mirror}/>)}
              <button aria-label="Redo" title="Redo (Ctrl+Y)" disabled={!board.undone.length} onClick={redo}>
                <Icon d={icon.redo}/>
              </button>
            </div>
            <div className="ink-actions">
              <button aria-pressed={tracing >= 0} onClick={() => open(true)}>Ideas</button>
              <button onClick={surprise}>Surprise me</button>
              <button disabled={!board.ops.length} onClick={clear}>{cleared ? 'Undo clear' : 'Clear'}</button>
              <button onClick={() => { paper.centre(true); drawer.current.close() }}>Fit paper</button>
            </div>
            <p>Pinch to zoom. Tap with two fingers to undo.</p>
          </div>
        </>}
      </div>
    </dialog>
    {leaving && <img className="ink-flight" src={leaving.doodle} alt="Your racer"/>}
  </section>
}
