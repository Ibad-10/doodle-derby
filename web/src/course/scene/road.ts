import * as T from 'three'
import type { Road } from '../course.js'
import { Clay, cream, gold, ink, paint, random, red, teal } from './clay'

const colors = { sand: '#ffbd67', mud: '#ba6945', snow: '#ebf8ff', ice: '#69cef7', grass: '#aad766', jelly: '#ff8d86' }
const runOut = 14

function roadPaint(r: Road) {
  const rand = random(715)
  return paint(512, 4096, c => {
    c.scale(512 / r.width, 4096 / (r.length + runOut * 2))
    c.translate(r.width / 2, runOut)
    const w = r.width / 2
    c.fillStyle = colors[r.surface(0)]
    c.fillRect(-w, -runOut, r.width, r.length + runOut * 2)
    for (const { from, to, world } of r.surfaces) {
      c.fillStyle = colors[world]
      c.fillRect(-w, from, r.width, to - from + .02)
      c.save()
      c.beginPath()
      c.rect(-w, from, r.width, to - from)
      c.clip()
      if (world === 'mud') {
        // Shared jittered corners keep the cracks joined.
        let last: number[][] = []
        for (let s = from - 1; s < to + 2; s += .87) {
          const row: number[][] = []
          for (let j = 0; j < 15; j++) {
            const x = j * .92 - 6 + rand() * .57, y = s + rand() * .57
            row.push([x, y])
            if (!last.length || !j) continue
            c.beginPath()
            c.moveTo(x, y)
            for (const [a, b] of [last[j], last[j - 1], row[j - 1]]) c.lineTo(a, b)
            c.closePath()
            c.lineWidth = .024 + rand() * .034
            c.strokeStyle = '#8d4839'
            c.stroke()
            c.fillStyle = `rgba(255,197,107,${rand() * .3})`
            c.fill()
          }
          last = row
        }
      }
      if (world === 'ice') {
        for (let i = 0; i < 135; i++) {
          const x = (rand() - .5) * r.width, y = from + rand() * (to - from + 4) - 4
          c.beginPath()
          c.moveTo(x, y)
          c.lineTo(x + rand() * 2 - 1, y + 1 + rand() * 5)
          c.strokeStyle = i % 4 ? '#eaffff96' : '#1389ce66'
          c.lineWidth = .015 + .045 * rand()
          c.stroke()
        }
      }
      c.restore()
    }
    for (let i = 0; i < r.length * 28; i++) {
      const s = rand() * (r.length + 20) - 10
      c.fillStyle = i % 3 ? '#ffffff42' : r.surface(s) === 'sand' ? '#be551a42' : '#3772af33'
      c.beginPath()
      c.ellipse((rand() - .5) * r.width, s, .02 + rand() * .044, .026 + rand() * .095, rand() * 3, 0, 2 * Math.PI)
      c.fill()
    }
    const edge = c.createLinearGradient(-w, 0, w, 0)
    for (const a of [0, .07, .93, 1]) edge.addColorStop(a, a === 0 || a === 1 ? '#59283570' : '#59283500')
    c.fillStyle = edge
    c.fillRect(-w, -runOut, r.width, r.length + runOut * 2)
    for (const { kind, s, side } of r.course.obstacles) {
      c.save()
      c.translate(side ?? 0, s)
      if (kind === 'beetle' || kind === 'geyser') {
        c.lineWidth = .26
        c.lineJoin = 'round'
        for (const y of [-3, -2.3]) {
          c.beginPath()
          c.moveTo(-1.12, y)
          c.lineTo(0, y + .5)
          c.lineTo(1.12, y)
          c.lineWidth = .46
          c.strokeStyle = '#006666'
          c.stroke()
          c.lineWidth = .26
          c.strokeStyle = cream
          c.stroke()
        }
      } else {
        const span = kind === 'snowball' ? 2.8 : kind === 'boots' ? 3 : w - .55
        c.fillStyle = '#52294425'
        c.fillRect(-span, -1.4, span * 2, 2.55)
        for (const y of [-1.65, 1.15]) {
          c.fillStyle = ink
          c.fillRect(-span, y, span * 2, .28)
          for (let x = -span + .1; x < span - .36; x += .62) {
            c.fillStyle = gold
            c.beginPath()
            c.moveTo(x, y)
            c.lineTo(x + .28, y)
            c.lineTo(x + .46, y + .28)
            c.lineTo(x + .18, y + .28)
            c.fill()
          }
        }
      }
      c.restore()
    }
    for (const s of [0, r.length]) for (let j = 0; j < 20; j++) for (let i = 0; i < 2; i++) {
      c.fillStyle = (i + j) % 2 ? ink : '#fffefa'
      c.fillRect(-w + j * r.width / 20, s - .45 + .45 * i, r.width / 20 + .012, .46)
    }
  })
}

export function deck(r: Road, snow: boolean, material: T.MeshPhongMaterial) {
  const w = r.width / 2, end = r.length + runOut
  const pos: number[] = [], uv: number[] = [], index: number[] = []
  const edges = new Clay()
  for (let s = -runOut; s <= end; s += .5) {
    const k = pos.length / 3
    for (const side of [-w, w]) {
      const p = r.at(s, side)
      pos.push(p.x, p.y, p.z)
      uv.push(.5 + side / r.width, 1 - (s + runOut) / (end + runOut))
    }
    if (s < end) index.push(k, k + 2, k + 1, k + 1, k + 2, k + 3)
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setIndex(index)
  geo.computeVertexNormals()
  material.map = roadPaint(r)
  const road = new T.Mesh(geo, material)
  road.receiveShadow = true
  const accent = snow ? red : teal
  for (const sign of [-1, 1]) {
    // Continuous half-round piping. Join each pair of cross-sections even on tight turns.
    for (let s = -runOut; s < end; s += 2) {
      const color = new T.Color(s % 4 ? accent : cream)
      for (const t of [s, s + 1, s + 2]) for (let i = 0; i <= 4; i++) {
        const p = r.at(t, sign * w)
        const angle = i * Math.PI / 4, a = Math.cos(angle), b = Math.sin(angle)
        const dx = -a * Math.sin(p.yaw), dy = a * Math.cos(p.yaw)
        const k = edges.positions.length / 3
        edges.positions.push(p.x + .175 * dx, p.y + .175 * dy, p.z + .16 * b)
        edges.normals.push(dx, dy, b)
        edges.colors.push(color.r, color.g, color.b)
        if (i < 4 && t < s + 2) edges.indices.push(k, k + 1, k + 5, k + 1, k + 6, k + 5)
      }
    }
    for (let s = 4; s < r.length - 2; s += 7) {
      edges.at(r, s, sign * (w + .1))
      edges.tube(ink, [0, 0, .78], .046, .04, 1.75, undefined, 6)
      edges.ball(gold, [0, 0, 1.68], [.084, .084, .09], undefined, 4)
      edges.box(accent, [0, sign * .31, 1.26], [.055, .65, .74])
      for (const d of [-1, 1])
        edges.box(cream, [-.034, sign * .31 + d * .105, 1.29], [.025, .31, .08], 0, [-d * .65, 0, 0])
    }
  }
  return { road, edges: edges.geometry() }
}
