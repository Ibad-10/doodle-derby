// Doodle skin: the player's own drawing, inflated into a puffy felt toy and bound to the live MuJoCo racer.
//
//   const skin = await makeDoodleSkin(doodlePngDataUrl, plan, racer)   // null = could not build, keep the plain body
//   parent.add(skin.object3D); every frame: skin.update(); when done: skin.dispose()
//
// Space: object3D's local frame is the simulator's own (z up, x forward). The drawing plane is x-z.
// Only `three` is used. Nothing here throws: any failure returns null.
import * as THREE from 'three'

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v)
const smooth = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x) }
const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now())

export async function makeDoodleSkin(doodleDataUrl, plan, racer) {
  try {
    if (!doodleDataUrl || !racer || !racer.model || !racer.data) return null
    const img = await loadImage(doodleDataUrl)
    const t0 = now()
    const art = readDrawing(img)
    if (!art) return null
    const skin = bind(art, plan || {}, racer)
    if (skin) skin.report.ms = +(now() - t0).toFixed(1)
    return skin
  } catch (e) {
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

const hex = (c) => '#' + c.map((v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join('')
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t)

/** Ink, silhouette, colours and texture of a drawing. Works in a cropped canvas about L pixels long. */
function readDrawing(img) {
  const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height
  if (!iw || !ih) return null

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
  const n = W * H, ink = new Uint8Array(n)
  const bins = new Map()
  let inkCount = 0
  for (let i = 0; i < n; i++) {
    const a = inkAt(px, 4 * i, bg)
    if (a > 0.35) { ink[i] = 1; inkCount++ }
    if (a > 0.7) {
      const key = ((px[4 * i] >> 4) << 8) | ((px[4 * i + 1] >> 4) << 4) | (px[4 * i + 2] >> 4)
      let b = bins.get(key)
      if (!b) bins.set(key, (b = [0, 0, 0, 0]))
      b[0]++; b[1] += px[4 * i]; b[2] += px[4 * i + 1]; b[3] += px[4 * i + 2]
    }
  }
  if (inkCount < 12) return null
  const ranked = [...bins.values()].sort((p, q) => q[0] - p[0]).map((b) => ({ n: b[0], c: [b[1] / b[0], b[2] / b[0], b[3] / b[0]] }))
  const main = ranked.length ? ranked[0].c : [60, 70, 90]
  const far = (p, q) => Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) + Math.abs(p[2] - q[2])
  const other = ranked.find((b) => far(b.c, main) > 110 && b.n > 0.05 * ranked[0].n)
  const second = other ? other.c : mix(main, [0, 0, 0], 0.35)

  // close small gaps, fill what the strokes enclose (flood the outside, invert), keep the strokes themselves chunky
  const rClose = 5, dInk = distanceTo(ink, W, H, 1)
  const outside = new Uint8Array(n), stack = new Int32Array(n)
  let sp = 0
  const seed = (i) => { if (!outside[i] && dInk[i] > rClose) { outside[i] = 1; stack[sp++] = i } }
  for (let x = 0; x < W; x++) { seed(x); seed((H - 1) * W + x) }
  for (let y = 0; y < H; y++) { seed(y * W); seed(y * W + W - 1) }
  while (sp) {
    const i = stack[--sp], x = i % W
    if (x > 0) seed(i - 1)
    if (x < W - 1) seed(i + 1)
    if (i >= W) seed(i - W)
    if (i < n - W) seed(i + W)
  }
  const dOut = distanceTo(outside, W, H, 1)
  let inner = 0
  for (let i = 0; i < n; i++) if (dOut[i] > rClose + 0.5 && dInk[i] > 4) inner++
  const open = inner < 0.35 * inkCount // nothing much enclosed: a scribble or open lines
  const thick = open ? 0.03 * L : 0.016 * L
  const shape = new Uint8Array(n)
  for (let i = 0; i < n; i++) if (dOut[i] > rClose + 0.5 || dInk[i] <= thick) shape[i] = 1

  // biggest piece plus the pieces that nearly touch it
  const label = new Int32Array(n), sizes = [0]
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
  const dBig = distanceTo(label, W, H, big)
  const near = new Float32Array(sizes.length).fill(1e9)
  for (let i = 0; i < n; i++) if (label[i] && dBig[i] < near[label[i]]) near[label[i]] = dBig[i]
  let area = 0
  const bb = { x0: W, y0: H, x1: 0, y1: 0 }
  for (let i = 0; i < n; i++) {
    const id = label[i]
    if (id && (id === big || (near[id] <= 0.07 * L && sizes[id] >= 8))) {
      area++
      const x = i % W, y = (i / W) | 0
      if (x < bb.x0) bb.x0 = x; if (x > bb.x1) bb.x1 = x; if (y < bb.y0) bb.y0 = y; if (y > bb.y1) bb.y1 = y
    } else shape[i] = 0
  }
  if (area < 40) return null

  // depth field: distance to the outline, lightly smoothed
  const D = boxBlur(distanceTo(shape, W, H, 0), W, H, 1)

  // texture: the strokes over a light tint of the main colour
  const q = Math.min(512 / Math.max(W, H), 3), TW = Math.round(W * q), TH = Math.round(H * q)
  const hi = Math.max(main[0], main[1], main[2]), lo = Math.min(main[0], main[1], main[2])
  const grey = hi < 70 && hi - lo < 0.3 * hi // black or grey ink has no tint of its own: use warm felt
  const tint = grey ? [246, 235, 212] : mix(main, [255, 252, 244], 0.72)
  const tex = canvas(TW, TH), tg = tex.getContext('2d')
  tg.fillStyle = hex(tint)
  tg.fillRect(0, 0, TW, TH)
  const layer = canvas(TW, TH), lg = layer.getContext('2d', { willReadFrequently: true })
  lg.drawImage(img, src[0], src[1], src[2], src[3], 0, 0, TW, TH)
  const im = lg.getImageData(0, 0, TW, TH), p = im.data
  for (let i = 0; i < p.length; i += 4) p[i + 3] = Math.round(255 * inkAt(p, i, bg))
  lg.putImageData(im, 0, 0)
  tg.drawImage(layer, 0, 0)

  return { W, H, L, shape, D, bb, area, open, main, second, tint, tex }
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
  let dMax = 0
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
      Hh[id] = Math.max(sample(D, W, H, x, y) - 0.5, 0.3 * c)
      if (Hh[id] > dMax) dMax = Hh[id]
    }
    X[id] = x; Y[id] = y
  }
  // round profile: a quarter circle rising from the outline, flat once deeper than R
  const R = clamp(dMax, 2 * c, 0.13 * art.L), T = 0.62 * R
  for (let id = 0; id < N; id++) if (ang[id] === 8) { const u = 1 - Math.min(Hh[id] / R, 1); Hh[id] = T * Math.sqrt(1 - u * u) }
  const tmp = new Float32Array(N)
  for (let pass = 0; pass < 2; pass++) {
    for (let id = 0; id < N; id++) if (ang[id] === 8) tmp[id] = 0.5 * Hh[id] + 0.125 * (Hh[id - 1] + Hh[id + 1] + Hh[id - nx] + Hh[id + nx])
    for (let id = 0; id < N; id++) if (ang[id] === 8) Hh[id] = tmp[id]
  }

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

/** Plain clay legs for every physics leg, as one skinned mesh in the rest pose. */
function clayLegs(body, rest, colA, colB) {
  const pos = [], nor = [], col = [], idx = [], bone = []
  const m = new THREE.Matrix4(), up = new THREE.Matrix4().makeRotationX(Math.PI / 2)
  for (const s of body.parts) {
    if (s.body < 2) continue
    const ball = s.kind === 'sphere'
    const R = ball ? Math.max(0.065, s.radius * 1.3) : Math.max(0.05, s.radius * 1.4)
    const geo = ball ? new THREE.SphereGeometry(R, 12, 8) : new THREE.CapsuleGeometry(R, 2 * s.halfLength, 4, 10)
    const e = rest.gmat, k = 9 * s.geom, p = rest.gpos, g = 3 * s.geom
    m.set(e[k], e[k + 1], e[k + 2], p[g], e[k + 3], e[k + 4], e[k + 5], p[g + 1], e[k + 6], e[k + 7], e[k + 8], p[g + 2], 0, 0, 0, 1)
    geo.applyMatrix4(up).applyMatrix4(m)
    const base = pos.length / 3, P = geo.attributes.position, Nn = geo.attributes.normal, c = ball ? colB : colA
    for (let i = 0; i < P.count; i++) {
      pos.push(P.getX(i), P.getY(i), P.getZ(i)); nor.push(Nn.getX(i), Nn.getY(i), Nn.getZ(i))
      col.push(c.r, c.g, c.b); bone.push(s.body, 0, 0, 0)
    }
    const ix = geo.index.array
    for (let i = 0; i < ix.length; i++) idx.push(base + ix[i])
    geo.dispose()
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

/** True when the drawing looks towards image-left: the head end reaches higher and carries more of the top half. */
function facesLeft(art, legless) {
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
  const score = legless ? 0.6 * high + mass : high + 0.5 * top
  return score < -0.1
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
  const mirror = facesLeft(art, legless)
  const dw = art.bb.x1 - art.bb.x0 + 1, dh = art.bb.y1 - art.bb.y0 + 1
  const pcx = (art.bb.x0 + art.bb.x1 + 1) / 2, pBottom = art.bb.y1 + 1

  // where the drawing sits: metres per pixel, centre x, bottom z
  let s, cx, zBottom
  const ground = body.all.z0
  if (legless) {
    s = (1.06 * (body.all.x1 - body.all.x0)) / dw
    if (dh * s > 1.25) s = 1.25 / dh
    cx = (body.all.x0 + body.all.x1) / 2
    zBottom = ground
  } else {
    const hipZ = body.legs.reduce((a, l) => a + l.hip[2], 0) / body.legs.length
    const zLow = hipZ - 0.5 * (hipZ - ground)
    const zw = body.torso.x1 - body.torso.x0, zh = body.torso.z1 - zLow
    s = 1.12 * Math.min(zw / dw, zh / dh)
    cx = (body.torso.x0 + body.torso.x1) / 2
    zBottom = zLow
  }
  const depth = clamp(mesh.T * s, 0.055, clamp(0.85 * body.radius, 0.07, 0.17)) / mesh.T // metres of half thickness per pixel

  const pos = new Float32Array(3 * nv), uv = new Float32Array(2 * nv)
  for (let v = 0; v < nv; v++) {
    pos[3 * v] = cx + (mirror ? -1 : 1) * (vx[v] - pcx) * s
    pos[3 * v + 1] = vh[v] * depth
    pos[3 * v + 2] = zBottom + (pBottom - vy[v]) * s
    uv[2 * v] = vx[v] / art.W
    uv[2 * v + 1] = 1 - vy[v] / art.H
  }
  const { tris, front, back } = mesh, index = new Uint32Array(2 * tris.length)
  for (let t = 0; t < tris.length; t += 3) {
    let a = tris[t], b = tris[t + 1], c = tris[t + 2]
    const A = 3 * front[a], B = 3 * front[b], C = 3 * front[c]
    // a front triangle must face +y
    const ny = (pos[B + 2] - pos[A + 2]) * (pos[C] - pos[A]) - (pos[B] - pos[A]) * (pos[C + 2] - pos[A + 2])
    if (ny < 0) { const x = b; b = c; c = x }
    index[2 * t] = front[a]; index[2 * t + 1] = front[b]; index[2 * t + 2] = front[c]
    index[2 * t + 3] = back[a]; index[2 * t + 4] = back[c]; index[2 * t + 5] = back[b]
  }

  // weights
  const skinIndex = new Uint16Array(4 * nv), skinWeight = new Float32Array(4 * nv)
  if (legless && body.chain && body.chain.length > 1) {
    const ch = body.chain, x1 = rest.xpos[3 * ch[0]], seg = Math.abs(rest.xpos[3 * ch[1]] - x1) || 0.2, band = 0.35
    for (let v = 0; v < nv; v++) {
      const u = clamp((x1 - pos[3 * v]) / seg, 0, ch.length - 1e-3), k = Math.floor(u), f = u - k
      let o = k, wb = 0
      if (f < band && k > 0) { o = k - 1; wb = 0.5 * (1 - smooth(f / band)) }
      else if (1 - f < band && k < ch.length - 1) { o = k + 1; wb = 0.5 * (1 - smooth((1 - f) / band)) }
      skinIndex[4 * v] = ch[k]; skinIndex[4 * v + 1] = ch[o]
      skinWeight[4 * v] = 1 - wb; skinWeight[4 * v + 1] = wb
    }
  } else {
    for (let v = 0; v < nv; v++) { skinIndex[4 * v] = 1; skinWeight[4 * v] = 1 }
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
  let mode = legless ? 'chain' : 'rigid'
  if (!legless) {
    const col = (c) => new THREE.Color(hex(c))
    const legGeo = clayLegs(body, rest, col(art.main), col(art.second))
    if (legGeo) {
      const clay = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0 })
      materials.push(clay)
      add(legGeo, clay)
    }
  }

  const data = racer.data, nb = body.nb
  function update() {
    try {
      object3D.updateWorldMatrix(true, false)
      const W0 = object3D.matrixWorld, xpos = data.xpos, xquat = data.xquat
      for (let b = 1; b < nb; b++) bones[b].matrixWorld.multiplyMatrices(W0, bodyMatrix(xpos, xquat, b, tmp, q, p))
    } catch (e) { /* keep the last pose */ }
  }
  function dispose() {
    try {
      object3D.removeFromParent()
      meshes.forEach((m) => m.geometry.dispose())
      materials.forEach((m) => m.dispose())
      map.dispose()
      skeleton.dispose()
    } catch (e) { /* already gone */ }
  }
  update()
  const report = { mode, mirrored: mirror, open: art.open, triangles: index.length / 3, vertices: nv, ms: 0 }
  return { object3D, update, dispose, report }
}
