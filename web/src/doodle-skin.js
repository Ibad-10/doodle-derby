// Doodle skin: the player's own drawing, inflated into a puffy felt toy and bound to the live MuJoCo racer.
//
//   const skin = await makeDoodleSkin(doodlePngDataUrl, plan, racer, colors)   // null = could not build, keep the plain body
//   (colors is optional: the creature's colours, used when the drawing is all black or dark ink)
//   parent.add(skin.object3D); every frame: skin.update(); when done: skin.dispose()
//
// Space: object3D's local frame is the simulator's own (z up, x forward). The drawing plane is x-z.
// Only `three` is used. Nothing here throws: any failure returns null.
import * as THREE from 'three'

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v)
const smooth = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x) }
const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now())

export async function makeDoodleSkin(doodleDataUrl, plan, racer, colors) {
  try {
    if (!doodleDataUrl || !racer || !racer.model || !racer.data) return null
    const img = await loadImage(doodleDataUrl)
    const t0 = now()
    const art = readDrawing(img, Array.isArray(colors) ? colors : (plan && plan.colors) || racer.colors)
    if (!art) return null
    const t1 = now()
    const skin = bind(art, plan || {}, racer)
    if (skin) { skin.report.ms = +(now() - t0).toFixed(1); skin.report.readMs = +(t1 - t0).toFixed(1) }
    return skin
  } catch (e) {
    try { console.warn('doodle-skin: no skin,', e) } catch (_) { /* no console */ }
    return null
  }
}

// ---------------------------------------------------------------- image

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const im = new Image()
    if (!/^data:/.test(url)) im.crossOrigin = 'anonymous'
    im.onload = () => resolve(im)
    im.onerror = () => reject(new Error('image'))
    setTimeout(() => reject(new Error('timeout')), 8000)
    im.src = url
  })
}

function canvas(w, h) {
  const c = document.createElement('canvas')
  c.width = w; c.height = h
  return c
}

/** Paper colour from the image border, or `clear` when the border is transparent. */
function paper(px, w, h) {
  const r = [], g = [], b = []
  let clear = 0, n = 0
  const take = (i) => { n++; if (px[i + 3] < 128) clear++; else { r.push(px[i]); g.push(px[i + 1]); b.push(px[i + 2]) } }
  for (let x = 0; x < w; x++) { take(4 * x); take(4 * ((h - 1) * w + x)) }
  for (let y = 1; y < h - 1; y++) { take(4 * y * w); take(4 * (y * w + w - 1)) }
  if (clear > n / 2 || !r.length) return { clear: true, r: 255, g: 255, b: 255 }
  const mid = (a) => a.sort((p, q) => p - q)[a.length >> 1]
  return { clear: false, r: mid(r), g: mid(g), b: mid(b) }
}

/** How much ink a pixel holds, 0..1. */
function inkAt(px, i, bg) {
  const a = px[i + 3] / 255
  if (bg.clear) return a
  const d = Math.max(Math.abs(px[i] - bg.r), Math.abs(px[i + 1] - bg.g), Math.abs(px[i + 2] - bg.b)) / 255
  return a * clamp((d - 0.05) / 0.22, 0, 1)
}

/** Exact Euclidean distance (pixels) from every pixel to the nearest pixel where mask === val. */
function distanceTo(mask, w, h, val) {
  const INF = 1e12, n = w * h, f = new Float32Array(n)
  for (let i = 0; i < n; i++) f[i] = mask[i] === val ? 0 : INF
  const m = Math.max(w, h), g = new Float64Array(m), v = new Int32Array(m), z = new Float64Array(m + 1)
  const pass = (off, stride, len) => {
    for (let q = 0; q < len; q++) g[q] = f[off + q * stride]
    let k = 0
    v[0] = 0; z[0] = -Infinity; z[1] = Infinity
    for (let q = 1; q < len; q++) {
      let s
      for (;;) {
        const p = v[k]
        s = (g[q] + q * q - (g[p] + p * p)) / (2 * q - 2 * p)
        if (s <= z[k] && k > 0) k--
        else break
      }
      k++
      v[k] = q; z[k] = s; z[k + 1] = Infinity
    }
    k = 0
    for (let q = 0; q < len; q++) {
      while (z[k + 1] < q) k++
      const p = v[k]
      f[off + q * stride] = (q - p) * (q - p) + g[p]
    }
  }
  for (let x = 0; x < w; x++) pass(x, w, h)
  for (let y = 0; y < h; y++) pass(y * w, 1, w)
  for (let i = 0; i < n; i++) f[i] = Math.sqrt(f[i])
  return f
}

function boxBlur(src, w, h, r) {
  const tmp = new Float32Array(w * h), out = new Float32Array(w * h), k = 1 / (2 * r + 1)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let s = 0
    for (let d = -r; d <= r; d++) s += src[y * w + clamp(x + d, 0, w - 1)]
    tmp[y * w + x] = s * k
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let s = 0
    for (let d = -r; d <= r; d++) s += tmp[clamp(y + d, 0, h - 1) * w + x]
    out[y * w + x] = s * k
  }
  return out
}

function sample(D, W, H, x, y) {
  x = clamp(x - 0.5, 0, W - 1.001); y = clamp(y - 0.5, 0, H - 1.001)
  const i = x | 0, j = y | 0, fx = x - i, fy = y - j, k = j * W + i
  return (D[k] * (1 - fx) + D[k + 1] * fx) * (1 - fy) + (D[k + W] * (1 - fx) + D[k + W + 1] * fx) * fy
}

const VEHICLE = /(^|[^a-z])(race ?car|sports ?car|motor ?car|car|truck|fire ?truck|lorry|bus|minibus|van|minivan|train|tram|locomotive|bike|bicycle|motor ?bike|motor ?cycle|scooter|tractor|taxi|cab|jeep|wagon|cart|go ?kart|kart|buggy|tank|trailer|skateboard|roller ?skate|pram|stroller|unicycle|tricycle|rover|digger|excavator|bulldozer|ambulance|limousine|limo|vehicle|automobile|wheels?)s?([^a-z]|$)/i
/** True when the creature is named as something that rolls. */
function isVehicle(plan, racer) {
  const words = [plan && plan.name, plan && plan.guess, plan && plan.kind, racer && racer.meta && racer.meta.name]
  return VEHICLE.test(words.filter((w) => typeof w === 'string').join(' , '))
}
/** Black, navy and grey ink: trim, never the colour of a body. */
const isDark = (c) => { const hi = Math.max(c[0], c[1], c[2]), lo = Math.min(c[0], c[1], c[2]); return hi < 110 || (hi - lo < 40 && hi < 175) }
/** Same hue, brought up until its strongest channel reaches the level given. */
const brighten = (c, to) => { const hi = Math.max(c[0], c[1], c[2], 1), k = hi < to ? Math.min(to / hi, 3.2) : 1; return c.map((v) => Math.min(255, v * k)) }
const parseColour = (v) => {
  const m = typeof v === 'string' && /^#?([0-9a-f]{6})$/i.exec(v.trim())
  return m ? [parseInt(m[1].slice(0, 2), 16), parseInt(m[1].slice(2, 4), 16), parseInt(m[1].slice(4, 6), 16)] : null
}
/** Body colours for a drawing in plain black ink when no colours are given. */
const TOY_COLOURS = [[240, 138, 75], [242, 193, 78], [91, 183, 166], [111, 168, 220], [181, 143, 217], [239, 123, 138], [140, 196, 116]]
const hex = (c) => '#' + c.map((v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join('')
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t)

/** Ink, silhouette, colours and texture of a drawing. Works in a cropped canvas about L pixels long. */
function readDrawing(img, colors) {
  const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height
  if (!iw || !ih) return null

  const T = [], mark = (k) => T.push(k, +now().toFixed(1)); mark('start')
  // coarse pass: paper colour and where the ink is
  const A = 128
  let c = canvas(A, A), g = c.getContext('2d', { willReadFrequently: true })
  g.drawImage(img, 0, 0, A, A)
  let px = g.getImageData(0, 0, A, A).data
  const bg = paper(px, A, A)
  let x0 = A, y0 = A, x1 = -1, y1 = -1
  for (let y = 0; y < A; y++) for (let x = 0; x < A; x++) {
    if (inkAt(px, 4 * (y * A + x), bg) > 0.3) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y }
  }
  if (x1 < x0) return null
  const bx = (Math.max(0, x0 - 1) / A) * iw, by = (Math.max(0, y0 - 1) / A) * ih
  const bw = (Math.min(A, x1 + 2) / A) * iw - bx, bh = (Math.min(A, y1 + 2) / A) * ih - by

  // working canvas: the ink box plus a margin, long side L
  const L = 208, pad = 16
  const k = (L - 2 * pad) / Math.max(bw, bh)
  const W = Math.ceil(bw * k) + 2 * pad, H = Math.ceil(bh * k) + 2 * pad
  const src = [bx - pad / k, by - pad / k, W / k, H / k]
  c = canvas(W, H); g = c.getContext('2d', { willReadFrequently: true })
  g.drawImage(img, src[0], src[1], src[2], src[3], 0, 0, W, H)
  px = g.getImageData(0, 0, W, H).data
  const n = W * H, ink = new Uint8Array(n), keyAt = new Int16Array(n).fill(-1)
  // how far each pixel is from the paper colour, and the strongest value around it: a stroke's core is where
  // the two agree, its soft edge where the pixel is weaker than its surroundings
  const strong = new Float32Array(n), peak = new Float32Array(n)
  for (let i = 0, j = 0; i < n; i++, j += 4) strong[i] = bg.clear ? px[j + 3] / 255 : (px[j + 3] / 255) * Math.max(Math.abs(px[j] - bg.r), Math.abs(px[j + 1] - bg.g), Math.abs(px[j + 2] - bg.b)) / 255
  for (let y = 1; y < H - 1; y++) for (let x = 1, i = y * W + 1; x < W - 1; x++, i++) {
    peak[i] = Math.max(strong[i], strong[i - 1], strong[i + 1], strong[i - W], strong[i + W], strong[i - W - 1], strong[i - W + 1], strong[i + W - 1], strong[i + W + 1])
  }
  const bins = new Map()
  let inkCount = 0
  for (let i = 0; i < n; i++) {
    const a = inkAt(px, 4 * i, bg)
    if (a > 0.35) { ink[i] = 1; inkCount++ }
    if (a > 0.7 && strong[i] >= 0.9 * peak[i]) { // the core of a stroke: its true colour
      const key = ((px[4 * i] >> 4) << 8) | ((px[4 * i + 1] >> 4) << 4) | (px[4 * i + 2] >> 4)
      let b = bins.get(key)
      if (!b) bins.set(key, (b = [0, 0, 0, 0]))
      b[0]++; b[1] += px[4 * i]; b[2] += px[4 * i + 1]; b[3] += px[4 * i + 2]
      keyAt[i] = key
    }
  }
  if (inkCount < 12) return null
  // palette: the few distinct ink colours, most used first. Dark ink (black, navy, grey) is trim, not a body colour.
  const far = (p, q) => Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) + Math.abs(p[2] - q[2])
  const palette = [], slot = new Map()
  for (const [key, b] of [...bins.entries()].sort((p, q) => q[1][0] - p[1][0])) {
    const c = [b[1] / b[0], b[2] / b[0], b[3] / b[0]]
    let k = palette.findIndex((e) => far(e.c, c) < 80)
    if (k < 0 && palette.length < 8) { k = palette.length; palette.push({ c, n: 0, sum: [0, 0, 0] }) }
    if (k < 0) { k = 0; for (let j = 1; j < palette.length; j++) if (far(palette[j].c, c) < far(palette[k].c, c)) k = j }
    palette[k].n += b[0]; palette[k].sum[0] += b[1]; palette[k].sum[1] += b[2]; palette[k].sum[2] += b[3]
    slot.set(key, k)
  }
  for (const e of palette) { e.c = e.sum.map((v) => v / e.n); e.dark = isDark(e.c) }

  mark('ink')
  // close small gaps, fill what the strokes enclose (flood the outside, invert), keep the strokes themselves chunky
  const dInk = distanceTo(ink, W, H, 1)
  const outside = new Uint8Array(n), stack = new Int32Array(n)
  const enclose = (r) => {
    let sp = 0
    outside.fill(0)
    const seed = (i) => { if (!outside[i] && dInk[i] > r) { outside[i] = 1; stack[sp++] = i } }
    for (let x = 0; x < W; x++) { seed(x); seed((H - 1) * W + x) }
    for (let y = 0; y < H; y++) { seed(y * W); seed(y * W + W - 1) }
    while (sp) {
      const i = stack[--sp], x = i % W
      if (x > 0) seed(i - 1)
      if (x < W - 1) seed(i + 1)
      if (i >= W) seed(i - W)
      if (i < n - W) seed(i + W)
    }
    const dOut = distanceTo(outside, W, H, 1), f = new Uint8Array(n)
    let inside = 0
    for (let i = 0; i < n; i++) if (dOut[i] > r + 0.5) { f[i] = 1; if (dInk[i] > 2.5) inside++ }
    return { f, inside }
  }
  let { f: filled, inside: inner } = enclose(2)
  // How surrounded each pixel is: in how many of 8 directions ink lies ahead.
  const count = new Uint8Array(n), hit = new Uint8Array(n), onInk = new Uint8Array(n)
  for (let i = 0; i < n; i++) if (dInk[i] <= 1.5) onInk[i] = 1
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
    // sweep against the direction, so the pixel ahead is already known
    const o = dy * W + dx, ys = dy > 0 ? -1 : 1, xs = dx > 0 ? -1 : 1
    for (let yy = 0, y = dy > 0 ? H - 1 : 0; yy < H; yy++, y += ys) {
      const rowAhead = y + dy >= 0 && y + dy < H
      for (let xx = 0, x = dx > 0 ? W - 1 : 0; xx < W; xx++, x += xs) {
        const i = y * W + x, h = onInk[i] || (rowAhead && x + dx >= 0 && x + dx < W && hit[i + o]) ? 1 : 0
        hit[i] = h
        count[i] += h
      }
    }
  }
  let ringed = 0
  for (let i = 0; i < n; i++) if (count[i] === 8 && dInk[i] > 2.5) ringed++
  // An outline with gaps surrounds far more than it encloses: close wider gaps until the two agree.
  const leaky = (inside) => ringed > 2.2 * inside + 0.04 * (W - 2 * pad) * (H - 2 * pad)
  let open = false
  if (leaky(inner)) {
    open = true
    for (const r of [3.5, 7, 11]) {
      const wider = enclose(r)
      if (!leaky(wider.inside)) { filled = wider.f; inner = wider.inside; open = false; break }
    }
  }
  // nothing much enclosed, and the ink is lines rather than coloured-in areas: open lines or a scribble
  const dPaper = distanceTo(ink, W, H, 0)
  let solid = 0, depth = 0
  for (let i = 0; i < n; i++) if (ink[i]) { if (dPaper[i] > 4) solid++; depth += Math.min(dPaper[i], 6) }
  if (inner < 0.12 * inkCount && inner + solid < 0.12 * inkCount) open = true
  const halfWidth = (2 * depth) / inkCount // of a typical stroke, in pixels
  // Still open: fill what the strokes nearly surround (ink ahead in at least 7 of the 8 directions).
  if (open) for (let i = 0; i < n; i++) if (count[i] >= 7) filled[i] = 1
  const core = new Uint8Array(n)
  inner = 0
  for (let i = 0; i < n; i++) if (filled[i] && dInk[i] > 2.5) { core[i] = 1; inner++ }
  // strokes that enclose something stay as drawn; loose strokes (stick legs, whiskers, scribbles) are thickened
  // (a stroke that is already broad gets less, or legs drawn side by side would grow into one)
  const thick = clamp((inner < 0.12 * inkCount ? 0.03 * L : 0.017 * L) - 1.2 * (halfWidth - 1), 1.6, 0.03 * L)
  const dCore = inner ? distanceTo(core, W, H, 1) : null
  const shape = new Uint8Array(n)
  for (let i = 0; i < n; i++) if (filled[i] || dInk[i] <= 1.3 || (dInk[i] <= thick && (!dCore || dCore[i] > thick + 3))) shape[i] = 1

  mark('fill')
  // the pieces of the drawing
  const label = new Int32Array(n), sizes = [0]
  let sp = 0
  for (let i = 0; i < n; i++) {
    if (!shape[i] || label[i]) continue
    const id = sizes.length
    let cnt = 0
    label[i] = id; stack[0] = i; sp = 1
    while (sp) {
      const j = stack[--sp], x = j % W
      cnt++
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx, q = j + dy * W + dx
        if (xx < 0 || xx >= W || q < 0 || q >= n || !shape[q] || label[q]) continue
        label[q] = id; stack[sp++] = q
      }
    }
    sizes.push(cnt)
  }
  let big = 1
  for (let id = 2; id < sizes.length; id++) if (sizes[id] > sizes[big]) big = id
  // Every sizeable piece stays (a word written as separate letters is one racer), joined into one body by
  // thin bridges: each piece in turn is linked to the body at its nearest point.
  const kept = new Uint8Array(sizes.length), waiting = []
  let joined = 0
  kept[big] = 1
  for (let id = 1; id < sizes.length; id++) if (id !== big && sizes[id] >= Math.max(10, 0.08 * sizes[big])) waiting.push(id)
  waiting.sort((p, q) => sizes[q] - sizes[p]).splice(10)
  if (waiting.length) {
    let total = sizes[big]
    for (const id of waiting) total += sizes[id]
    const reach = clamp(Math.round(1.1 * Math.sqrt(total / 1100)), 3, 6) // half the bridge width: wide enough to mesh
    const body = new Uint8Array(n), nearest = new Float32Array(sizes.length), from = new Int32Array(sizes.length)
    for (let i = 0; i < n; i++) if (label[i] === big) body[i] = 1
    while (waiting.length) {
      const dist = distanceTo(body, W, H, 1)
      nearest.fill(1e9)
      for (let i = 0; i < n; i++) { const id = label[i]; if (id && !kept[id] && dist[i] < nearest[id]) { nearest[id] = dist[i]; from[id] = i } }
      let k = 0
      for (let j = 1; j < waiting.length; j++) if (nearest[waiting[j]] < nearest[waiting[k]]) k = j
      const id = waiting.splice(k, 1)[0]
      // walk downhill to the body, leaving the bridge behind
      for (let i = from[id], guard = 0; dist[i] > 0.5 && guard < 2 * (W + H); guard++) {
        const x = i % W, y = (i / W) | 0
        for (let v = -reach; v <= reach; v++) for (let u = -reach; u <= reach; u++) {
          const xx = x + u, yy = y + v
          if (u * u + v * v <= reach * reach && xx > 1 && yy > 1 && xx < W - 2 && yy < H - 2) shape[yy * W + xx] = body[yy * W + xx] = 1
        }
        let next = i
        for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) {
          const q = i + v * W + u
          if (q >= 0 && q < n && dist[q] < dist[next]) next = q
        }
        if (next === i) break
        i = next
      }
      kept[id] = 1
      joined++
      for (let i = 0; i < n; i++) if (label[i] === id) body[i] = 1
    }
    for (let i = 0; i < n; i++) if (body[i]) label[i] = big
  }
  let area = 0
  const bb = { x0: W, y0: H, x1: 0, y1: 0 }
  for (let i = 0; i < n; i++) {
    if (label[i] === big) {
      area++
      const x = i % W, y = (i / W) | 0
      if (x < bb.x0) bb.x0 = x; if (x > bb.x1) bb.x1 = x; if (y < bb.y0) bb.y0 = y; if (y > bb.y1) bb.y1 = y
    } else shape[i] = 0
  }
  if (area < 40) return null

  mark('pieces')
  // depth field: distance to the outline, lightly smoothed; and the plush body it implies
  const D = boxBlur(distanceTo(shape, W, H, 0), W, H, 1)
  const B = balloon(D, W, H)

  mark('balloon')
  // Colours. Each area the strokes enclose takes the colour of the ink around it, so a red outline makes a red
  // body and black wheels stay wheels. The main colour is the one that encloses the most area.
  const P = palette.length, inkPal = new Int8Array(n).fill(-1)
  for (let i = 0; i < n; i++) if (keyAt[i] >= 0) inkPal[i] = slot.get(keyAt[i])
  // the last ink colour met when walking in from the left, right, top and bottom
  const seenL = new Int8Array(n), seenR = new Int8Array(n), seenU = new Int8Array(n), seenD = new Int8Array(n)
  for (let y = 0; y < H; y++) {
    let cur = -1
    for (let x = 0, i = y * W; x < W; x++, i++) { if (inkPal[i] >= 0) cur = inkPal[i]; seenL[i] = cur }
    cur = -1
    for (let x = W - 1, i = y * W + W - 1; x >= 0; x--, i--) { if (inkPal[i] >= 0) cur = inkPal[i]; seenR[i] = cur }
  }
  for (let x = 0; x < W; x++) {
    let cur = -1
    for (let y = 0, i = x; y < H; y++, i += W) { if (inkPal[i] >= 0) cur = inkPal[i]; seenU[i] = cur }
    cur = -1
    for (let y = H - 1, i = (H - 1) * W + x; y >= 0; y--, i -= W) { if (inkPal[i] >= 0) cur = inkPal[i]; seenD[i] = cur }
  }
  // enclosed areas: connected runs of the shape that are not ink, each voting for the colours around it
  const zone = new Int32Array(n), zoneColour = [-1], zoneSize = [0], areaOf = new Float64Array(P + 1), votes = new Float64Array(P + 1)
  for (let i0 = 0; i0 < n; i0++) {
    if (!shape[i0] || ink[i0] || zone[i0]) continue
    const id = zoneColour.length
    votes.fill(0)
    let size = 0
    zone[i0] = id; stack[0] = i0; sp = 1
    while (sp) {
      const i = stack[--sp], x = i % W
      size++
      votes[seenL[i] + 1]++; votes[seenR[i] + 1]++; votes[seenU[i] + 1]++; votes[seenD[i] + 1]++
      if (x > 0 && shape[i - 1] && !ink[i - 1] && !zone[i - 1]) { zone[i - 1] = id; stack[sp++] = i - 1 }
      if (x < W - 1 && shape[i + 1] && !ink[i + 1] && !zone[i + 1]) { zone[i + 1] = id; stack[sp++] = i + 1 }
      if (i >= W && shape[i - W] && !ink[i - W] && !zone[i - W]) { zone[i - W] = id; stack[sp++] = i - W }
      if (i < n - W && shape[i + W] && !ink[i + W] && !zone[i + W]) { zone[i + W] = id; stack[sp++] = i + W }
    }
    let best = -1
    for (let k = 0; k < P; k++) if (votes[k + 1] >= size && (best < 0 || votes[k + 1] > votes[best + 1])) best = k
    zoneColour.push(best); zoneSize.push(size)
    areaOf[best + 1] += size
  }
  // the main colour is a bright one: the one that encloses the most area, else the most used bright ink
  let lead = -1
  for (let k = 0; k < P; k++) if (!palette[k].dark && areaOf[k + 1] > 0.01 * area && (lead < 0 || areaOf[k + 1] > areaOf[lead + 1])) lead = k
  if (lead < 0) for (let k = 0; k < P; k++) if (!palette[k].dark && palette[k].n > 0.08 * inkCount && (lead < 0 || palette[k].n > palette[lead].n)) lead = k
  const bright = lead >= 0 // the drawing has a colour of its own; otherwise it is all dark ink
  const given = (colors || []).map(parseColour).filter(Boolean)
  let main
  const pick = given.find((c) => Math.max(...brighten(c, 150)) >= 110) // black stays black however much it is brightened
  if (bright) main = palette[lead].c
  else if (pick) main = brighten(pick, 150)
  else if (palette.length && Math.max(...palette[0].c) - Math.min(...palette[0].c) >= 14) main = brighten(palette[0].c, 150)
  else main = TOY_COLOURS[(inkCount * 7 + area * 13 + W * 31 + H) % TOY_COLOURS.length]
  // Every part keeps the colour it was drawn with: an area takes the colour of the ink around it, a little
  // lighter, and the sides of the body take the colour of the nearest stroke. Dark ink colours its own part
  // too (dark legs under an orange body), unless the whole drawing is dark ink: then it is trim on the main colour.
  const tintOf = (c) => mix(c, [255, 250, 240], 0.34)
  const own = (e) => (e.dark ? (bright ? e.c.map((v, i) => Math.max(v, [46, 50, 58][i])) : main) : e.c)
  const tint = tintOf(main), edge = main
  const tints = [tint, ...palette.map((e) => tintOf(own(e)))], edges = [main, ...palette.map(own)]
  // 0 = main colour, 1 + k = palette colour k; grown outwards so that strokes and the rim take the colour beside them
  const spread = (map, rounds) => {
    for (let round = 0; round < rounds; round++) {
      for (let y = 1; y < H - 1; y++) for (let x = 1, i = y * W + 1; x < W - 1; x++, i++) {
        if (map[i] !== 255) continue
        const v = map[i - 1] < 128 ? map[i - 1] : map[i + 1] < 128 ? map[i + 1] : map[i - W] < 128 ? map[i - W] : map[i + W] < 128 ? map[i + W] : 255
        if (v !== 255) map[i] = 254 - v // marked, so one round grows one pixel
      }
      for (let i = 0; i < n; i++) if (map[i] > 127 && map[i] !== 255) map[i] = 254 - map[i]
    }
    return map
  }
  const tintAt = new Uint8Array(n).fill(255), rimAt = new Uint8Array(n).fill(255)
  for (let i = 0; i < n; i++) {
    if (zone[i]) { const k = zoneColour[zone[i]]; tintAt[i] = k < 0 || k === lead || (palette[k].dark && !bright) ? 0 : k + 1 }
    if (inkPal[i] >= 0) rimAt[i] = inkPal[i] === lead ? 0 : inkPal[i] + 1
  }
  spread(tintAt, 3)
  spread(rimAt, 9)

  // How much of the side colour each pixel gets: all of it where the body turns away steeply, and outside.
  // The flat projection would smear the strokes into stripes down the sides, so the sides are one plain colour.
  const side = new Float32Array(n)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x
    if (!shape[i] || x < 1 || y < 1 || x > W - 2 || y > H - 2) { side[i] = 2; continue }
    const gx = (B[i + 1] - B[i - 1]) * 0.5, gy = (B[i + W] - B[i - W]) * 0.5
    side[i] = Math.min(2, Math.sqrt(gx * gx + gy * gy) / 1.4) // 1 at about 55 degrees
  }
  const sideSoft = boxBlur(side, W, H, 1)

  mark('side')
  // texture: the player's strokes over those colours
  const q = Math.min(576 / Math.max(W, H), 4), TW = Math.round(W * q), TH = Math.round(H * q)
  const tex = canvas(TW, TH), tg = tex.getContext('2d', { willReadFrequently: true })
  tg.drawImage(img, src[0], src[1], src[2], src[3], 0, 0, TW, TH)
  const im = tg.getImageData(0, 0, TW, TH), p = im.data
  mark('tex-read')
  // Ink coverage per pixel. A soft stroke edge is ink mixed with paper: its coverage is its distance from the
  // paper colour relative to the strongest ink nearby (found on the small working image), and its true colour is
  // found by taking the paper back out.
  const paperRGB = [bg.r, bg.g, bg.b]
  mark('tex-peak')
  // steepness 0..2 in 256 steps: share of the side colour, and how much ink survives
  const sideAt = new Float32Array(257), inkAt2 = new Float32Array(257)
  for (let k = 0; k <= 256; k++) { sideAt[k] = smooth((k / 128 - 0.55) / 0.6); inkAt2[k] = 1 - smooth((k / 128 - 0.85) / 0.6) }
  const xi = new Int32Array(TW), xf = new Float32Array(TW)
  for (let k = 0; k < TW; k++) { const x = clamp((k + 0.5) / q - 0.5, 0, W - 1.001); xi[k] = x | 0; xf[k] = x - xi[k] }
  const [p0, p1, p2] = paperRGB, S = sideSoft
  for (let j = 0, i = 0; j < TH; j++) {
    const y = clamp((j + 0.5) / q - 0.5, 0, H - 1.001), yi = y | 0, fy = y - yi, r0 = yi * W, r1 = r0 + W
    for (let k = 0; k < TW; k++, i += 4) {
      const a0 = xi[k], fx = xf[k]
      const steep = (S[r0 + a0] * (1 - fx) + S[r0 + a0 + 1] * fx) * (1 - fy) + (S[r1 + a0] * (1 - fx) + S[r1 + a0 + 1] * fx) * fy
      const u = steep >= 2 ? 256 : (steep * 128) | 0, keep = inkAt2[u], alpha = p[i + 3]
      p[i + 3] = 255
      const here = (fy < 0.5 ? r0 : r1) + (fx < 0.5 ? a0 : a0 + 1), rim = rimAt[here], ed = edges[rim === 255 ? 0 : rim], e0 = ed[0], e1 = ed[1], e2 = ed[2]
      if (keep === 0) { p[i] = e0; p[i + 1] = e1; p[i + 2] = e2; continue } // the side, or outside the shape
      const e = sideAt[u], at = tintAt[here], tn = at !== 255 ? tints[at] : rim === 255 ? tints[0] : ed // a loose stroke lies on its own colour
      const b0 = tn[0] + (e0 - tn[0]) * e, b1 = tn[1] + (e1 - tn[1]) * e, b2 = tn[2] + (e2 - tn[2]) * e
      let a = 0, cover = 1
      if (bg.clear) a = alpha / 255
      else {
        const top = Math.max(peak[r0 + a0], peak[r0 + a0 + 1], peak[r1 + a0], peak[r1 + a0 + 1])
        if (top >= 0.06) {
          const d = (alpha / 255) * Math.max(Math.abs(p[i] - p0), Math.abs(p[i + 1] - p1), Math.abs(p[i + 2] - p2)) / 255
          cover = Math.min(1, d / top); a = cover * Math.min(1, (top - 0.05) / 0.17)
        }
      }
      a *= keep
      if (a <= 0) { p[i] = b0; p[i + 1] = b1; p[i + 2] = b2; continue }
      let r = p[i], g = p[i + 1], b = p[i + 2]
      if (cover < 1 && cover > 0.12) { const v = 1 / cover; r = clamp(p0 + (r - p0) * v, 0, 255); g = clamp(p1 + (g - p1) * v, 0, 255); b = clamp(p2 + (b - p2) * v, 0, 255) }
      // dark ink reads as charcoal trim, not as black
      const hi = r > g ? (r > b ? r : b) : g > b ? g : b
      if (hi < 110) { const w = Math.min(1, (110 - hi) / 60); r += (46 + 0.5 * r - r) * w; g += (50 + 0.5 * g - g) * w; b += (58 + 0.5 * b - b) * w }
      p[i] = b0 + (r - b0) * a; p[i + 1] = b1 + (g - b1) * a; p[i + 2] = b2 + (b - b2) * a
    }
  }
  mark('tex-loop')
  tg.putImageData(im, 0, 0)

  mark('texture')
  return { T, W, H, L, shape, D, B, dInk, bb, area, open, joined, main, tint, edge, tex, img, src, bg }
}

/**
 * Plush body of a silhouette: the union of the balls that fit inside it (centres on the ridge of the distance
 * field). A round blob becomes a ball, a limb becomes a tube. Returns the half thickness in pixels.
 */
function balloon(D, W, H) {
  const B = new Float32Array(W * H)
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const i = y * W + x, r = D[i]
    if (r < 1) continue
    const gx = (D[i + 1] - D[i - 1]) * 0.5, gy = (D[i + W] - D[i - W]) * 0.5
    if (gx * gx + gy * gy > 0.62 || ((x + y) & 1 && r > 4)) continue // only ridge pixels carry a ball
    const r2 = r * r, R = Math.ceil(r)
    const ya = Math.max(0, y - R), yb = Math.min(H - 1, y + R), xa = Math.max(0, x - R), xb = Math.min(W - 1, x + R)
    for (let yy = ya; yy <= yb; yy++) {
      const v0 = r2 - (yy - y) * (yy - y)
      for (let xx = xa, j = yy * W + xa; xx <= xb; xx++, j++) {
        const v = v0 - (xx - x) * (xx - x)
        if (v > B[j]) B[j] = v
      }
    }
  }
  for (let i = 0; i < B.length; i++) B[i] = Math.sqrt(B[i])
  return B
}

// ---------------------------------------------------------------- inflate

/**
 * Puffy cushion from the silhouette. A grid is laid over the shape; outline vertices are slid onto the true
 * outline and shared by the front and the back, so the mesh is closed and its edge is round.
 * Returns vertices in drawing pixels: x, y (image, down) and h (half thickness).
 */
function inflate(art, wantTris = 4400) {
  const { W, H, D, bb, area } = art
  const c = clamp(Math.sqrt(area / (wantTris / 4)), 1.25, 9)
  const ox = bb.x0 - 1.5 * c, oy = bb.y0 - 1.5 * c
  const Gx = Math.ceil((bb.x1 - bb.x0 + 1 + 3 * c) / c), Gy = Math.ceil((bb.y1 - bb.y0 + 1 + 3 * c) / c)
  const nx = Gx + 1, N = nx * (Gy + 1)
  const inside = new Uint8Array(N), ang = new Uint8Array(N)
  for (let j = 0; j <= Gy; j++) for (let i = 0; i <= Gx; i++) inside[j * nx + i] = sample(D, W, H, ox + i * c, oy + j * c) > 0.5 ? 1 : 0
  const tris = []
  for (let j = 0; j < Gy; j++) for (let i = 0; i < Gx; i++) {
    const a = j * nx + i, b = a + 1, d = a + nx, e = d + 1
    const k = inside[a] + inside[b] + inside[d] + inside[e]
    if (k === 4) {
      if ((i + j) & 1) tris.push(a, b, e, a, e, d); else tris.push(a, b, d, b, e, d)
      ang[a] += 2; ang[b] += 2; ang[d] += 2; ang[e] += 2
    } else if (k === 3) {
      if (!inside[a]) { tris.push(b, e, d); ang[e] += 2; ang[b]++; ang[d]++ }
      else if (!inside[b]) { tris.push(a, e, d); ang[d] += 2; ang[a]++; ang[e]++ }
      else if (!inside[d]) { tris.push(a, b, e); ang[b] += 2; ang[a]++; ang[e]++ }
      else { tris.push(a, b, d); ang[a] += 2; ang[b]++; ang[d]++ }
    }
  }
  if (tris.length < 9) return null

  const X = new Float32Array(N), Y = new Float32Array(N), Hh = new Float32Array(N)
  for (let j = 0; j <= Gy; j++) for (let i = 0; i <= Gx; i++) {
    const id = j * nx + i
    let x = ox + i * c, y = oy + j * c
    if (ang[id] && ang[id] < 8) {
      // outline vertex: walk down the distance field onto the outline
      const sx = x, sy = y
      for (let it = 0; it < 3; it++) {
        const d0 = sample(D, W, H, x, y) - 0.5
        const gx = (sample(D, W, H, x + 1, y) - sample(D, W, H, x - 1, y)) * 0.5
        const gy = (sample(D, W, H, x, y + 1) - sample(D, W, H, x, y - 1)) * 0.5
        const g2 = Math.max(0.25, gx * gx + gy * gy)
        x -= (d0 * gx) / g2; y -= (d0 * gy) / g2
        const m = Math.hypot(x - sx, y - sy)
        if (m > 0.8 * c) { x = sx + ((x - sx) * 0.8 * c) / m; y = sy + ((y - sy) * 0.8 * c) / m }
      }
    } else if (ang[id] === 8) {
      // plush: as deep as the body is wide here, and never thinner than the distance to the outline
      Hh[id] = Math.max(sample(art.B, W, H, x, y), 0.8 * (sample(D, W, H, x, y) - 0.5), 0.35 * c)
    }
    X[id] = x; Y[id] = y
  }
  // Soften the outline, so that shaky lines look like soft clay: each outline vertex moves towards its two
  // neighbours along the outline. A thin part keeps its width, because its two sides are smoothed separately.
  const once = new Map()
  for (let t = 0; t < tris.length; t += 3) for (let e = 0; e < 3; e++) {
    const a = tris[t + e], b = tris[t + ((e + 1) % 3)], key = a < b ? a * N + b : b * N + a
    once.set(key, (once.get(key) || 0) + 1)
  }
  const beside = new Int32Array(2 * N).fill(-1)
  for (const [key, uses] of once) {
    if (uses !== 1) continue
    const a = Math.floor(key / N), b = key % N
    for (const [u, v] of [[a, b], [b, a]]) {
      if (beside[2 * u] === -1) beside[2 * u] = v
      else if (beside[2 * u + 1] === -1) beside[2 * u + 1] = v
      else beside[2 * u] = -2 // a pinch point with more than two neighbours stays where it is
    }
  }
  for (let pass = 0; pass < 2; pass++) {
    const sx = X.slice(), sy = Y.slice()
    for (let id = 0; id < N; id++) {
      const p = beside[2 * id], q = beside[2 * id + 1]
      if (p < 0 || q < 0) continue
      sx[id] = 0.5 * X[id] + 0.25 * (X[p] + X[q]); sy[id] = 0.5 * Y[id] + 0.25 * (Y[p] + Y[q])
    }
    X.set(sx); Y.set(sy)
  }
  const tmp = new Float32Array(N)
  for (let pass = 0; pass < 2; pass++) {
    for (let id = 0; id < N; id++) if (ang[id] === 8) tmp[id] = 0.5 * Hh[id] + 0.125 * (Hh[id - 1] + Hh[id + 1] + Hh[id - nx] + Hh[id + nx])
    for (let id = 0; id < N; id++) if (ang[id] === 8) Hh[id] = tmp[id]
  }
  let T = 1e-3
  for (let id = 0; id < N; id++) if (Hh[id] > T) T = Hh[id]

  // compact: outline vertices once, inner vertices twice (front, back)
  const front = new Int32Array(N).fill(-1), back = new Int32Array(N).fill(-1)
  const vx = [], vy = [], vh = []
  for (let id = 0; id < N; id++) {
    if (!ang[id]) continue
    front[id] = back[id] = vx.length
    vx.push(X[id]); vy.push(Y[id]); vh.push(Hh[id])
    if (ang[id] === 8) { back[id] = vx.length; vx.push(X[id]); vy.push(Y[id]); vh.push(-Hh[id]) }
  }
  return { vx, vy, vh, tris, front, back, T, cell: c }
}

// ---------------------------------------------------------------- physics side

/** Rest pose from a scratch MjData, so the live racer is never touched. */
function restPose(racer) {
  const { mj, model } = racer
  const copy = (d) => ({ xpos: Float64Array.from(d.xpos), xquat: Float64Array.from(d.xquat), gpos: Float64Array.from(d.geom_xpos), gmat: Float64Array.from(d.geom_xmat) })
  let d = null
  try {
    d = new mj.MjData(model)
    mj.mj_resetData(model, d)
    mj.mj_forward(model, d)
    return copy(d)
  } catch (e) {
    return copy(racer.data)
  } finally {
    try { if (d) d.delete() } catch (e) { /* nothing to free */ }
  }
}

const ONE = new THREE.Vector3(1, 1, 1)
function bodyMatrix(xpos, xquat, b, out, q, p) {
  p.set(xpos[3 * b], xpos[3 * b + 1], xpos[3 * b + 2])
  q.set(xquat[4 * b + 1], xquat[4 * b + 2], xquat[4 * b + 3], xquat[4 * b])
  return out.compose(p, q, ONE)
}

function describe(racer, rest) {
  const { model } = racer
  const nb = Math.min(racer.meta && racer.meta.bodies ? racer.meta.bodies : model.nbody, model.nbody)
  const parts = (racer.parts || racer.shapes()).filter((s) => s.body > 0 && s.body < nb)
  const grow = (box, s) => {
    const g = s.geom, e = rest.gmat, half = s.kind === 'sphere' ? 0 : s.halfLength
    const cx = rest.gpos[3 * g], cz = rest.gpos[3 * g + 2]
    const ex = Math.abs(e[9 * g + 2]) * half + s.radius, ez = Math.abs(e[9 * g + 8]) * half + s.radius
    box.x0 = Math.min(box.x0, cx - ex); box.x1 = Math.max(box.x1, cx + ex)
    box.z0 = Math.min(box.z0, cz - ez); box.z1 = Math.max(box.z1, cz + ez)
  }
  const empty = () => ({ x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity })
  const all = empty(), torso = empty()
  for (const s of parts) { grow(all, s); if (s.body === 1) grow(torso, s) }
  const parent = model.body_parentid
  const legs = []
  if (racer.meta && racer.meta.legs > 0) {
    for (let b = 2; b < nb; b++) {
      if (parent[b] !== 1) continue
      let knee = -1
      for (let k = b + 1; k < nb; k++) if (parent[k] === b) { knee = k; break }
      if (knee < 0) continue
      const foot = parts.find((s) => s.body === knee && s.kind === 'sphere')
      const hip = [rest.xpos[3 * b], rest.xpos[3 * b + 1], rest.xpos[3 * b + 2]]
      const kn = [rest.xpos[3 * knee], rest.xpos[3 * knee + 1], rest.xpos[3 * knee + 2]]
      const ft = foot ? [rest.gpos[3 * foot.geom], rest.gpos[3 * foot.geom + 1], rest.gpos[3 * foot.geom + 2]] : [2 * kn[0] - hip[0], 2 * kn[1] - hip[1], 2 * kn[2] - hip[2]]
      legs.push({ upper: b, lower: knee, hip, knee: kn, foot: ft })
    }
  }
  let chain = null
  if (!legs.length) {
    chain = [1]
    for (let b = 2; b < nb; b++) if (parent[b] === chain[chain.length - 1]) chain.push(b)
  }
  const main = parts.find((s) => s.body === 1 && s.kind !== 'sphere') || parts[0]
  return { nb, parts, all, torso, legs, chain, radius: main ? main.radius : 0.15 }
}

/** Plain clay legs for the physics legs in `bodies` (all when null), as one skinned mesh in the rest pose.
 *  haunches: [hip, point of the drawing] pairs, for hips that hang in the air beside an open drawing. */
function clayLegs(body, rest, colA, colB, bodies, tuck, haunches = []) {
  const pos = [], nor = [], col = [], idx = [], bone = []
  const m = new THREE.Matrix4(), up = new THREE.Matrix4().makeRotationX(Math.PI / 2)
  const keep = (geo, base, c, b) => {
    const P = geo.attributes.position, Nn = geo.attributes.normal, ix = geo.index.array
    for (let i = 0; i < P.count; i++) {
      pos.push(P.getX(i), P.getY(i), P.getZ(i)); nor.push(Nn.getX(i), Nn.getY(i), Nn.getZ(i))
      col.push(c.r, c.g, c.b); bone.push(b, 0, 0, 0)
    }
    for (let i = 0; i < ix.length; i++) idx.push(base + ix[i])
    geo.dispose()
  }
  for (const s of body.parts) {
    if (s.body < 2 || (bodies && !bodies.has(s.body))) continue
    const ball = s.kind === 'sphere'
    const R = ball ? clamp(s.radius * 0.85, 0.045, 0.075) : clamp(s.radius, 0.032, 0.05)
    const geo = ball ? new THREE.SphereGeometry(R, 12, 8) : new THREE.CapsuleGeometry(R, 2 * s.halfLength, 4, 10)
    const e = rest.gmat, k = 9 * s.geom, p = rest.gpos, g = 3 * s.geom
    m.set(e[k], e[k + 1], e[k + 2], p[g], e[k + 3], e[k + 4], e[k + 5], p[g + 1], e[k + 6], e[k + 7], e[k + 8], p[g + 2], 0, 0, 0, 1)
    geo.applyMatrix4(up).applyMatrix4(m)
    const base = pos.length / 3, P = geo.attributes.position, Nn = geo.attributes.normal, c = ball ? colB : colA
    if (tuck) {
      // flat legs in the middle of the cushion: they show only where they come out underneath
      const cy = p[g + 1], side = Math.sign(cy)
      for (let i = 0; i < P.count; i++) {
        P.setY(i, side * tuck + 0.5 * (P.getY(i) - cy))
        const nx = Nn.getX(i), ny = Nn.getY(i) * 2, nz = Nn.getZ(i), l = Math.hypot(nx, ny, nz) || 1
        Nn.setXYZ(i, nx / l, ny / l, nz / l)
      }
    }
    keep(geo, base, c, s.body)
  }
  const from = new THREE.Vector3(), to = new THREE.Vector3(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0)
  for (const [hip, end] of haunches) {
    from.fromArray(hip); to.fromArray(end)
    const long = from.distanceTo(to), geo = new THREE.CapsuleGeometry(0.05, long, 4, 10)
    q.setFromUnitVectors(Y, to.clone().sub(from).normalize())
    geo.applyQuaternion(q).translate((from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2)
    keep(geo, pos.length / 3, colA, 1)
  }
  if (!idx.length) return null
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(bone, 4))
  const w = new Float32Array((pos.length / 3) * 4)
  for (let i = 0; i < w.length; i += 4) w[i] = 1
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(w, 4))
  geo.setIndex(idx)
  return geo
}

/**
 * True when the drawing looks towards image-left. An animal's head end reaches higher and carries more of the
 * top half; a legless one is thicker at the head; a car has its cabin towards the back.
 */
function facesLeft(art, legless, wheeled) {
  const { W, shape, bb } = art
  const w = bb.x1 - bb.x0 + 1, h = bb.y1 - bb.y0 + 1, midY = (bb.y0 + bb.y1) / 2
  let topL = bb.y1, topR = bb.y1, upL = 0, upR = 0, allL = 0, allR = 0
  for (let y = bb.y0; y <= bb.y1; y++) for (let x = bb.x0; x <= bb.x1; x++) {
    if (!shape[y * W + x]) continue
    const u = (x - bb.x0) / w
    if (u < 0.25) { if (y < topL) topL = y } else if (u > 0.75) { if (y < topR) topR = y }
    if (u < 0.4) { allL++; if (y < midY) upL++ } else if (u > 0.6) { allR++; if (y < midY) upR++ }
  }
  const high = (topL - topR) / h // > 0: the right end is higher
  const top = (upR - upL) / Math.max(1, upR + upL), mass = (allR - allL) / Math.max(1, allR + allL)
  // an animal carries its head high at the front; a car carries its cabin towards the back
  const score = wheeled ? -0.5 * top : legless ? 0.6 * high + mass : high + 0.5 * top
  return score < -0.1
}

/**
 * Drawn legs and wheels: the pieces hanging below the hip line (the lowest wide row of the silhouette).
 * Tall narrow pieces that reach the bottom are legs; short wide ones are wheels.
 */
function findLegs(art) {
  const { W, shape, bb } = art
  const dw = bb.x1 - bb.x0 + 1, dh = bb.y1 - bb.y0 + 1
  const widest = (y) => {
    let run = 0, best = 0
    for (let x = bb.x0; x <= bb.x1 + 1; x++) {
      if (x <= bb.x1 && shape[y * W + x]) run++
      else { if (run > best) best = run; run = 0 }
    }
    return best
  }
  let yHip = -1
  for (let y = bb.y1; y >= bb.y0 && yHip < 0; y--) if (widest(y) > 0.36 * dw) yHip = y
  if (yHip >= 0 && bb.y1 - yHip >= 6) {
    // a slanted belly leaves a sliver of body under that row, tying the legs together: move down past it,
    // to where the rows are no wider than the legs are further down
    const below = []
    for (let y = yHip + 1; y <= bb.y1; y++) below.push(widest(y))
    const lower = below.slice(Math.floor(0.4 * below.length)).sort((p, q) => p - q), typical = lower[lower.length >> 1]
    let skip = 0
    while (skip < 0.5 * below.length && below[skip] > 1.35 * typical + 2) skip++
    yHip += skip
  }
  const out = { yHip: yHip < 0 ? bb.y1 : yHip, legH: 0, legs: [], wheels: [] }
  const legH = bb.y1 - out.yHip
  if (yHip < 0 || legH < 6 || legH < 0.1 * dh) return out
  out.legH = legH
  const seen = new Uint8Array(W * legH), stack = []
  const at = (x, y) => (y - yHip - 1) * W + x
  for (let y0 = yHip + 1; y0 <= Math.min(yHip + 2, bb.y1); y0++) for (let x0 = bb.x0; x0 <= bb.x1; x0++) {
    if (!shape[y0 * W + x0] || seen[at(x0, y0)]) continue
    const lo = new Int16Array(legH).fill(W), hi = new Int16Array(legH).fill(-1), cnt = new Int16Array(legH)
    let area = 0, bottom = y0
    seen[at(x0, y0)] = 1
    stack.push(x0, y0)
    while (stack.length) {
      const py = stack.pop(), px = stack.pop(), r = py - yHip - 1
      area++
      cnt[r]++
      if (px < lo[r]) lo[r] = px
      if (px > hi[r]) hi[r] = px
      if (py > bottom) bottom = py
      for (let d = 0; d < 4; d++) {
        const qx = px + (d === 0 ? 1 : d === 1 ? -1 : 0), qy = py + (d === 2 ? 1 : d === 3 ? -1 : 0)
        if (qx < bb.x0 || qx > bb.x1 || qy <= yHip || qy > bb.y1 || !shape[qy * W + qx] || seen[at(qx, qy)]) continue
        seen[at(qx, qy)] = 1
        stack.push(qx, qy)
      }
    }
    const height = bottom - yHip, width = area / height
    let sum = 0
    for (let r = 0; r < height; r++) sum += (lo[r] + hi[r] + 1) / 2
    const piece = { lo, hi, height, bottom, width, cx: sum / height }
    // a leg is one plain column: a piece that forks (a stick figure's arms and legs, a bird's toes) is not
    let plain = 0
    for (let r = 0; r < height; r++) if (cnt[r] >= 0.8 * (hi[r] - lo[r] + 1) && hi[r] - lo[r] + 1 <= 3 * width) plain++
    if (height >= 0.45 * legH && bottom >= bb.y1 - 0.4 * legH && height >= 1.15 * width) { if (plain >= 0.75 * height) out.legs.push(piece) }
    else if (height >= 0.3 * legH && width >= 0.08 * dw && height < 1.15 * width) out.wheels.push(piece)
  }
  return out
}

/** Circles for the wheel pieces: fitted to the arc below the body, kept when ink runs round most of the rim. */
function fitWheels(art, found) {
  const out = [], dw = art.bb.x1 - art.bb.x0 + 1
  for (const p of found.wheels) {
    const est = []
    for (let r = 0; r < p.height; r++) {
      const t = p.height - r - 0.5, hw = (p.hi[r] - p.lo[r] + 1) / 2
      if (t >= 0.25 * p.height && p.hi[r] >= p.lo[r]) est.push((hw * hw + t * t) / (2 * t))
    }
    if (est.length < 2) continue
    est.sort((a, b) => a - b)
    const r = est[est.length >> 1], cx = p.cx, cy = p.bottom + 1 - r
    if (r < 0.09 * dw || r > 0.32 * dw) continue // too small to be a wheel worth rolling, or too big to be one
    // round, not square: the piece must follow the circle's arc
    let off = 0, rows = 0
    for (let k = 0; k < p.height; k++) {
      const t = p.height - k - 0.5
      if (t < 0.15 * p.height || p.hi[k] < p.lo[k]) continue
      off += Math.abs((p.hi[k] - p.lo[k] + 1) / 2 - Math.sqrt(Math.max(0, 2 * r * t - t * t))); rows++
    }
    if (!rows) continue
    let on = 0
    for (let k = 0; k < 24; k++) {
      const a = (k / 24) * Math.PI * 2
      if (sample(art.dInk, art.W, art.H, cx + (r - 2) * Math.cos(a), cy + (r - 2) * Math.sin(a)) < 3.2) on++
    }
    const miss = off / rows / r
    if (miss <= 0.25 && on >= 12) out.push({ cx, cy, r, sure: miss <= 0.13 && on >= 17 })
  }
  // a clear wheel vouches for a rougher one of about the same size: cars have matching wheels
  const sure = out.filter((d) => d.sure)
  return out.filter((d) => d.sure || sure.some((q) => Math.abs(d.r - q.r) < 0.35 * q.r))
}

/**
 * Wheel discs as one geometry: a rounded tyre on each side of the body per wheel, each wheel on its own bone.
 * The faces show the drawn wheel, cut from the drawing into a small atlas.
 */
function wheelDiscs(art, wheels, sgn, firstBone) {
  const n = wheels.length, tile = 128, zoom = 1.12
  const atlas = canvas(n * tile, tile), g = atlas.getContext('2d', { willReadFrequently: true })
  const k = art.src[2] / art.W // source pixels per working pixel
  wheels.forEach((w, i) => {
    const half = zoom * w.r * k
    g.drawImage(art.img, art.src[0] + w.cx * k - half, art.src[1] + w.cy * k - half, 2 * half, 2 * half, i * tile, 0, tile, tile)
  })
  const im = g.getImageData(0, 0, n * tile, tile), p = im.data
  // tyre colour: the ink found along the drawn rim; kept as a plain patch in the corner of each tile
  const tyre = wheels.map((w, i) => {
    const sum = [0, 0, 0]
    let cnt = 0
    for (let a = 0; a < 48; a++) for (const f of [0.78, 0.84, 0.9]) {
      const x = Math.round(i * tile + tile / 2 + ((f * tile) / (2 * zoom)) * Math.cos(a * 0.1309)), y = Math.round(tile / 2 + ((f * tile) / (2 * zoom)) * Math.sin(a * 0.1309))
      const j = 4 * (y * n * tile + x)
      if (inkAt(p, j, art.bg) > 0.6) { sum[0] += p[j]; sum[1] += p[j + 1]; sum[2] += p[j + 2]; cnt++ }
    }
    return cnt ? sum.map((v) => v / cnt) : mix(art.main, [0, 0, 0], 0.3)
  })
  for (let i = 0; i < p.length; i += 4) {
    const a = inkAt(p, i, art.bg)
    for (let c = 0; c < 3; c++) p[i + c] = art.tint[c] + (p[i + c] - art.tint[c]) * a
    p[i + 3] = 255
  }
  g.putImageData(im, 0, 0)
  tyre.forEach((c, i) => { g.fillStyle = hex(c); g.fillRect(i * tile, 0, 10, 10) })

  const pos = [], nor = [], uv = [], idx = [], bone = []
  wheels.forEach((w, i) => {
    const R = w.radius, half = clamp(0.38 * R, 0.045, 0.13), b = 0.45 * half
    const profile = [[0.001, -half], [R - b, -half], [R, -half + b], [R, half - b], [R - b, half], [0.001, half]].map(([x, y]) => new THREE.Vector2(x, y))
    for (const side of [-1, 1]) {
      const geo = new THREE.LatheGeometry(profile, 22) // its axis is y: the axle
      const P = geo.attributes.position, Nn = geo.attributes.normal, base = pos.length / 3
      for (let v = 0; v < P.count; v++) {
        const x = P.getX(v), y = P.getY(v), z = P.getZ(v)
        pos.push(w.x + x, side * (w.out - half) + y, w.z + z)
        nor.push(Nn.getX(v), Nn.getY(v), Nn.getZ(v))
        // the tread takes the tyre colour, the faces the drawn wheel
        const tread = v % profile.length === 2 || v % profile.length === 3
        if (tread) uv.push((i + 5 / tile) / n, 1 - 5 / tile)
        else uv.push((i + 0.5 + (sgn * x) / (2 * zoom * R)) / n, 0.5 + z / (2 * zoom * R))
        bone.push(firstBone + i, 0, 0, 0)
      }
      const ix = geo.index.array
      for (let v = 0; v < ix.length; v++) idx.push(base + ix[v])
      geo.dispose()
    }
  })
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(bone, 4))
  const wts = new Float32Array((pos.length / 3) * 4)
  for (let i = 0; i < wts.length; i += 4) wts[i] = 1
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(wts, 4))
  geo.setIndex(idx)
  return { geo, atlas }
}

// ---------------------------------------------------------------- bind

function bind(art, plan, racer) {
  const rest = restPose(racer)
  const body = describe(racer, rest)
  if (body.nb < 2 || !body.parts.length) return null
  const mesh = inflate(art)
  if (!mesh) return null
  const { vx, vy, vh } = mesh, nv = vx.length
  const legless = !body.legs.length
  // wheels are for vehicles only: round hooves, paws and letters are not wheels
  const found = findLegs(art), discs = legless || art.joined || !isVehicle(plan, racer) ? [] : fitWheels(art, found)
  const mirror = facesLeft(art, legless, discs.length > 0), sgn = mirror ? -1 : 1
  const bb = art.bb, dw = bb.x1 - bb.x0 + 1, dh = bb.y1 - bb.y0 + 1
  const pcx = (bb.x0 + bb.x1 + 1) / 2, pBottom = bb.y1 + 1
  const ground = body.all.z0
  const pos = new Float32Array(3 * nv), uv = new Float32Array(2 * nv)
  const skinIndex = new Uint16Array(4 * nv), skinWeight = new Float32Array(4 * nv)
  const weigh = (v, b0, w0, b1 = 0, w1 = 0, b2 = 0, w2 = 0) => {
    skinIndex[4 * v] = b0; skinIndex[4 * v + 1] = b1; skinIndex[4 * v + 2] = b2
    skinWeight[4 * v] = w0; skinWeight[4 * v + 1] = w1; skinWeight[4 * v + 2] = w2
  }
  // Depth, in metres of half thickness per pixel. A balloon would be as deep as it is wide (factor s); the body
  // should be about as deep as the physics torso, and a compact drawing at least 55% as deep as it is tall.
  const compact = art.area > 0.42 * dw * dh
  const thickness = (s) => {
    const natural = mesh.T * s
    const want = Math.max(body.radius, compact ? 0.275 * dh * s : 0, Math.min(natural, 1.7 * body.radius))
    return clamp(Math.min(want, 0.45), 0.5 * natural, 3 * natural) / mesh.T
  }
  const mass = 1.05 / Math.sqrt(dw * dh) // metres per pixel that give every toy a similar visual size
  let mode, s, cx, clay = null, tuck = null, spine = null, rolling = []
  const haunches = []
  const debug = { box: body.all, dw, dh, T: art.T }

  if (legless) {
    mode = 'chain'
    s = Math.min((1.06 * (body.all.x1 - body.all.x0)) / dw, 1.25 / dh, 1.3 * mass)
    cx = (body.all.x0 + body.all.x1) / 2
    const depth = thickness(s)
    const ch = body.chain && body.chain.length > 1 ? body.chain : null
    const x1 = ch ? rest.xpos[3 * ch[0]] : 0, seg = ch ? Math.abs(rest.xpos[3 * ch[1]] - x1) || 0.2 : 1
    // a tall drawing would crumple when the chain arches, so part of it rides a steady extra bone: the chain's average
    const stiff = clamp((dh * s - 0.3) / 0.7, 0, 0.6), mid = body.nb
    spine = ch
    for (let v = 0; v < nv; v++) {
      const x = cx + sgn * (vx[v] - pcx) * s
      pos[3 * v] = x; pos[3 * v + 1] = vh[v] * depth; pos[3 * v + 2] = ground + (pBottom - vy[v]) * s
      if (!ch) { weigh(v, 1, 1); continue }
      const u = clamp((x1 - seg / 2 - x) / seg, 0, ch.length - 1.001), k = Math.floor(u), f = smooth(u - k)
      weigh(v, ch[k], (1 - stiff) * (1 - f), ch[k + 1], (1 - stiff) * f, mid, stiff)
    }
  } else {
    const hipZ = body.legs.reduce((a, l) => a + l.hip[2], 0) / body.legs.length, legLen = Math.max(0.05, hipZ - ground)
    const yHip = found.yHip
    const brief = (l) => [l.cx | 0, l.height, +l.width.toFixed(1)]
    Object.assign(debug, { yHip, legH: found.legH, legs: found.legs.map(brief), wheels: found.wheels.map(brief), hipZ, legLen })
    // physics legs by station, front first; within a station left (+y) first
    const stations = []
    for (const l of body.legs) {
      let st = stations.find((q) => Math.abs(q.x - l.hip[0]) < 0.02)
      if (!st) stations.push((st = { x: l.hip[0], legs: [] }))
      st.legs.push(l)
    }
    stations.sort((p, q) => q.x - p.x)
    stations.forEach((st) => st.legs.sort((p, q) => q.hip[1] - p.hip[1]))
    const G = stations.length, stationX = stations.reduce((a, st) => a + st.x, 0) / G
    const fwd = (piece) => sgn * (piece.cx - pcx) // pixels ahead of the drawing's centre
    // drawn pieces into G groups, front first, cut at the widest gaps
    const group = (pieces) => {
      if (pieces.length < G) return null
      const sorted = [...pieces].sort((p, q) => fwd(q) - fwd(p))
      const cuts = sorted.slice(1).map((p, i) => [fwd(sorted[i]) - fwd(p), i + 1]).sort((p, q) => q[0] - p[0]).slice(0, G - 1).map((c) => c[1]).sort((p, q) => p - q)
      const groups = []
      let from = 0
      for (const c of [...cuts, sorted.length]) { groups.push(sorted.slice(from, c)); from = c }
      return groups
    }
    const centre = (grp) => grp.reduce((a, p) => a + fwd(p), 0) / grp.length
    // line the groups up with the stations: scale to their spread when it is close to the wanted size, then centre
    const lineUp = (groups, s0, lo, hi) => {
      let sc = s0
      if (G > 1) { const span = centre(groups[0]) - centre(groups[G - 1]); if (span > 2) sc = clamp((stations[0].x - stations[G - 1].x) / span, lo * s0, hi * s0) }
      return [sc, stationX - sc * (groups.reduce((a, g) => a + centre(g), 0) / G)]
    }

    // a body put together from separate pieces (a word, say) has no legs of its own to trust: it rides whole
    let legGroups = art.joined ? null : group(found.legs)
    if (legGroups) {
      const bodyPx = yHip - bb.y0 + 1
      const a = (body.all.x1 - body.all.x0) / dw, b = (body.all.z1 - hipZ) / bodyPx
      const s0 = Math.max(Math.min(Math.max(a, b), 1.3 * Math.min(a, b)), Math.min(mass, 2 * Math.min(a, b)))
      const longest = Math.max(...found.legs.map((l) => l.height));
      [s, cx] = lineUp(legGroups, clamp(legLen / (1.7 * longest), s0, 1.5 * s0), 0.8, 1.35)
      const bound = []
      legGroups.forEach((grp, g) => grp.forEach((piece, i) => {
        const leg = stations[g].legs[i]
        if (leg) bound.push({ piece, leg, dx: stations[g].x - (cx + s * centre(grp)), side: Math.sign(leg.hip[1]) || (i ? -1 : 1), stretch: legLen / (piece.height * s) })
      }))
      debug.bound = bound.map((q) => [+q.stretch.toFixed(2), +q.dx.toFixed(2)]); debug.s = s
      if (bound.some((q) => q.stretch > 2.8 || q.stretch < 0.55 || Math.abs(q.dx) > 0.7 * legLen)) legGroups = null
      else {
        mode = 'legs'
        const depth = thickness(s), band = Math.max(2, 0.14 * found.legH), tol = 2 * mesh.cell + 2
        const out = 0.7 * Math.abs(body.legs[0].hip[1]) // sideways, so the legs are not flat against the body
        for (let v = 0; v < nv; v++) {
          const X = vx[v], Y = vy[v]
          let x = cx + sgn * (X - pcx) * s, y = vh[v] * depth, z
          let L = null, f = 0
          if (Y > yHip - band) {
            let near = 1e9
            for (const q of bound) {
              const r = clamp(Math.round(Y) - yHip - 1, 0, q.piece.height - 1), lo = q.piece.lo[r], hi = q.piece.hi[r] + 1
              const d = X < lo ? lo - X : X > hi ? X - hi : 0
              if (d < near) { near = d; L = q }
            }
            if (near > tol) L = null
            else f = smooth((Y - (yHip - band)) / (2 * band))
          }
          if (Y <= yHip) z = hipZ + (yHip - Y) * s
          else if (L) z = hipZ - Math.min(1, (Y - yHip) / L.piece.height) * (hipZ - ground)
          else z = Math.max(ground + 0.02, hipZ - (Y - yHip) * s)
          if (L) {
            x += f * L.dx; y += f * L.side * out
            const knee = smooth((clamp((Y - yHip) / L.piece.height, 0, 1) - 0.38) / 0.24)
            weigh(v, 1, 1 - f, L.leg.upper, f * (1 - knee), L.leg.lower, f * knee)
          } else weigh(v, 1, 1)
          pos[3 * v] = x; pos[3 * v + 1] = y; pos[3 * v + 2] = z
        }
        clay = new Set() // the drawn legs are the legs: no clay ones beside them
      }
    }
    if (!legGroups) {
      // the drawing rides the torso; clay legs run underneath. Wheels sit over the legs.
      mode = 'rigid'
      const wheels = group(discs)
      const stub = wheels ? clamp(0.3 * legLen, 0.07, 0.2) : clamp(0.45 * legLen, 0.1, 0.32)
      const a = (body.all.x1 - body.all.x0) / dw, b = (body.all.z1 - ground - stub) / dh
      s = Math.max(Math.min(Math.max(a, b), 1.6 * Math.min(a, b)), Math.min(mass, 2.2 * Math.min(a, b)))
      cx = (body.all.x0 + body.all.x1) / 2
      if (wheels) { [s, cx] = lineUp(wheels, s, 0.75, 1.35); mode = 'wheels' }
      const zBottom = Math.max(ground + stub, rest.xpos[5] + 0.5 * body.radius - dh * s), depth = thickness(s)
      // tuck the clay legs inside the cushion, so they come out from underneath and never cover the drawing
      tuck = Math.min(0.3 * mesh.T * depth, 0.045)
      for (let v = 0; v < nv; v++) {
        pos[3 * v] = cx + sgn * (vx[v] - pcx) * s; pos[3 * v + 1] = vh[v] * depth; pos[3 * v + 2] = zBottom + (pBottom - vy[v]) * s
        weigh(v, 1, 1)
      }
      // an open drawing has holes where a belly should be: join each hip to the nearest thick part, not to a drawn leg or tail
      const thick = 0.45 * art.D.reduce((a, d) => Math.max(a, d), 0)
      if (!wheels) for (const { hip } of body.legs) {
        const X = pcx + (sgn * (hip[0] - cx)) / s, Y = pBottom - (hip[2] - zBottom) / s
        if (sample(art.D, art.W, art.H, X, Y) > 0.5) continue // already joined
        let best = Infinity, bx = 0, by = 0
        for (let y = bb.y0; y <= bb.y1; y++) for (let x = bb.x0; x <= bb.x1; x++) {
          if (art.D[y * art.W + x] < thick) continue
          const d = (x - X) ** 2 + (y - Y) ** 2
          if (d < best) { best = d; bx = x; by = y }
        }
        if (Math.sqrt(best) * s < 0.03) continue
        haunches.push([[hip[0], Math.sign(hip[1]) * tuck, hip[2]], [cx + sgn * (bx - pcx) * s, 0, zBottom + (pBottom - by) * s]])
      }
      debug.haunches = haunches.length
      // drawn wheels become fat discs on both sides of the body, and roll
      rolling = discs.map((d) => ({ ...d, x: cx + sgn * (d.cx - pcx) * s, z: zBottom + (pBottom - d.cy) * s, radius: d.r * s, out: 0.9 * mesh.T * depth + 0.03, angle: 0 }))
    }
  }
  for (let v = 0; v < nv; v++) { uv[2 * v] = vx[v] / art.W; uv[2 * v + 1] = 1 - vy[v] / art.H }

  const { tris, front, back } = mesh, index = new Uint32Array(2 * tris.length)
  for (let t = 0; t < tris.length; t += 3) {
    let a = tris[t], b = tris[t + 1], c = tris[t + 2]
    // a front triangle must face +y; decided in the flat drawing so that warped legs keep their winding
    const ny = sgn * ((vy[front[b]] - vy[front[a]]) * (vx[front[c]] - vx[front[a]]) - (vx[front[b]] - vx[front[a]]) * (vy[front[c]] - vy[front[a]]))
    if (ny > 0) { const x = b; b = c; c = x }
    index[2 * t] = front[a]; index[2 * t + 1] = front[b]; index[2 * t + 2] = front[c]
    index[2 * t + 3] = back[a]; index[2 * t + 4] = back[c]; index[2 * t + 5] = back[b]
  }

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(skinIndex, 4))
  geo.setAttribute('skinWeight', new THREE.BufferAttribute(skinWeight, 4))
  geo.setIndex(new THREE.BufferAttribute(index, 1))
  geo.computeVertexNormals()

  const map = new THREE.CanvasTexture(art.tex)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 4
  const felt = new THREE.MeshStandardMaterial({ map, roughness: 0.88, metalness: 0 })

  const restM = [], restInv = []
  const q = new THREE.Quaternion(), p = new THREE.Vector3(), tmp = new THREE.Matrix4()
  for (let b = 0; b < body.nb; b++) {
    const m = new THREE.Matrix4()
    if (b) bodyMatrix(rest.xpos, rest.xquat, b, m, q, p)
    restM.push(m); restInv.push(m.clone().invert())
  }
  // the steady bone of a legless body: centre of the chain, pointing from tail to head
  const mean = new THREE.Vector3(), aim = new THREE.Vector3(), aim0 = new THREE.Vector3()
  const average = (xpos) => {
    const a = 3 * spine[0], z = 3 * spine[spine.length - 1]
    mean.set(0, 0, 0)
    for (const b of spine) { mean.x += xpos[3 * b]; mean.y += xpos[3 * b + 1]; mean.z += xpos[3 * b + 2] }
    mean.multiplyScalar(1 / spine.length)
    aim.set(xpos[a] - xpos[z], xpos[a + 1] - xpos[z + 1], xpos[a + 2] - xpos[z + 2]).normalize()
  }
  if (spine) {
    average(rest.xpos)
    aim0.copy(aim)
    const m = new THREE.Matrix4().makeTranslation(mean.x, mean.y, mean.z)
    restM.push(m); restInv.push(m.clone().invert())
  }
  // one bone per wheel: it rides the torso and turns about its axle
  const firstWheel = restM.length
  for (const w of rolling) {
    const m = new THREE.Matrix4().makeTranslation(w.x, 0, w.z)
    w.local = restInv[1].clone().multiply(m)
    restM.push(m); restInv.push(m.clone().invert())
  }
  const bones = restM.map((m) => { const b = new THREE.Bone(); b.matrixAutoUpdate = false; b.matrixWorld.copy(m); return b })
  const skeleton = new THREE.Skeleton(bones, restInv)
  const object3D = new THREE.Group()
  object3D.name = 'doodle-skin'
  const meshes = [], materials = [felt]
  const add = (g, mat) => {
    const m = new THREE.SkinnedMesh(g, mat)
    m.frustumCulled = false
    m.castShadow = m.receiveShadow = true
    m.bind(skeleton, new THREE.Matrix4())
    object3D.add(m)
    meshes.push(m)
  }
  add(geo, felt)
  if (!legless && (!clay || clay.size)) {
    const col = (c) => new THREE.Color(hex(c))
    // slim legs in the drawing's own colour, feet a shade darker
    const legGeo = clayLegs(body, rest, col(mix(art.main, art.tint, 0.2)), col(mix(art.main, [0, 0, 0], 0.22)), clay, tuck, haunches)
    if (legGeo) {
      const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0 })
      materials.push(mat)
      add(legGeo, mat)
    }
  }

  let wheelMap = null
  if (rolling.length) {
    const { geo: discs, atlas } = wheelDiscs(art, rolling, sgn, firstWheel)
    wheelMap = new THREE.CanvasTexture(atlas)
    wheelMap.colorSpace = THREE.SRGBColorSpace
    const rubber = new THREE.MeshStandardMaterial({ map: wheelMap, roughness: 0.85, metalness: 0, side: THREE.DoubleSide })
    materials.push(rubber)
    add(discs, rubber)
  }

  // Floor guard. The body is bigger than the physics torso, and a crouching gait would push it through the
  // ground. A few of its lowest points (and the wheel hubs) are followed, and the body is lifted to stay above.
  const guard = []
  if (!legless) {
    const lowest = new Int32Array(14).fill(-1)
    let xa = Infinity, xb = -Infinity
    for (let v = 0; v < nv; v++) if (skinIndex[4 * v] === 1 && skinWeight[4 * v] > 0.99) { xa = Math.min(xa, pos[3 * v]); xb = Math.max(xb, pos[3 * v]) }
    for (let v = 0; v < nv; v++) {
      if (skinIndex[4 * v] !== 1 || skinWeight[4 * v] <= 0.99) continue
      const k = Math.min(13, Math.floor(((pos[3 * v] - xa) / Math.max(1e-6, xb - xa)) * 14))
      if (lowest[k] < 0 || pos[3 * v + 2] < pos[3 * lowest[k] + 2]) lowest[k] = v
    }
    const local = (x, y, z, r) => { p.set(x, y, z).applyMatrix4(restInv[1]); guard.push(p.x, p.y, p.z, r) }
    for (const v of lowest) if (v >= 0) local(pos[3 * v], pos[3 * v + 1], pos[3 * v + 2], 0)
    for (const w of rolling) local(w.x, 0, w.z, w.radius)
  }

  const data = racer.data, nb = body.nb
  const torso = new THREE.Matrix4(), turn = new THREE.Matrix4()
  let lastX = data.xpos[3]
  function update() {
    try {
      object3D.updateWorldMatrix(true, false)
      const W0 = object3D.matrixWorld, xpos = data.xpos, xquat = data.xquat
      for (let b = 1; b < nb; b++) bones[b].matrixWorld.multiplyMatrices(W0, bodyMatrix(xpos, xquat, b, tmp, q, p))
      if (spine) {
        average(xpos)
        if (aim.lengthSq() > 0.5) bones[nb].matrixWorld.multiplyMatrices(W0, tmp.compose(mean, q.setFromUnitVectors(aim0, aim), ONE))
      }
      if (guard.length) {
        const e = bodyMatrix(xpos, xquat, 1, torso, q, p).elements
        let low = Infinity
        for (let i = 0; i < guard.length; i += 4) {
          const z = e[2] * guard[i] + e[6] * guard[i + 1] + e[10] * guard[i + 2] + e[14] - guard[i + 3]
          if (z < low) low = z
        }
        if (low < 0.015) {
          e[14] += Math.min(0.015 - low, 0.8)
          bones[1].matrixWorld.multiplyMatrices(W0, torso)
        }
      }
      if (rolling.length) {
        // wheels roll with the distance travelled; a jump in x is a respawn, not a roll
        let dx = xpos[3] - lastX
        lastX = xpos[3]
        if (!(Math.abs(dx) < 0.5)) dx = 0
        for (let i = 0; i < rolling.length; i++) {
          const w = rolling[i]
          w.angle = (w.angle + dx / w.radius) % (Math.PI * 2)
          tmp.multiplyMatrices(torso, w.local).multiply(turn.makeRotationY(w.angle))
          bones[firstWheel + i].matrixWorld.multiplyMatrices(W0, tmp)
        }
      }
    } catch (e) { /* keep the last pose */ }
  }
  function dispose() {
    try {
      object3D.removeFromParent()
      meshes.forEach((m) => m.geometry.dispose())
      materials.forEach((m) => m.dispose())
      map.dispose()
      if (wheelMap) wheelMap.dispose()
      skeleton.dispose()
    } catch (e) { /* already gone */ }
  }
  update()
  const report = { mode, mirrored: mirror, open: art.open, triangles: index.length / 3, vertices: nv, ms: 0, debug }
  return { object3D, update, dispose, report }
}
