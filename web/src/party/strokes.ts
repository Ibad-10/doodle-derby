import type { Stroke } from '../../../shared/protocol'

export type Pour = { mask: Uint8Array; from: number[]; box: number[] }
export type Op = { group?: number } & (
  | { kind: 'pen'; color: string; size: number; points: number[][]; mirror: boolean; erase: boolean }
  | { kind: 'shape'; shape: 'line' | 'circle' | 'rect'; color: string; size: number; a: number[]; b: number[]; mirror: boolean }
  | { kind: 'path'; color: string; size: number; points: number[][]; close: boolean }
  | { kind: 'fill'; color: string; pours: Pour[] }
  | { kind: 'clear' }
)

function outline(op: Extract<Op, { kind: 'shape' }>) {
  const { a, b } = op
  if (op.shape === 'line') return [a, b]
  if (op.shape === 'rect') return [a, [b[0], a[1]], b, [a[0], b[1]], a]
  return Array.from({ length: 41 }, (_, i) => {
    const t = i * Math.PI / 20
    return [(a[0] + b[0] + (b[0] - a[0]) * Math.cos(t)) / 2,
      (a[1] + b[1] + (b[1] - a[1]) * Math.sin(t)) / 2]
  })
}

const pixel = (n: number) => Math.min(512, Math.max(0, Math.round(n)))
export function strokes(ops: Op[]): Stroke[] {
  let out: Stroke[] = []
  for (const op of ops) {
    if (op.kind === 'clear') { out = []; continue }
    if (op.kind === 'fill') {
      // The wire format only has round pens. Approximate bucket fills with horizontal hatching.
      for (const { box: [left, top, right, bottom], mask } of op.pours) {
        const size = Math.max(1, Math.min(12, bottom - top + 1, right - left + 1))
        for (let y = top + (size >> 1); y <= bottom; y += size - 1 || 1) {
          for (let x = left; x <= right; x++) {
            if (mask[y * 512 + x] < 128) continue
            const start = x
            while (x < right && mask[y * 512 + x + 1] >= 128) x++
            const r = Math.floor(Math.min(size, x - start) / 2)
            out.push({ color: op.color, size: Math.min(size, x - start + 1), points: [start + r, y, x - r, y] })
          }
        }
      }
      continue
    }
    const path = op.kind === 'shape' ? outline(op) : op.points
    for (const flip of op.kind !== 'path' && op.mirror ? [false, true] : [false]) {
      const points = path.flatMap(([x, y]) => [pixel(flip ? 512 - x : x), pixel(y)])
      if ((op.kind === 'path' && op.close) || points.length === 2) points.push(points[0], points[1])
      out.push({ color: op.color, size: op.size, points })
    }
  }
  // Hex colours and integers are ASCII. Keep both ends even on very long drags.
  while (JSON.stringify(out).length > 30000) {
    if (out.some(s => s.points.length > 4)) {
      for (const s of out) s.points = s.points.filter((_, i, a) => i % 4 < 2 || i >= a.length - 2)
    } else out = out.filter((_, i) => i % 2 === 0)
  }
  return out
}
