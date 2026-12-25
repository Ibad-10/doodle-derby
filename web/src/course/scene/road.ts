import * as T from 'three'
import { area, type Road } from '../course.js'
import { Clay, cream, gold, ink, paint, random, red, teal } from './clay'
import { busy, flagSites } from './place'
import { surface } from './surface'

const colors = { sand: '#f8bb74', mud: '#b96e4b', snow: '#dceeff', ice: '#469ed7', grass: '#91cd55', jelly: '#fa70a4' }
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
    const snow = r.course.id === 'mountain', jungle = r.course.id === 'jungle', candy = r.course.id === 'candy'
    if (jungle || candy) {
      // Blades pressed into the grass or sweets suspended in the jelly.
      for (let i = 0; i < (jungle ? 3600 : 820); i++) {
        const x = (rand()-.5)*r.width, y = rand()*(r.length+28)-14
        c.save()
        c.translate(x,y)
        c.rotate(rand()*3)
        if (jungle) {
          c.fillStyle = i%2 ? '#2f771d56' : '#fcff9285'
          c.beginPath()
          c.moveTo(-.11,.13); c.lineTo(0,0); c.lineTo(.08,.18); c.lineTo(0,.075)
          c.fill()
        } else {
          c.fillStyle = [cream, '#ffcf22', '#15cdbe', '#ab41ab'][i%4]
          c.beginPath(); c.roundRect(-.04,-.11,.08,.22,.04); c.fill()
        }
        c.restore()
      }
      for (let i = 0; i < 240; i++) {
        const s = rand()*(r.length+28)-14, x = (rand()-.5)*r.width
        if (jungle) {
          const sun = c.createRadialGradient(x,s,0,x,s,1+rand()*1.4)
          sun.addColorStop(0, i%3 ? '#fffc955c' : '#116a5379')
          sun.addColorStop(1, '#fefd9700')
          c.fillStyle = sun
          c.fillRect(x-3,s-3,6,6)
        } else {
          const radius = .04+rand()*.14
          c.beginPath(); c.arc(x,s,radius,0,Math.PI*2)
          c.fillStyle = '#c3257c59'; c.fill()
          c.beginPath(); c.arc(x,s,radius,.4,2.2)
          c.strokeStyle = '#fff5ecac'; c.lineWidth = .04; c.stroke()
        }
      }
    }
    for (const { from, to, world } of r.surfaces) {
      if (world !== 'mud' && world !== 'ice' && !(candy && world === 'sand')) continue
      c.save()
      c.beginPath()
      for (const d of [1,-1]) for (let j = 0; j <= 64; j++) {
        const x = d * w * (j / 32 - 1)
        c.lineTo(x, (d === 1 ? from : to) + seam(x))
      }
      c.closePath()
      c.fillStyle = candy ? '#bf7039' : colors[world]
      c.fill()
      c.clip()
      if (candy) for (let i = 0; i < 4200; i++) {
        const x = (rand()-.5)*r.width, y = from - 1 + rand()*(to-from+2)
        c.fillStyle = ['#ffcc7daa','#6c311d77','#ffedb87d'][i%3]
        c.fillRect(x,y,.048+rand()*.073,.07)
      }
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
            c.strokeStyle = '#79392b70'
            c.stroke()
            c.fillStyle = `rgba(255,197,107,${rand() * .3})`
            c.fill()
          }
          last = row
        }
      }
      if (world === 'ice') {
        for (let i = 0; i < 65; i++) {
          const x = (rand() - .5) * r.width, y = from + rand() * (to - from + 4) - 4
          c.beginPath()
          c.moveTo(x, y)
          c.lineTo(x + rand() * 2 - 1, y + 1 + rand() * 5)
          c.strokeStyle = i % 4 ? '#eaffff60' : '#1463af66'
          c.lineWidth = .015 + .045 * rand()
          c.stroke()
          for (let j = 0; j < 4; j++) {
            const a = rand() * .087 + .025
            c.beginPath()
            c.arc(x + rand() * .5, y + rand() * .42, a, 0, Math.PI * 2)
            c.fillStyle = j % 2 ? '#00519059' : '#c4fbff80'
            c.fill()
            c.strokeStyle = '#dbffffa1'
            c.lineWidth = .023
            c.stroke()
          }
        }
      }
      for (const y of [from,to]) {
        c.beginPath()
        for (let j = 0; j <= 64; j++) {
          const x = w * (j / 32 - 1)
          c.lineTo(x, y + seam(x))
        }
        for (const width of [1.25,.81,.46,.23]) {
          c.strokeStyle = colors[r.surface(0)] + '60'
          c.lineWidth = width
          c.stroke()
        }
      }
      c.restore()
    }
    // Twin worn grooves, pale ridges and short drifts across the running line.
    for (const d of [-1,1]) for (const offset of [0,.12]) {
      c.beginPath()
      for (let s = -runOut; s <= r.length + runOut; s += .25)
        c.lineTo(d * (1.82 + offset) + .16 * Math.sin(s*.46) + .28*Math.sin(s*.21), s)
      c.strokeStyle = offset ? '#ffffeb56' : snow ? '#4674ae3a' : '#9e4b2340'
      c.lineWidth = offset ? .063 : .145
      c.stroke()
    }
    for (let s = -4; s < r.length; s += 3 + rand()*6) {
      c.fillStyle = snow ? '#ffffff77' : '#ffe4a961'
      c.beginPath()
      c.ellipse(rand() * 8 - 4, s, 1 + rand()*2, .13 + rand()*.21, rand()*.6-.3, 0, 2*Math.PI)
      c.fill()
    }
    for (let i = 0; i < r.length * 13; i++) {
      const s = rand() * (r.length + 20) - 10
      c.fillStyle = i % 3 ? '#ffffff42' : r.surface(s) === 'sand' ? '#be551a42' : '#3772af33'
      c.beginPath()
      c.ellipse((rand() - .5) * r.width, s, .02 + rand() * .044, .026 + rand() * .095, rand() * 3, 0, 2 * Math.PI)
      c.fill()
    }
    const edge = c.createLinearGradient(-w, 0, w, 0)
    for (const a of [0, .12, .88, 1]) edge.addColorStop(a, (snow ? '#4672aa' : '#97431c') + (a === 0 || a === 1 ? '77' : '00'))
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

function seam(x: number) {
  return .18*Math.sin(2*x) + .12*Math.cos(5*x)
}

export function relief(s: number, side: number) {
  const drift = Math.max(0, Math.sin(s*1.07 + side*.48)) ** 4
  const rut = Math.max(0, 1 - Math.abs(Math.abs(side)-1.8))
  return .019*drift - .013*rut + .011*Math.max(0, Math.abs(side)-4)
}

export function deckGeometry(r: Road, low: boolean) {
  const w = r.width / 2, end = r.length + runOut
  const pos: number[] = [], uv: number[] = [], index: number[] = [], lane: number[] = []
  const column = (end + runOut) / 4, segments = Math.ceil(column * (low ? 1 : 1.45))
  const sides = [-w, -1.8, 0, 1.8, w]
  const patches = r.surfaces.filter(a => a.world !== r.surface(0))
  for (let j = 0; j < 4; j++) for (let i = 0; i <= segments; i++) {
    const t = i * column / segments
    const s = j * column + t - runOut
    for (const side of sides) {
      const p = r.at(s, side)
      const k = pos.length / 3, n = k + sides.length
      pos.push(p.x, p.y, p.z + relief(s, side))
      const a = s - seam(side)
      lane.push(s, side, patches.some(({from,to}) => a >= from && a < to) ? 1 : 0)
      uv.push((j + .5 + .99 * side / r.width) / 4, 1 - t / column)
      if (i < segments && side < w) index.push(k, n, k+1, k+1, n, n+1)
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setAttribute('lane', new T.Float32BufferAttribute(lane, 3))
  geo.setIndex(index)
  geo.computeVertexNormals()
  return geo
}

export function deck(r: Road, snow: boolean, material: T.MeshPhongMaterial, low: boolean) {
  material.map = roadPaint(r)
  const road = new T.Mesh(deckGeometry(r, low), material)
  surface(road, snow, low, r.course.id)
  road.receiveShadow = true
  const edges = edging(r, snow, low)
  const offsets: number[] = edges.userData.offsets
  function trim(view: number) {
    const start = Math.max(0, Math.floor((view + runOut - 14)/2))
    const end = Math.min(offsets.length-1, Math.ceil((view + runOut + 58)/2))
    if (start < end) edges.setDrawRange(offsets[start], offsets[end] - offsets[start])
  }
  return { road, edges, trim }
}

export function edging(r: Road, snow: boolean, low: boolean) {
  const w = r.width / 2, end = r.length + runOut
  const edges = new Clay(low)
  const candy = r.course.id === 'candy', jungle = r.course.id === 'jungle'
  const accent = candy ? '#ff81bc' : jungle ? '#206137' : snow ? red : teal
  // Both sides and their flags share one draw, ordered in two-metre slices.
  const slices = Array.from({ length: Math.ceil((end+runOut)/2) }, () => [] as number[])
  for (const sign of [-1, 1]) {
    // Flush crossings where machinery sweeps over the verge.
    const n = low ? 2 : 4
    for (let s = -runOut; s < end; s += 2) {
      if (busy(r, s + 1, 2)) continue
      edges.indices = slices[(s+runOut)/2]
      const color = new T.Color(s % 4 ? accent : cream)
      const bank = new T.Color(candy ? '#fff4ed' : jungle ? '#48a736' : snow ? '#edf9ff' : '#ffce8b')
      if (!busy(r, s+1, 3.7)) {
        const h = (snow ? .43 : .31) * (.75 + .24*Math.sin(s*1.33+sign))
        edges.at(r, s+1, sign * (w+.32), -.095)
        if (candy) {
          // Only the top half of each icing scallop sits above the bank.
          for (const x of [-.66,0,.66]) {
            const cap = new T.SphereGeometry(1, low ? 5 : 6, 2, 0, Math.PI*2, 0, Math.PI/2)
            edges.add(cap.rotateX(Math.PI/2).scale(.49,.38,h+.12), '#fff5e1', [x,0,.1])
          }
        } else edges.ball(jungle ? '#439845' : snow ? '#ecf7ff' : '#ffca81', [0,0,0], [1.34,.43,h+.12], undefined, 6)
      }
      for (const t of [s, s + 1, s + 2]) for (let i = 0; i <= n; i++) {
        const p = r.at(t, sign * w)
        const angle = i * Math.PI / n, a = Math.cos(angle), b = Math.sin(angle)
        const dx = -a * Math.sin(p.yaw), dy = a * Math.cos(p.yaw)
        const k = edges.positions.length / 3
        edges.positions.push(p.x + .175 * dx, p.y + .175 * dy, p.z + .16 * b)
        edges.normals.push(dx, dy, b)
        const tint = i === 0 || i === n ? color.clone().lerp(bank,.28) : color
        edges.colors.push(tint.r, tint.g, tint.b)
        if (i < n && t < s + 2) edges.indices.push(k, k + 1, k + n + 1, k + 1, k + n + 2, k + n + 1)
      }
    }
    for (const s of flagSites(r, low)) {
      edges.indices = slices[Math.floor((s+runOut)/2)]
      edges.at(r, s, sign * (w + .1))
      edges.tube(ink, [0, 0, .78], .046, .04, 1.75, undefined, 6)
      edges.ball(gold, [0, 0, 1.68], [.084, .084, .09], undefined, 4)
      edges.box(accent, [0, sign * .31, 1.26], [.055, .65, .74])
      for (const d of [-1, 1])
        edges.box(cream, [-.034, sign * .31 + d * .105, 1.29], [.025, .31, .08], 0, [-d * .65, 0, 0])
    }
  }
  edges.indices = slices.flat()
  const geo = edges.geometry(), offsets = [0]
  for (const slice of slices) offsets.push(offsets.at(-1)! + slice.length)
  geo.userData.offsets = offsets
  return geo
}
