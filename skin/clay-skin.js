// Clay skin: wrap a clay GLB (SF3D) over the live MuJoCo racer from sim.js.
//
//   const skin = makeClaySkin(gltf.scene, racer)   // null = bad fit, keep the plain clay body
//   scene.add(skin.object3D); every frame: skin.update(); when done: skin.dispose()
//
// Space: object3D's local frame is the race in three.js axes, mapping MuJoCo (x, y, z) -> (x, z, -y).
// Put it in the same parent as the plain bodies. Only `three` is used.
import * as THREE from 'three'

const smooth = (x) => { x = x < 0 ? 0 : x > 1 ? 1 : x; return x * x * (3 - 2 * x) }

// Fit limits, calibrated on reference/glb_examples against the four rivals' real gaits (worst pose of each gear):
// right creature (camel clay on camel, hop gait with 1.5 rad knee folds) p99 2.45 / 3.7% edges > 1.6x;
// wrong creature (kangaroo on penguin, 6-leg spider on 8-leg spider) p99 >= 4.6 / 4-9%.
export const LIMITS = {
  stretchP99: 3.0,       // 99% of edges stay within 3x their rest length in every test pose
  stretchFrac: 0.06,     // at most 6% of edges stretch beyond 1.6x
  minLegShare: 0.004,    // every physics leg must carry at least 0.4% of the clay
  strayFeet: 0.25,       // at most 25% of the clay touching the ground may sit away from every physics foot
  maxAspectFix: 2.4,     // per-axis scale factors may differ by at most this much
  legShift: 0.6,         // a clay leg may be slid at most 0.6 leg-spacings onto its physics leg
}

/** MuJoCo pose of body b (from xpos/xquat arrays) as a three.js matrix in race space. */
function bodyMatrix(xpos, xquat, b, out, q = new THREE.Quaternion(), p = new THREE.Vector3()) {
  p.set(xpos[3 * b], xpos[3 * b + 2], -xpos[3 * b + 1])
  q.set(xquat[4 * b + 1], xquat[4 * b + 3], -xquat[4 * b + 2], xquat[4 * b])
  return out.compose(p, q, ONE)
}
const ONE = new THREE.Vector3(1, 1, 1)
const v3 = (a, i) => new THREE.Vector3(a[3 * i], a[3 * i + 2], -a[3 * i + 1])

/** Rest pose (right after reset()) and test poses, from a scratch MjData so the live racer is never touched. */
function physicsPoses(racer, nPhase = 8) {
  const { mj, model } = racer
  const d = new mj.MjData(model)
  try {
    mj.mj_resetData(model, d)
    mj.mj_forward(model, d)
    const nb = model.nbody
    const snap = () => ({ xpos: Float64Array.from(d.xpos), xquat: Float64Array.from(d.xquat) })
    const rest = { ...snap(), geom_xpos: Float64Array.from(d.geom_xpos), geom_xmat: Float64Array.from(d.geom_xmat) }
    const poses = []
    const trn = model.actuator_trnid, qadr = model.jnt_qposadr, rng = model.jnt_range
    for (const gear of racer.gears || []) {
      const g = gear.gait
      for (let k = 0; k < nPhase; k++) {
        const ph = (k / nPhase) * Math.PI * 2
        mj.mj_resetData(model, d)
        for (let i = 0; i < model.nu; i++) {
          const j = trn[2 * i]
          const v = (g.offset[i] || 0) + (g.amp[i] || 0) * Math.sin(ph + (g.phase[i] || 0))
          d.qpos[qadr[j]] = Math.min(rng[2 * j + 1], Math.max(rng[2 * j], v))
        }
        mj.mj_kinematics(model, d)
        poses.push(snap())
      }
    }
    return { nb, rest, poses }
  } finally {
    d.delete()
  }
}

/** Skeleton description in race space: bodies, legs (hip/knee/foot) or a chain, and the rest bounding box. */
function describeBody(racer, rest) {
  const { mj, model } = racer
  const nb = model.nbody
  const name = (b) => mj.mj_id2name(model, mj.mjtObj.mjOBJ_BODY.value ?? 1, b) || ''
  const names = Array.from({ length: nb }, (_, b) => name(b))
  const parent = model.body_parentid, gbody = model.geom_bodyid, gtype = model.geom_type, gsize = model.geom_size
  const box = new THREE.Box3()
  const tmp = new THREE.Vector3()
  const geomsOf = Array.from({ length: nb }, () => [])
  for (let g = 0; g < model.ngeom; g++) {
    const b = gbody[g]
    if (b === 0) continue
    geomsOf[b].push(g)
    const c = v3(rest.geom_xpos, g), r = gsize[3 * g]
    const half = gtype[g] === 3 ? gsize[3 * g + 1] : 0 // 3 = capsule
    const m = rest.geom_xmat, ax = new THREE.Vector3(m[9 * g + 2], m[9 * g + 8], -m[9 * g + 5]) // local z axis
    for (const s of [-1, 1]) {
      tmp.copy(ax).multiplyScalar(s * half).add(c)
      box.expandByPoint(tmp.clone().addScalar(r)); box.expandByPoint(tmp.clone().subScalar(r))
    }
  }
  const legs = []
  for (let b = 1; b < nb; b++) {
    const m = /^hip(\d+)$/.exec(names[b])
    if (!m) continue
    const knee = names.indexOf('knee' + m[1])
    if (knee < 0) continue
    const fg = geomsOf[knee].find((g) => gtype[g] === 2) // sphere = foot
    const foot = fg != null ? v3(rest.geom_xpos, fg) : v3(rest.xpos, knee).multiplyScalar(2).sub(v3(rest.xpos, b))
    legs.push({ i: +m[1], upper: b, lower: knee, hip: v3(rest.xpos, b), knee: v3(rest.xpos, knee), foot,
      radius: geomsOf[b].length ? gsize[3 * geomsOf[b][0]] : 0.05 })
  }
  legs.sort((a, b) => a.i - b.i)
  let chain = null
  if (!legs.length) {
    chain = [1]
    for (let b = 2; b < nb; b++) if (parent[b] === chain[chain.length - 1]) chain.push(b)
    if (chain.length < 2) chain = null
  }
  return { nb, names, legs, chain, box, geomsOf }
}

// ---------------------------------------------------------------- mesh

function collectMeshes(root) {
  root.updateMatrixWorld(true)
  const out = []
  root.traverse((o) => { if (o.isMesh && o.geometry?.attributes?.position) out.push(o) })
  return out
}

/** Rotation about y that turns the clay's long axis to +x (forward). SF3D puts image-left at +x; the prompt asks for a creature facing right. */
function facing(pts, opts) {
  if (opts.forwardAngle != null) return opts.forwardAngle
  let mx = 0, mz = 0
  for (const p of pts) { mx += p.x; mz += p.z }
  mx /= pts.length; mz /= pts.length
  let sxx = 0, szz = 0, sxz = 0
  for (const p of pts) { const x = p.x - mx, z = p.z - mz; sxx += x * x; szz += z * z; sxz += x * z }
  const t = 0.5 * Math.atan2(2 * sxz, sxx - szz) // principal horizontal axis
  let dx = Math.cos(t), dz = Math.sin(t)
  if (dx > 0) { dx = -dx; dz = -dz } // prior: facing right in the picture = -x in the GLB
  // head check: the end that reaches higher is the front (head/neck up, tail down)
  let lo = Infinity, hi = -Infinity, ymin = Infinity, ymax = -Infinity
  for (const p of pts) { const s = (p.x - mx) * dx + (p.z - mz) * dz; lo = Math.min(lo, s); hi = Math.max(hi, s); ymin = Math.min(ymin, p.y); ymax = Math.max(ymax, p.y) }
  let topF = -Infinity, topB = -Infinity
  for (const p of pts) {
    const s = (p.x - mx) * dx + (p.z - mz) * dz
    if (s > hi - 0.2 * (hi - lo)) topF = Math.max(topF, p.y)
    if (s < lo + 0.2 * (hi - lo)) topB = Math.max(topB, p.y)
  }
  const flip = (topB - topF) / (ymax - ymin) > 0.12
  if (flip) { dx = -dx; dz = -dz }
  return Math.atan2(dz, dx)
}

function segDist(p, a, b) {
  const abx = b.x - a.x, aby = b.y - a.y, abz = b.z - a.z
  let t = ((p.x - a.x) * abx + (p.y - a.y) * aby + (p.z - a.z) * abz) / (abx * abx + aby * aby + abz * abz || 1)
  t = t < 0 ? 0 : t > 1 ? 1 : t
  const x = a.x + t * abx - p.x, y = a.y + t * aby - p.y, z = a.z + t * abz - p.z
  return [Math.sqrt(x * x + y * y + z * z), t]
}

// ---------------------------------------------------------------- weights (at most 2 influences)

function legWeights(P, body, ground) {
  const { legs } = body
  const hipY = legs.reduce((s, l) => s + l.hip.y, 0) / legs.length
  const legLen = Math.max(1e-3, hipY - ground)
  const band = 0.15 * legLen
  let spacing = Infinity
  for (let i = 0; i < legs.length; i++) for (let j = i + 1; j < legs.length; j++) {
    spacing = Math.min(spacing, Math.hypot(legs[i].foot.x - legs[j].foot.x, legs[i].foot.z - legs[j].foot.z))
  }
  if (!Number.isFinite(spacing)) spacing = legLen
  const rIn = Math.max(0.5 * spacing, 2 * legs[0].radius), rOut = Math.max(0.8 * spacing, 3 * legs[0].radius)
  const n = P.length, idx = new Uint16Array(4 * n), w = new Float32Array(4 * n), legOf = new Int16Array(n)

  // Slide each clay leg sideways onto its physics leg (bind time only). Leg columns are found below the hip line
  // by nearest physics leg in the ground plane; the shift fades out across the hip band and at borders between legs.
  const horiz = (p, L) => {
    const t = Math.min(1, Math.max(0, (L.hip.y - p.y) / Math.max(1e-6, L.hip.y - L.foot.y)))
    const a = t < 0.5 ? L.hip : L.knee, b = t < 0.5 ? L.knee : L.foot, s = t < 0.5 ? 2 * t : 2 * t - 1
    return Math.hypot(p.x - (a.x + s * (b.x - a.x)), p.z - (a.z + s * (b.z - a.z)))
  }
  const near0 = new Int16Array(n), edge0 = new Float32Array(n)
  const sum = legs.map(() => [0, 0, 0, 0, 0])
  for (let v = 0; v < n; v++) {
    const p = P[v]
    let b1 = Infinity, b2 = Infinity, j1 = 0
    for (let j = 0; j < legs.length; j++) {
      const d = horiz(p, legs[j])
      if (d < b1) { b2 = b1; b1 = d; j1 = j } else if (d < b2) b2 = d
    }
    near0[v] = j1
    edge0[v] = legs.length > 1 ? smooth((b2 - b1) / (0.25 * spacing)) : 1
    if (p.y < ground + 0.5 * legLen && b1 < 0.5 * spacing + 2 * legs[j1].radius) {
      const L = legs[j1], t = Math.min(1, (L.knee.y - p.y) / Math.max(1e-6, L.knee.y - L.foot.y))
      const s = sum[j1]
      s[0] += p.x; s[1] += p.z; s[2] += L.knee.x + t * (L.foot.x - L.knee.x); s[3] += L.knee.z + t * (L.foot.z - L.knee.z); s[4]++
    }
  }
  const shift = sum.map((s) => (s[4] ? [(s[2] - s[0]) / s[4], (s[3] - s[1]) / s[4]] : [0, 0]))
  const shiftMax = Math.max(...shift.map(([x, z]) => Math.hypot(x, z))) / spacing
  for (let v = 0; v < n; v++) {
    const p = P[v], f = smooth((hipY + band - p.y) / (2 * band)) * edge0[v], [dx, dz] = shift[near0[v]]
    p.x += dx * f; p.z += dz * f
  }

  for (let v = 0; v < n; v++) {
    const p = P[v]
    let best = Infinity, second = Infinity, li = 0, u = 0
    for (let j = 0; j < legs.length; j++) {
      const L = legs[j]
      const [d1, t1] = segDist(p, L.hip, L.knee), [d2, t2] = segDist(p, L.knee, L.foot)
      const d = Math.min(d1, d2)
      if (d < best) { second = best; best = d; li = j; u = d1 <= d2 ? 0.5 * t1 : 0.5 + 0.5 * t2 }
      else if (d < second) second = d
    }
    // fade to torso both far from the leg and at the border between two legs, so a triangle never spans two legs
    const near = smooth((rOut - best) / (rOut - rIn)) * (legs.length > 1 ? smooth((second - best) / (0.25 * spacing)) : 1)
    const sHip = smooth((hipY + band - p.y) / (2 * band)) * near
    const sKnee = smooth((u - 0.32) / 0.36)
    const L = legs[li]
    const c = [[1, 1 - sHip], [L.upper, sHip * (1 - sKnee)], [L.lower, sHip * sKnee]].sort((a, b) => b[1] - a[1])
    const s = c[0][1] + c[1][1] || 1
    idx[4 * v] = c[0][0]; idx[4 * v + 1] = c[1][0]
    w[4 * v] = c[0][1] / s; w[4 * v + 1] = c[1][1] / s
    legOf[v] = sHip > 0.5 ? li : -1
  }
  return { idx, w, legOf, hipY, legLen, shiftMax, warped: true }
}

function chainWeights(P, body, rest) {
  const ch = body.chain
  const pts = ch.map((b) => v3(rest.xpos, b))
  const segLen = pts[0].distanceTo(pts[1]) || 0.2
  pts.push(pts[ch.length - 1].clone().add(pts[ch.length - 1].clone().sub(pts[ch.length - 2]))) // tail end
  const n = P.length, idx = new Uint16Array(4 * n), w = new Float32Array(4 * n)
  const band = 0.5 * segLen
  for (let v = 0; v < n; v++) {
    const p = P[v]
    let best = Infinity, k = 0, t = 0
    for (let s = 0; s < ch.length; s++) {
      const [d, tt] = segDist(p, pts[s], pts[s + 1])
      if (d < best) { best = d; k = s; t = tt }
    }
    const along = t * segLen // distance into segment k from its front joint
    let a = k, b = k, wb = 0
    if (along < band && k > 0) { b = k - 1; wb = 0.5 * (1 - smooth(along / band)) }
    else if (segLen - along < band && k < ch.length - 1) { b = k + 1; wb = 0.5 * (1 - smooth((segLen - along) / band)) }
    idx[4 * v] = ch[a]; idx[4 * v + 1] = ch[b]
    w[4 * v] = 1 - wb; w[4 * v + 1] = wb
  }
  return { idx, w }
}

// ---------------------------------------------------------------- fit check

function stretchMetric(P, edges, idx, w, restInv, poses) {
  const nb = restInv.length
  const M = Array.from({ length: nb }, () => new THREE.Matrix4())
  const tmpM = new THREE.Matrix4(), q = new THREE.Quaternion(), pv = new THREE.Vector3()
  const n = P.length, Q = new Float32Array(3 * n), L0 = new Float32Array(edges.length / 2)
  for (let e = 0; e < L0.length; e++) L0[e] = P[edges[2 * e]].distanceTo(P[edges[2 * e + 1]])
  let worstP99 = 1, worstFrac = 0, worstMax = 1, worstEdge = 0
  const ratios = new Float32Array(L0.length)
  for (const pose of poses) {
    for (let b = 1; b < nb; b++) M[b].multiplyMatrices(bodyMatrix(pose.xpos, pose.xquat, b, tmpM, q, pv), restInv[b])
    for (let v = 0; v < n; v++) {
      let x = 0, y = 0, z = 0
      for (let k = 0; k < 2; k++) {
        const ww = w[4 * v + k]
        if (!ww) continue
        const e = M[idx[4 * v + k]].elements, p = P[v]
        x += ww * (e[0] * p.x + e[4] * p.y + e[8] * p.z + e[12])
        y += ww * (e[1] * p.x + e[5] * p.y + e[9] * p.z + e[13])
        z += ww * (e[2] * p.x + e[6] * p.y + e[10] * p.z + e[14])
      }
      Q[3 * v] = x; Q[3 * v + 1] = y; Q[3 * v + 2] = z
    }
    let m = 0, cnt = 0, big = 0
    for (let e = 0; e < L0.length; e++) {
      if (L0[e] < 1e-6) continue
      const a = 3 * edges[2 * e], b = 3 * edges[2 * e + 1]
      const r = Math.hypot(Q[a] - Q[b], Q[a + 1] - Q[b + 1], Q[a + 2] - Q[b + 2]) / L0[e]
      const s = r // stretch only: squash on the inside of a bent knee is normal for skinning
      ratios[cnt++] = s
      if (s > 1.6) big++
      if (s > m) { m = s; if (m > worstMax) worstEdge = e }
    }
    const sorted = ratios.subarray(0, cnt).sort()
    worstP99 = Math.max(worstP99, sorted[Math.floor(0.99 * (cnt - 1))] || 1)
    worstFrac = Math.max(worstFrac, big / Math.max(1, cnt))
    worstMax = Math.max(worstMax, m)
  }
  const a = edges[2 * worstEdge], b = edges[2 * worstEdge + 1]
  const at = (v) => `${idx[4 * v]}:${w[4 * v].toFixed(2)}/${idx[4 * v + 1]}:${w[4 * v + 1].toFixed(2)}`
  return { p99: +worstP99.toFixed(3), frac_gt_1_6: +worstFrac.toFixed(4), max: +worstMax.toFixed(2), poses: poses.length,
    worst: `y=${P[a].y.toFixed(2)} ${at(a)} -> ${at(b)} len=${L0[worstEdge].toFixed(4)}` }
}

// ---------------------------------------------------------------- main

/**
 * Fit and bind. Returns { skin, report }; skin is null when the fit looks wrong.
 * opts.forwardAngle: override the auto facing (radians about y). opts.limits: override LIMITS.
 */
export function fitClaySkin(gltfScene, racer, opts = {}) {
  const t0 = performance.now()
  const lim = { ...LIMITS, ...(opts.limits || {}) }
  const report = { ok: false, reason: '', metrics: {} }
  const fail = (reason) => { report.reason = reason; report.ms = +(performance.now() - t0).toFixed(1); return { skin: null, report } }

  const meshes = collectMeshes(gltfScene)
  if (!meshes.length) return fail('no mesh in the GLB')
  const { nb, rest, poses } = physicsPoses(racer)
  const body = describeBody(racer, rest)
  if (!body.legs.length && !body.chain) return fail('physics body has neither legs nor a chain')

  // 1. clay vertices in GLB world space
  const geoms = meshes.map((m) => m.geometry.clone().applyMatrix4(m.matrixWorld))
  const raw = []
  for (const g of geoms) { const a = g.attributes.position; for (let i = 0; i < a.count; i++) raw.push(new THREE.Vector3().fromBufferAttribute(a, i)) }

  // 2. orient: long axis -> +x, then scale per axis to the physics rest box, feet on the physics ground
  const angle = facing(raw, opts)
  const rot = new THREE.Matrix4().makeRotationY(angle)
  const mbox = new THREE.Box3()
  for (const p of raw) mbox.expandByPoint(p.clone().applyMatrix4(rot))
  const ms = mbox.getSize(new THREE.Vector3()), ps = body.box.getSize(new THREE.Vector3())
  const clampS = (v, lo, hi) => Math.min(Math.max(v, lo), hi)
  const sx = ps.x / ms.x
  // legged: match height too, so feet and hips line up. chain: match length and let a raised head stand above the
  // flat physics chain rather than squashing it (keeps the clay within 0.6-1x of a uniform scale vertically).
  const sy = body.chain ? clampS(ps.y / ms.y, 0.6 * sx, sx) : ps.y / ms.y
  const sz = clampS(ps.z / ms.z, 0.6 * Math.sqrt(sx * sy), 1.6 * Math.sqrt(sx * sy))
  const aspectFix = Math.max(sx, sy, sz) / Math.min(sx, sy, sz)
  report.metrics.scale = [sx, sy, sz].map((s) => +s.toFixed(3))
  report.metrics.aspectFix = +aspectFix.toFixed(2)
  report.metrics.facingDeg = +((angle * 180) / Math.PI).toFixed(1)
  const mc = mbox.getCenter(new THREE.Vector3()), pc = body.box.getCenter(new THREE.Vector3())
  const fit = new THREE.Matrix4()
    .makeTranslation(pc.x, body.box.min.y, pc.z)
    .multiply(new THREE.Matrix4().makeScale(sx, sy, sz))
    .multiply(new THREE.Matrix4().makeTranslation(-mc.x, -mbox.min.y, -mc.z))
    .multiply(rot)
  geoms.forEach((g) => g.applyMatrix4(fit))
  const P = []
  for (const g of geoms) { const a = g.attributes.position; for (let i = 0; i < a.count; i++) P.push(new THREE.Vector3().fromBufferAttribute(a, i)) }
  if (aspectFix > lim.maxAspectFix) return fail(`clay proportions too far from the physics body (axis scales differ ${aspectFix.toFixed(1)}x)`)

  // 3. gated weights
  const ground = body.box.min.y
  let W
  if (body.legs.length) {
    W = legWeights(P, body, ground)
    let k = 0
    for (const g of geoms) { const a = g.attributes.position; for (let i = 0; i < a.count; i++, k++) a.setXYZ(i, P[k].x, P[k].y, P[k].z) }
    report.metrics.legShift = +W.shiftMax.toFixed(3)
    if (W.shiftMax > lim.legShift) return fail(`a clay leg sits ${W.shiftMax.toFixed(2)} leg-spacings away from its physics leg (the clay legs do not line up)`)
    const share = body.legs.map((_, j) => 0)
    let low = 0, stray = 0
    for (let v = 0; v < P.length; v++) {
      if (W.legOf[v] >= 0) share[W.legOf[v]]++
      if (P[v].y < ground + 0.12 * W.legLen) { low++; if (W.legOf[v] < 0) stray++ }
    }
    report.metrics.legShare = share.map((s) => +(s / P.length).toFixed(4))
    report.metrics.strayFeet = +(stray / Math.max(1, low)).toFixed(3)
    const empty = share.findIndex((s) => s / P.length < lim.minLegShare)
    if (empty >= 0) return fail(`physics leg ${empty} has no clay leg around it (the clay legs do not line up)`)
    if (stray / Math.max(1, low) > lim.strayFeet) return fail(`${Math.round((100 * stray) / low)}% of the clay that touches the ground is away from every physics foot`)
  } else {
    W = chainWeights(P, body, rest)
  }

  // 4. stretch over real gait poses
  const restM = Array.from({ length: nb }, (_, b) => (b ? bodyMatrix(rest.xpos, rest.xquat, b, new THREE.Matrix4()) : new THREE.Matrix4()))
  const restInv = restM.map((m) => m.clone().invert())
  const edges = []
  let base = 0
  for (const g of geoms) {
    const ix = g.index ? g.index.array : null, cnt = ix ? ix.length : g.attributes.position.count
    for (let f = 0; f + 2 < cnt; f += 3) {
      const a = ix ? ix[f] : f, b = ix ? ix[f + 1] : f + 1, c = ix ? ix[f + 2] : f + 2
      edges.push(base + a, base + b, base + b, base + c, base + c, base + a)
    }
    base += g.attributes.position.count
  }
  const st = stretchMetric(P, edges, W.idx, W.w, restInv, poses.length ? poses : [rest])
  report.metrics.stretch = st
  if (st.p99 > lim.stretchP99 || st.frac_gt_1_6 > lim.stretchFrac) {
    return fail(`clay would stretch too much when the legs move (p99 ${st.p99}x, ${(100 * st.frac_gt_1_6).toFixed(1)}% of edges over 1.6x)`)
  }

  // 5. bind: one bone per physics body, bones driven straight from racer.data each frame
  const bones = restM.map((m) => { const b = new THREE.Bone(); b.matrixAutoUpdate = false; b.matrixWorld.copy(m); return b })
  const skeleton = new THREE.Skeleton(bones, restInv.map((m) => m.clone()))
  const object3D = new THREE.Group()
  object3D.name = 'clay-skin'
  let off = 0
  const skinned = geoms.map((g, k) => {
    const n = g.attributes.position.count
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(W.idx.slice(4 * off, 4 * (off + n)), 4))
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(W.w.slice(4 * off, 4 * (off + n)), 4))
    off += n
    const mesh = new THREE.SkinnedMesh(g, meshes[k].material)
    mesh.frustumCulled = false
    mesh.castShadow = mesh.receiveShadow = true
    mesh.bind(skeleton, new THREE.Matrix4())
    object3D.add(mesh)
    return mesh
  })

  const tmp = new THREE.Matrix4(), q = new THREE.Quaternion(), pv = new THREE.Vector3()
  const data = racer.data
  function update() {
    object3D.updateWorldMatrix(true, false)
    const W0 = object3D.matrixWorld, xpos = data.xpos, xquat = data.xquat
    for (let b = 1; b < nb; b++) bones[b].matrixWorld.multiplyMatrices(W0, bodyMatrix(xpos, xquat, b, tmp, q, pv))
  }
  function dispose() {
    object3D.removeFromParent()
    skinned.forEach((m) => m.geometry.dispose())
    skeleton.dispose()
  }
  update()
  report.ok = true
  report.metrics.verts = P.length
  report.ms = +(performance.now() - t0).toFixed(1)
  return { skin: { object3D, update, dispose, report }, report }
}

/** The brief's API: { object3D, update(), dispose() } or null when the clay does not fit the physics body. */
export function makeClaySkin(gltfScene, racer, opts) {
  return fitClaySkin(gltfScene, racer, opts).skin
}
