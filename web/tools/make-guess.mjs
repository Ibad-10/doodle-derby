import { mkdir, writeFile } from 'node:fs/promises'

const words = [
  ['sun', 'easy'], ['ice cream', 'easy'], ['star', 'easy'], ['tree', 'easy'], ['flower', 'easy'],
  ['house', 'easy'], ['apple', 'easy'], ['banana', 'easy'], ['fish', 'easy'], ['bird', 'easy'],
  ['cat', 'easy'], ['dog', 'easy'], ['snake', 'easy'], ['car', 'easy'], ['duck', 'easy'],
  ['cow', 'medium'], ['pig', 'medium'], ['sheep', 'medium'], ['rabbit', 'medium'], ['snail', 'medium'],
  ['spider', 'medium'], ['crab', 'medium'], ['shark', 'medium'], ['bee', 'medium'], ['lion', 'medium'],
  ['owl', 'medium'], ['bus', 'medium'], ['truck', 'medium'], ['bicycle', 'medium'], ['airplane', 'medium'],
  ['train', 'medium'], ['boat', 'medium', 'sailboat'],
  ['horse', 'hard'], ['turtle', 'hard', 'sea turtle'], ['elephant', 'hard'], ['giraffe', 'hard'],
  ['octopus', 'hard'], ['camel', 'hard'], ['penguin', 'hard'], ['butterfly', 'hard'],
]
const perWord = 5
const ink = '#263544'
const reject = new Set([
  '5483823695396864', '4940836200513536', '4723206915096576', '5832543968428032',
  '6291961138905088', '6443847993262080', '5558144665124864', '5479862376595456',
  '6516959539625984', '5347369082159104', '4532931479470080', '5438746788888576',
  '5268063194710016', '4843760858955776', '6329830368870400', '5052864684621824',
  '5256450190344192', '6057525348663296', '5144371290701824', '4884350044733440',
  '5629402404618240', '4550569245016064', '5970745748357120', '5554386082201600',
  '4604336682303488', '4929613228670976', '5172605516513280', '6206031455584256',
  '6651984503373824',
])

function measure(row) {
  if (!row.recognized || reject.has(row.key_id)) return null
  const strokes = row.drawing
  if (!Array.isArray(strokes) || strokes.length < 1 || strokes.length > 16) return null
  let points = 0, minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity
  for (const stroke of strokes) {
    const [xs, ys] = stroke
    if (!Array.isArray(xs) || !Array.isArray(ys) || xs.length !== ys.length || !xs.length) return null
    points += xs.length
    for (let i = 0; i < xs.length; i++) {
      minX = Math.min(minX, xs[i])
      maxX = Math.max(maxX, xs[i])
      minY = Math.min(minY, ys[i])
      maxY = Math.max(maxY, ys[i])
    }
  }
  const width = maxX - minX, height = maxY - minY, side = Math.max(width, height)
  if (points < 14 || points > 220 || side < 65 || Math.min(width, height) < 8) return null
  const complexity = points + strokes.length * 8
  const balance = Math.min(width, height) / side
  const score = 240 - Math.abs(complexity - 112) + balance * 12 + Math.min(side, 256) / 256 * 18 - Math.max(0, strokes.length - 10) * 9
  return { row, score, points, strokes: strokes.length }
}

async function fetchRows(source) {
  const url = `https://storage.googleapis.com/quickdraw_dataset/full/simplified/${encodeURIComponent(source)}.ndjson`
  const res = await fetch(url, { headers: { Range: 'bytes=0-460799' } })
  if (!res.ok && res.status !== 206) throw new Error(`${source}: ${res.status}`)
  const lines = (await res.text()).split('\n')
  lines.pop()
  return lines.filter(Boolean).map((line) => JSON.parse(line))
}

function distance(point, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1]
  const length = dx * dx + dy * dy
  if (!length) return Math.hypot(point[0] - a[0], point[1] - a[1])
  const t = Math.max(0, Math.min(1, ((point[0] - a[0]) * dx + (point[1] - a[1]) * dy) / length))
  return Math.hypot(point[0] - (a[0] + t * dx), point[1] - (a[1] + t * dy))
}

function simplify(points, tolerance) {
  if (points.length <= 2) return points
  const keep = new Uint8Array(points.length)
  keep[0] = keep[points.length - 1] = 1
  const stack = [[0, points.length - 1]]
  while (stack.length) {
    const [first, last] = stack.pop()
    let furthest = 0, at = -1
    for (let i = first + 1; i < last; i++) {
      const d = distance(points[i], points[first], points[last])
      if (d > furthest) {
        furthest = d
        at = i
      }
    }
    if (furthest > tolerance && at > 0) {
      keep[at] = 1
      stack.push([first, at], [at, last])
    }
  }
  return points.filter((_, i) => keep[i])
}

function convert(row) {
  const raw = row.drawing.map(([xs, ys]) => xs.map((x, i) => [x, ys[i]])).filter((stroke) => stroke.length)
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity
  for (const stroke of raw)
    for (const [x, y] of stroke) {
      minX = Math.min(minX, x)
      maxX = Math.max(maxX, x)
      minY = Math.min(minY, y)
      maxY = Math.max(maxY, y)
    }
  const scale = 448 / Math.max(1, maxX - minX, maxY - minY)
  const ox = (512 - (maxX - minX) * scale) / 2 - minX * scale
  const oy = (512 - (maxY - minY) * scale) / 2 - minY * scale
  const strokes = []
  for (const stroke of raw) {
    let points = []
    for (const [x, y] of stroke) {
      const px = Math.max(0, Math.min(511, Math.round(x * scale + ox)))
      const py = Math.max(0, Math.min(511, Math.round(y * scale + oy)))
      const last = points.at(-1)
      if (!last || last[0] !== px || last[1] !== py) points.push([px, py])
    }
    let tolerance = 2.4
    let simple = simplify(points, tolerance)
    while (simple.length > 34 && tolerance < 7) {
      tolerance += 1.2
      simple = simplify(points, tolerance)
    }
    const flat = []
    for (const [x, y] of simple) flat.push(x, y)
    if (flat.length >= 2) strokes.push({ color: ink, size: 9, points: flat })
  }
  return strokes
}

const doodles = []
const seen = new Set()
for (const [answer, level, source = answer] of words) {
  const rows = await fetchRows(source)
  const candidates = rows.map(measure).filter(Boolean).sort((a, b) => b.score - a.score)
  let taken = 0
  for (const { row } of candidates) {
    if (taken >= perWord) break
    if (seen.has(row.key_id)) continue
    const strokes = convert(row)
    const points = strokes.reduce((sum, stroke) => sum + stroke.points.length / 2, 0)
    if (strokes.length && points >= 8 && points <= 170) {
      seen.add(row.key_id)
      doodles.push({ key: row.key_id, answer, level, strokes: strokes.map((s) => s.points) })
      taken++
    }
  }
  console.log(`${answer.padEnd(10)} ${taken}/${perWord} from ${rows.length} rows`)
  if (taken < perWord) throw new Error(`only ${taken} usable ${source} doodles`)
}

const fixture = {
  license: 'CC BY 4.0',
  credit: 'Google Quick, Draw! dataset',
  source: 'https://github.com/googlecreativelab/quickdraw-dataset',
  note: 'Difficulty levels are judgement calls for this game, not dataset labels.',
  doodles,
}
const json = JSON.stringify(fixture)
await mkdir(new URL('../public/fixtures', import.meta.url), { recursive: true })
await writeFile(new URL('../public/fixtures/guess.json', import.meta.url), json + '\n')
console.log(`wrote ${doodles.length} doodles, ${(Buffer.byteLength(json) / 1024).toFixed(1)} KiB`)
if (Buffer.byteLength(json) >= 400 * 1024) throw new Error('fixture is over 400 KB')
