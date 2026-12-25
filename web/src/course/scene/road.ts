import * as T from 'three'
import { area, type Road } from '../course.js'
import { Clay, cream, gold, ink, paint, random, red, teal } from './clay'
import { busy, flagSites } from './place'

const colors = { sand: '#ffbd67', mud: '#ba6945', snow: '#ebf8ff', ice: '#69cef7', grass: '#aad766', jelly: '#ff8d86' }
const runOut = 14

function roadPaint(r: Road) {
  const rand = random(715)
  // Fold the long strip into four columns without losing detail along the road.
  return paint(1024, 1024, atlas => {
    const strip = document.createElement('canvas')
    strip.width = 256
    strip.height = 4096
    const c = strip.getContext('2d')!
    c.scale(256 / r.width, 4096 / (r.length + runOut * 2))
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
    for (const o of r.obstacles) {
      const { kind, s, side } = o
      const [from, to] = area(o)
      const launch = o.parts[0].role === 'launch'
      c.save()
      c.translate(side ?? 0, s)
      function arrow(x: number, y: number, angle: number) {
        c.save()
        c.translate(x, y)
        c.rotate(angle)
        c.lineJoin = 'round'
        c.beginPath()
        c.moveTo(-.46, -.22)
        c.lineTo(0, .22)
        c.lineTo(.46, -.22)
        for (const width of [.4, .2]) {
          c.lineWidth = width
          c.strokeStyle = width === .4 ? ink : launch ? cream : gold
          c.stroke()
        }
        c.restore()
      }
      function mark(x: number, y: number, span: number, length: number) {
        c.fillStyle = launch ? '#179741b0' : '#52294426'
        c.fillRect(x - span, y, 2 * span, length)
        c.fillStyle = launch ? '#007646' : ink
        c.fillRect(x - span, y - .3, 2 * span, .3)
        for (let i = x - span + .04; i < x + span - .39; i += .6) {
          c.fillStyle = launch ? cream : gold
          c.beginPath()
          c.moveTo(i, y - .3)
          c.lineTo(i + .26, y - .3)
          c.lineTo(i + .41, y)
          c.lineTo(i + .15, y)
          c.fill()
        }
      }
      if (kind === 'boots' || kind === 'buckets') {
        for (let i = 0; i < 4; i++) {
          const x = 3.6 - i * 2.4, y = kind === 'boots' ? i % 2 * 1.6 : 0
          mark(x, y - .84, .8, 1.68)
        }
      } else if (kind === 'geyser' || kind === 'pots') {
        for (const d of [-1, 0, 1]) {
          const x = d * (launch ? 2.7 : 3)
          mark(x + (launch ? 0 : .64), -.99, launch ? .86 : 1.23, 1.97)
          if (launch) {
            for (const [i, color] of [gold, '#008747'].entries()) {
              c.fillStyle = color
              c.beginPath()
              c.arc(x, 0, .85 - .13 * i, 0, 2 * Math.PI)
              c.fill()
            }
            arrow(x, 0, 0)
          }
          if (launch) arrow(x, -1.93, 0)
        }
      } else if (kind === 'zipper' || kind === 'plough') {
        for (const d of [-1, 1]) {
          const y = kind === 'zipper' ? -.87 : -5.45 + (d < 0 ? 3.2 : 0)
          mark(d * 2.88, y, 1.99, kind === 'zipper' ? 1.74 : 10.9)
        }
      } else {
        mark(0, from - s, w - .38, to - from)
        if (launch) for (const d of [-1, 1]) arrow(d * 1.48, from - s - 1, 0)
      }
      c.restore()
    }
    for (const s of [0, r.length]) for (let j = 0; j < 20; j++) for (let i = 0; i < 2; i++) {
      c.fillStyle = (i + j) % 2 ? ink : '#fffefa'
      c.fillRect(-w + j * r.width / 20, s - .45 + .45 * i, r.width / 20 + .012, .46)
    }
    for (let j = 0; j < 4; j++) atlas.drawImage(strip, 0, j * 1024, 256, 1024, j * 256, 0, 256, 1024)
  })
}

export function deck(r: Road, snow: boolean, material: T.MeshPhongMaterial, low: boolean) {
  const w = r.width / 2, end = r.length + runOut
  const pos: number[] = [], uv: number[] = [], index: number[] = []
  const column = (end + runOut) / 4, segments = Math.ceil(column * 2)
  for (let j = 0; j < 4; j++) for (let i = 0; i <= segments; i++) {
    const t = i * column / segments
    const s = j * column + t - runOut
    const k = pos.length / 3
    for (const side of [-w, w]) {
      const p = r.at(s, side)
      pos.push(p.x, p.y, p.z)
      uv.push((j + .5 + .99 * side / r.width) / 4, 1 - t / column)
    }
    if (i < segments) index.push(k, k + 2, k + 1, k + 1, k + 2, k + 3)
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setIndex(index)
  geo.computeVertexNormals()
  material.map = roadPaint(r)
  const road = new T.Mesh(geo, material)
  road.receiveShadow = true
  return { road, edges: edging(r, snow, low) }
}

export function edging(r: Road, snow: boolean, low: boolean) {
  const w = r.width / 2, end = r.length + runOut
  const edges = new Clay(low)
  const accent = snow ? red : teal
  for (const sign of [-1, 1]) {
    // Flush crossings where machinery sweeps over the verge.
    const n = low ? 2 : 4
    for (let s = -runOut; s < end; s += 2) {
      if (busy(r, s + 1, 2)) continue
      const color = new T.Color(s % 4 ? accent : cream)
      for (const t of [s, s + 1, s + 2]) for (let i = 0; i <= n; i++) {
        const p = r.at(t, sign * w)
        const angle = i * Math.PI / n, a = Math.cos(angle), b = Math.sin(angle)
        const dx = -a * Math.sin(p.yaw), dy = a * Math.cos(p.yaw)
        const k = edges.positions.length / 3
        edges.positions.push(p.x + .175 * dx, p.y + .175 * dy, p.z + .16 * b)
        edges.normals.push(dx, dy, b)
        edges.colors.push(color.r, color.g, color.b)
        if (i < n && t < s + 2) edges.indices.push(k, k + 1, k + n + 1, k + 1, k + n + 2, k + n + 1)
      }
    }
    for (const s of flagSites(r, low)) {
      edges.at(r, s, sign * (w + .1))
      edges.tube(ink, [0, 0, .78], .046, .04, 1.75, undefined, 6)
      edges.ball(gold, [0, 0, 1.68], [.084, .084, .09], undefined, 4)
      edges.box(accent, [0, sign * .31, 1.26], [.055, .65, .74])
      for (const d of [-1, 1])
        edges.box(cream, [-.034, sign * .31 + d * .105, 1.29], [.025, .31, .08], 0, [-d * .65, 0, 0])
    }
  }
  return edges.geometry()
}
