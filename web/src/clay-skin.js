// Clay skin: put the player's clay sculpture (SF3D GLB) on the live MuJoCo racer from sim.js.
//
//   const skin = makeClaySkin(gltf.scene, racer, { guess: 'camel' })   // null only for a broken mesh
//   zUpGroup.add(skin.object3D); every frame after the physics step: skin.update(); when done: skin.dispose()
//
// Space: object3D's local frame is the simulator's own (x forward, y left, z up), like doodle-skin.js.
// Modes (skin.report.mode):
//   'legs'  - clay legs follow the physics legs (gated 2-bone skinning), when the clay legs line up
//   'chain' - a legless body bends with the physics chain, when it is long and fits
//   'ride'  - otherwise the whole sculpture rides rigidly on the torso: upright, on the ground, heading from the
//             torso yaw, only part of its pitch/roll, full tumble when the racer falls or is dazed, with cheap motion
//             in step with the gait (style: waddle, trot, ripple, slither or car)
// Only `three` is imported. Fitting runs once (well under 150 ms); update() is a few matrix writes.
import * as THREE from 'three'

const smooth = (x) => { x = x < 0 ? 0 : x > 1 ? 1 : x; return x * x * (3 - 2 * x) }
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))

// Fit limits, calibrated on reference/glb_examples and the Modal outputs against the rivals' real gaits:
// right creature (camel clay on camel, hop gait with 1.5 rad knee folds) p99 2.4 / 3.7% edges > 1.6x;
// wrong creature (kangaroo on penguin, 6-leg spider on 8-leg spider, coiled snake on a chain) p99 >= 4.5.
// Failing them no longer drops the skin: it switches to ride mode.
export const LIMITS = {
  stretchP99: 3.0,       // 99% of edges stay within 3x their rest length in every test pose
  stretchFrac: 0.06,     // at most 6% of edges stretch beyond 1.6x
  minLegShare: 0.004,    // every physics leg must carry at least 0.4% of the clay
  strayFeet: 0.25,       // at most 25% of the clay touching the ground may sit away from every physics foot
  maxAspectFix: 1.6,     // per-axis scale factors may differ by at most this much (more distorts the likeness; penguin needs 1.78)
  legShift: 0.6,         // a clay leg may be slid at most 0.6 leg-spacings onto its physics leg
}
const WHEELED = /\b(car|truck|bus|van|taxi|lorry|tractor|train|bike|bicycle|motorbike|motorcycle|scooter|skateboard|kart|jeep|wheels?|tank|racecar|ambulance|fire ?engine|firetruck)s?\b/i
const RIDE_TILT = { car: 0.15, default: 0.35 } // share of the torso's pitch/roll the sculpture shows when upright

// three.js race space (y up) <-> MuJoCo (z up): (x, y, z)_mj -> (x, z, -y)
function bodyMatrix(xpos, xquat, b, out, q, p) {
  p.set(xpos[3 * b], xpos[3 * b + 2], -xpos[3 * b + 1])
  q.set(xquat[4 * b + 1], xquat[4 * b + 3], -xquat[4 * b + 2], xquat[4 * b])
  return out.compose(p, q, ONE)
}
const ONE = new THREE.Vector3(1, 1, 1)
const v3 = (a, i) => new THREE.Vector3(a[3 * i], a[3 * i + 2], -a[3 * i + 1])
const creatureBodies = (racer) => Math.min(racer.model.nbody, racer.meta?.bodies || racer.model.nbody) // obstacles come after

/** Rest pose (right after reset()) and a few gait poses, from a scratch MjData so the live racer is never touched. */
function physicsPoses(racer, maxPoses = 6) {
  const { mj, model } = racer
  const d = new mj.MjData(model)
  try {
    mj.mj_resetData(model, d)
    mj.mj_forward(model, d)
    const snap = () => ({ xpos: Float64Array.from(d.xpos), xquat: Float64Array.from(d.xquat) })
    const rest = { ...snap(), geom_xpos: Float64Array.from(d.geom_xpos), geom_xmat: Float64Array.from(d.geom_xmat) }
    const poses = [], trn = model.actuator_trnid, qadr = model.jnt_qposadr, rng = model.jnt_range
    const gears = (racer.gears || []).filter((g) => g?.gait)
    const per = Math.max(2, Math.floor(maxPoses / Math.max(1, gears.length)))
    for (const gear of gears) {
      const g = gear.gait
      for (let k = 0; k < per; k++) {
        const ph = ((k + 0.25) / per) * Math.PI * 2
        mj.mj_resetData(model, d)
        for (let i = 0; i < model.nu; i++) {
          const j = trn[2 * i]
          const v = (g.offset[i] || 0) + (g.amp[i] || 0) * Math.sin(ph + (g.phase[i] || 0))
          d.qpos[qadr[j]] = clamp(v, rng[2 * j], rng[2 * j + 1])
        }
        mj.mj_kinematics(model, d)
        poses.push(snap())
      }
    }
    return { rest, poses }
  } finally {
    d.delete()
  }
}

/** Skeleton in race space: legs (hip/knee/foot), or a chain, and the rest bounding box of the creature's geoms. */
function describeBody(racer, rest, nb) {
  const { mj, model } = racer
  const names = Array.from({ length: nb }, (_, b) => mj.mj_id2name(model, mj.mjtObj?.mjOBJ_BODY?.value ?? 1, b) || '')
  const parent = model.body_parentid, gbody = model.geom_bodyid, gtype = model.geom_type, gsize = model.geom_size
  const box = new THREE.Box3(), tmp = new THREE.Vector3()
  const geomsOf = Array.from({ length: nb }, () => [])
  for (let g = 0; g < model.ngeom; g++) {
    const b = gbody[g]
    if (b === 0 || b >= nb) continue
    geomsOf[b].push(g)
    const c = v3(rest.geom_xpos, g), r = gsize[3 * g]
    const half = gtype[g] === 3 ? gsize[3 * g + 1] : 0 // 3 = capsule
    const m = rest.geom_xmat, ax = new THREE.Vector3(m[9 * g + 2], m[9 * g + 8], -m[9 * g + 5])
    for (const s of [-1, 1]) {
      tmp.copy(ax).multiplyScalar(s * half).add(c)
      box.expandByPoint(tmp.clone().addScalar(r)); box.expandByPoint(tmp.clone().subScalar(r))
    }
  }
  const legs = []
  for (let b = 1; b < nb; b++) {
    const m = /^hip(\d+)$/.exec(names[b])
    const knee = m ? names.indexOf('knee' + m[1]) : -1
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
  return { legs, chain, box }
}

// ---------------------------------------------------------------- mesh

function collectMeshes(root) {
  root.updateMatrixWorld(true)
  const out = []
  root.traverse((o) => { if (o.isMesh && o.geometry?.attributes?.position?.count) out.push(o) })
  return out
}

const MARK = { '+x': 0, '-x': Math.PI, '+z': Math.PI / 2, '-z': -Math.PI / 2 }
/** Facing marker baked by make_skin / the rival files: glTF extras {"facing": "+x"} on the scene or a node (GLTFLoader -> userData). */
function facingMark(root) {
  let f = null
  root.traverse((o) => { if (f == null && typeof o.userData?.facing === 'string' && o.userData.facing in MARK) f = o.userData.facing })
  return f
}

/**
 * Angle about y that turns the clay's face to +x. With a marker there is no guessing. Without one, use what SF3D does with
 * the prompt's picture: image-right is -x and the camera looks from -z, so a body drawn facing right faces somewhere
 * between -x (side view) and -z (front 3/4). Elongated bodies take their long axis on that side; round or upright ones
 * (penguin, spider, snowman), whose long axis says nothing about the face, take -135 degrees.
 */
function facing(P, n, opts) {
  if (opts.forwardAngle != null) return opts.forwardAngle
  const step = Math.max(1, Math.floor(n / 4000))
  let mx = 0, mz = 0, c = 0
  for (let i = 0; i < n; i += step, c++) { mx += P[3 * i]; mz += P[3 * i + 2] }
  mx /= c; mz /= c
  let sxx = 0, szz = 0, sxz = 0
  for (let i = 0; i < n; i += step) { const x = P[3 * i] - mx, z = P[3 * i + 2] - mz; sxx += x * x; szz += z * z; sxz += x * z }
  const t = 0.5 * Math.atan2(2 * sxz, sxx - szz)
  const tr = sxx + szz, det = sxx * szz - sxz * sxz, disc = Math.sqrt(Math.max(0, (tr * tr) / 4 - det))
  const ratio = (tr / 2 + disc) / Math.max(1e-12, tr / 2 - disc) // long/short variance in the ground plane
  let ymin = Infinity, ymax = -Infinity
  for (let i = 0; i < n; i += step) { const y = P[3 * i + 1]; if (y < ymin) ymin = y; if (y > ymax) ymax = y }
  const length = 4 * Math.sqrt(tr / 2 + disc) / Math.sqrt(c) // about the extent along the long axis
  if (ratio < 2.2 || length < ymax - ymin) return (-135 * Math.PI) / 180 // round or upright: the shape says nothing
  let dx = Math.cos(t), dz = Math.sin(t)
  if (dx > 0) { dx = -dx; dz = -dz } // facing right in the picture = the -x side
  return Math.atan2(dz, dx)
}

const SD = [0, 0]
function segDist(px, py, pz, a, b) {
  const abx = b.x - a.x, aby = b.y - a.y, abz = b.z - a.z
  let t = ((px - a.x) * abx + (py - a.y) * aby + (pz - a.z) * abz) / (abx * abx + aby * aby + abz * abz || 1)
  t = t < 0 ? 0 : t > 1 ? 1 : t
  const x = a.x + t * abx - px, y = a.y + t * aby - py, z = a.z + t * abz - pz
  SD[0] = Math.sqrt(x * x + y * y + z * z); SD[1] = t
  return SD
}

// ---------------------------------------------------------------- weights (at most 2 influences)

function legWeights(P, n, body, ground) {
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
  const idx = new Uint16Array(4 * n), w = new Float32Array(4 * n), legOf = new Int16Array(n)

  // Slide each clay leg sideways onto its physics leg (bind time only); the shift fades across the hip band and at
  // borders between legs so nothing tears.
  const horiz = (x, y, z, L) => {
    const t = clamp((L.hip.y - y) / Math.max(1e-6, L.hip.y - L.foot.y), 0, 1)
    const a = t < 0.5 ? L.hip : L.knee, b = t < 0.5 ? L.knee : L.foot, s = t < 0.5 ? 2 * t : 2 * t - 1
    return Math.hypot(x - (a.x + s * (b.x - a.x)), z - (a.z + s * (b.z - a.z)))
  }
  const near0 = new Int16Array(n), edge0 = new Float32Array(n)
  const sum = legs.map(() => [0, 0, 0, 0, 0])
  for (let v = 0; v < n; v++) {
    const x = P[3 * v], y = P[3 * v + 1], z = P[3 * v + 2]
    let b1 = Infinity, b2 = Infinity, j1 = 0
    for (let j = 0; j < legs.length; j++) {
      const d = horiz(x, y, z, legs[j])
      if (d < b1) { b2 = b1; b1 = d; j1 = j } else if (d < b2) b2 = d
    }
    near0[v] = j1
    edge0[v] = legs.length > 1 ? smooth((b2 - b1) / (0.25 * spacing)) : 1
    if (y < ground + 0.5 * legLen && b1 < 0.5 * spacing + 2 * legs[j1].radius) {
      const L = legs[j1], t = Math.min(1, (L.knee.y - y) / Math.max(1e-6, L.knee.y - L.foot.y)), s = sum[j1]
      s[0] += x; s[1] += z; s[2] += L.knee.x + t * (L.foot.x - L.knee.x); s[3] += L.knee.z + t * (L.foot.z - L.knee.z); s[4]++
    }
  }
  const shift = sum.map((s) => (s[4] ? [(s[2] - s[0]) / s[4], (s[3] - s[1]) / s[4]] : [0, 0]))
  const shiftMax = Math.max(...shift.map(([x, z]) => Math.hypot(x, z))) / spacing
  for (let v = 0; v < n; v++) {
    const f = smooth((hipY + band - P[3 * v + 1]) / (2 * band)) * edge0[v], [dx, dz] = shift[near0[v]]
    P[3 * v] += dx * f; P[3 * v + 2] += dz * f
  }

  for (let v = 0; v < n; v++) {
    const x = P[3 * v], y = P[3 * v + 1], z = P[3 * v + 2]
    let best = Infinity, second = Infinity, li = 0, u = 0
    for (let j = 0; j < legs.length; j++) {
      const L = legs[j]
      const [d1, t1] = segDist(x, y, z, L.hip, L.knee)
      const [d2, t2] = segDist(x, y, z, L.knee, L.foot)
      const d = Math.min(d1, d2)
      if (d < best) { second = best; best = d; li = j; u = d1 <= d2 ? 0.5 * t1 : 0.5 + 0.5 * t2 } else if (d < second) second = d
    }
    const near = smooth((rOut - best) / (rOut - rIn)) * (legs.length > 1 ? smooth((second - best) / (0.25 * spacing)) : 1)
    const sHip = smooth((hipY + band - y) / (2 * band)) * near
    const sKnee = smooth((u - 0.32) / 0.36)
    const L = legs[li]
    const c = [[1, 1 - sHip], [L.upper, sHip * (1 - sKnee)], [L.lower, sHip * sKnee]].sort((a, b) => b[1] - a[1])
    const s = c[0][1] + c[1][1] || 1
    idx[4 * v] = c[0][0]; idx[4 * v + 1] = c[1][0]
    w[4 * v] = c[0][1] / s; w[4 * v + 1] = c[1][1] / s
    legOf[v] = sHip > 0.5 ? li : -1
  }
  return { idx, w, legOf, legLen, shiftMax }
}

function chainWeights(P, n, body, rest) {
  const ch = body.chain
  const pts = ch.map((b) => v3(rest.xpos, b))
  const segLen = pts[0].distanceTo(pts[1]) || 0.2
  pts.push(pts[ch.length - 1].clone().add(pts[ch.length - 1].clone().sub(pts[ch.length - 2])))
  const idx = new Uint16Array(4 * n), w = new Float32Array(4 * n), band = 0.5 * segLen
  for (let v = 0; v < n; v++) {
    let best = Infinity, k = 0, t = 0
    for (let s = 0; s < ch.length; s++) {
      const [d, tt] = segDist(P[3 * v], P[3 * v + 1], P[3 * v + 2], pts[s], pts[s + 1])
      if (d < best) { best = d; k = s; t = tt }
    }
    const along = t * segLen
    let b = k, wb = 0
    if (along < band && k > 0) { b = k - 1; wb = 0.5 * (1 - smooth(along / band)) }
    else if (segLen - along < band && k < ch.length - 1) { b = k + 1; wb = 0.5 * (1 - smooth((segLen - along) / band)) }
    idx[4 * v] = ch[k]; idx[4 * v + 1] = ch[b]
    w[4 * v] = 1 - wb; w[4 * v + 1] = wb
  }
  return { idx, w }
}

// ---------------------------------------------------------------- fit check

/** Worst edge stretch over the test poses, on a decimated edge set (every few triangles) to stay fast. */
function stretchMetric(P, edges, idx, w, restInv, poses, nb) {
  const M = Array.from({ length: nb }, () => new THREE.Matrix4())
  const tmpM = new THREE.Matrix4(), q = new THREE.Quaternion(), pv = new THREE.Vector3()
  const ne = edges.length / 2
  const used = new Int32Array(P.length / 3).fill(-1), verts = []
  for (let e = 0; e < 2 * ne; e++) if (used[edges[e]] < 0) { used[edges[e]] = verts.length; verts.push(edges[e]) }
  const Q = new Float32Array(3 * verts.length), L0 = new Float32Array(ne), HB = 2000, hist = new Uint32Array(HB)
  for (let e = 0; e < ne; e++) {
    const a = 3 * edges[2 * e], b = 3 * edges[2 * e + 1]
    L0[e] = Math.hypot(P[a] - P[b], P[a + 1] - P[b + 1], P[a + 2] - P[b + 2])
  }
  let worstP99 = 1, worstFrac = 0, worstMax = 1
  for (const pose of poses) {
    for (let b = 1; b < nb; b++) M[b].multiplyMatrices(bodyMatrix(pose.xpos, pose.xquat, b, tmpM, q, pv), restInv[b])
    for (let i = 0; i < verts.length; i++) {
      const v = verts[i], px = P[3 * v], py = P[3 * v + 1], pz = P[3 * v + 2]
      let x = 0, y = 0, z = 0
      for (let k = 0; k < 2; k++) {
        const ww = w[4 * v + k]
        if (!ww) continue
        const e = M[idx[4 * v + k]].elements
        x += ww * (e[0] * px + e[4] * py + e[8] * pz + e[12])
        y += ww * (e[1] * px + e[5] * py + e[9] * pz + e[13])
        z += ww * (e[2] * px + e[6] * py + e[10] * pz + e[14])
      }
      Q[3 * i] = x; Q[3 * i + 1] = y; Q[3 * i + 2] = z
    }
    let m = 0, cnt = 0, big = 0
    hist.fill(0)
    for (let e = 0; e < ne; e++) {
      if (L0[e] < 1e-6) continue
      const a = 3 * used[edges[2 * e]], b = 3 * used[edges[2 * e + 1]]
      const r = Math.hypot(Q[a] - Q[b], Q[a + 1] - Q[b + 1], Q[a + 2] - Q[b + 2]) / L0[e] // stretch only: inner-knee squash is normal
      cnt++
      hist[Math.min(HB - 1, Math.floor(r * 100))]++ // 0.01-wide bins, so the percentile is exact to 0.01
      if (r > 1.6) big++
      if (r > m) m = r
    }
    let acc = 0, bin = 0
    for (; bin < HB && acc < 0.99 * cnt; bin++) acc += hist[bin]
    worstP99 = Math.max(worstP99, bin / 100)
    worstFrac = Math.max(worstFrac, big / Math.max(1, cnt))
    worstMax = Math.max(worstMax, m)
  }
  return { p99: +worstP99.toFixed(3), frac_gt_1_6: +worstFrac.toFixed(4), max: +worstMax.toFixed(2), poses: poses.length, edges: ne }
}

function fixNormals(g, M) {
  const nrm = g.attributes.normal
  if (!nrm) return
  const N = new THREE.Matrix3().getNormalMatrix(M), v = new THREE.Vector3()
  for (let i = 0; i < nrm.count; i++) { v.fromBufferAttribute(nrm, i).applyNormalMatrix(N); nrm.setXYZ(i, v.x, v.y, v.z) }
  nrm.needsUpdate = true
}

// ---------------------------------------------------------------- ride mode motion (vertex shader, GPU only)

function rideMaterial(src, uniforms, style) {
  const mat = src.clone()
  if (style !== 'ripple' && style !== 'slither') return mat
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms)
    sh.vertexShader = 'uniform float uPhase, uAmp, uLow, uLen;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      ${style === 'ripple'
        // many legs: the lower third scuttles in a travelling wave along the body
        ? 'float lw = 1.0 - smoothstep(0.0, uLow, transformed.y); transformed.x += uAmp * lw * sin(uPhase + 9.0 * transformed.x / uLen + 7.0 * transformed.z / uLen);'
        // legless: a sideways wave runs from head to tail, growing towards the tail
        : 'float tw = clamp(0.5 - transformed.x / uLen, 0.0, 1.0); transformed.z += uAmp * tw * sin(uPhase - 6.2832 * transformed.x / uLen);'}`)
  }
  mat.customProgramCacheKey = () => 'clay-ride-' + style
  return mat
}

// ---------------------------------------------------------------- main

/**
 * Fit and bind. Returns { skin, report }; skin is null only for a broken mesh.
 * opts.guess: what the player drew (wheels -> car ride). opts.mode: force 'legs' | 'chain' | 'ride'.
 * opts.forwardAngle: override the auto facing (radians about y, GLB axes). opts.limits: override LIMITS.
 */
function* fitSteps(gltfScene, racer, opts = {}) {
  const t0 = performance.now()
  const lim = { ...LIMITS, ...(opts.limits || {}) }
  const report = { ok: false, mode: '', style: '', reason: '', metrics: {}, ms: 0 }
  const done = (skin) => { report.ms = +(performance.now() - t0).toFixed(1); return { skin, report } }
  const broken = (why) => { report.reason = why; return done(null) }

  const meshes = collectMeshes(gltfScene || new THREE.Group())
  if (!meshes.length) return broken('no mesh in the GLB')
  const geoms = meshes.map((m) => m.geometry.clone().applyMatrix4(m.matrixWorld))
  const counts = geoms.map((g) => g.attributes.position.count), n = counts.reduce((a, b) => a + b, 0)
  if (n < 30) return broken('mesh has almost no vertices')
  let P = new Float32Array(3 * n), off = 0
  for (const g of geoms) { P.set(g.attributes.position.array.subarray(0, 3 * g.attributes.position.count), off); off += 3 * g.attributes.position.count }
  for (let i = 0; i < P.length; i++) if (!Number.isFinite(P[i])) return broken('mesh has invalid vertex positions')

  yield
  const nb = creatureBodies(racer)
  const { rest, poses } = physicsPoses(racer)
  const body = describeBody(racer, rest, nb)
  const guess = String(opts.guess || racer?.meta?.guess || '')
  const wheeled = WHEELED.test(guess)

  // 1. orient: face -> +x (forward)
  const mark = facingMark(gltfScene)
  report.metrics.facingFrom = opts.forwardAngle != null ? 'option' : mark ? 'marker ' + mark : 'guess'
  const angle = mark && opts.forwardAngle == null ? MARK[mark] : facing(P, n, { ...opts, wheeled })
  const rot = new THREE.Matrix4().makeRotationY(angle)
  const tmp = new THREE.Vector3(), mbox = new THREE.Box3()
  for (let i = 0; i < n; i++) mbox.expandByPoint(tmp.set(P[3 * i], P[3 * i + 1], P[3 * i + 2]).applyMatrix4(rot))
  const ms = mbox.getSize(new THREE.Vector3()), ps = body.box.getSize(new THREE.Vector3())
  if (!(ms.x > 1e-6 && ms.y > 1e-6 && ms.z > 1e-6)) return broken('mesh is flat or empty')
  const mc = mbox.getCenter(new THREE.Vector3()), pc = body.box.getCenter(new THREE.Vector3())
  report.metrics.facingDeg = +((angle * 180) / Math.PI).toFixed(1)
  const restM = Array.from({ length: nb }, (_, b) => (b ? bodyMatrix(rest.xpos, rest.xquat, b, new THREE.Matrix4(), new THREE.Quaternion(), new THREE.Vector3()) : new THREE.Matrix4()))
  const restInv = restM.map((m) => m.clone().invert())
  const placed = (sx, sy, sz) => new THREE.Matrix4()
    .makeTranslation(pc.x, body.box.min.y, pc.z)
    .multiply(new THREE.Matrix4().makeScale(sx, sy, sz))
    .multiply(new THREE.Matrix4().makeTranslation(-mc.x, -mbox.min.y, -mc.z))
    .multiply(rot)
  const applyTo = (M) => { const Q = P.slice(); for (let i = 0; i < n; i++) { tmp.set(Q[3 * i], Q[3 * i + 1], Q[3 * i + 2]).applyMatrix4(M); Q[3 * i] = tmp.x; Q[3 * i + 1] = tmp.y; Q[3 * i + 2] = tmp.z } return Q }
  const edgesOf = (every) => {
    const edges = []
    let base = 0
    for (const g of geoms) {
      const ix = g.index ? g.index.array : null, cnt = ix ? ix.length : g.attributes.position.count
      for (let f = 0; f + 2 < cnt; f += 3 * every) {
        const a = base + (ix ? ix[f] : f), b = base + (ix ? ix[f + 1] : f + 1), c = base + (ix ? ix[f + 2] : f + 2)
        edges.push(a, b, b, c, c, a)
      }
      base += g.attributes.position.count
    }
    return edges
  }
  const every = Math.max(1, Math.round(n / 2500)) // ~2.5k triangles is plenty for a 99th percentile

  // 2. try to bend with the skeleton
  let bind = null, why = ''
  const tryLegs = opts.mode ? opts.mode === 'legs' : !wheeled && body.legs.length > 0
  const tryChain = opts.mode ? opts.mode === 'chain' : !wheeled && !!body.chain && ms.x > 1.5 * ms.y
  if (tryLegs && body.legs.length) {
    const sx = ps.x / ms.x, sy = ps.y / ms.y
    const sz = clamp(ps.z / ms.z, 0.6 * Math.sqrt(sx * sy), 1.6 * Math.sqrt(sx * sy))
    const aspect = Math.max(sx, sy, sz) / Math.min(sx, sy, sz)
    const PM = placed(sx, sy, sz), Q = applyTo(PM), ground = body.box.min.y
    yield
    const W = legWeights(Q, n, body, ground)
    yield
    let low = 0, stray = 0
    const share = body.legs.map(() => 0)
    for (let v = 0; v < n; v++) {
      if (W.legOf[v] >= 0) share[W.legOf[v]]++
      if (Q[3 * v + 1] < ground + 0.12 * W.legLen) { low++; if (W.legOf[v] < 0) stray++ }
    }
    Object.assign(report.metrics, { aspectFix: +aspect.toFixed(2), legShift: +W.shiftMax.toFixed(3), strayFeet: +(stray / Math.max(1, low)).toFixed(3) })
    const empty = share.findIndex((s) => s / n < lim.minLegShare)
    if (aspect > lim.maxAspectFix) why = `clay proportions too far from the physics body (${aspect.toFixed(1)}x)`
    else if (W.shiftMax > lim.legShift) why = `clay legs sit ${W.shiftMax.toFixed(2)} leg-spacings from the physics legs`
    else if (empty >= 0) why = `physics leg ${empty} has no clay leg around it`
    else if (stray / Math.max(1, low) > lim.strayFeet) why = 'clay touches the ground away from the physics feet'
    else {
      const st = stretchMetric(Q, edgesOf(every), W.idx, W.w, restInv, poses.length ? poses : [rest], nb)
      report.metrics.stretch = st
      if (st.p99 > lim.stretchP99 || st.frac_gt_1_6 > lim.stretchFrac) why = `clay would stretch too much when the legs move (p99 ${st.p99}x)`
      else bind = { mode: 'legs', Q, W, M: PM }
    }
  } else if (tryChain && body.chain) {
    // match length; a raised head may stand above the flat physics chain instead of being squashed
    const sx = ps.x / ms.x, sy = clamp(ps.y / ms.y, 0.6 * sx, sx), sz = clamp(ps.z / ms.z, 0.6 * Math.sqrt(sx * sy), 1.6 * Math.sqrt(sx * sy))
    const PM = placed(sx, sy, sz), Q = applyTo(PM)
    yield
    const W = chainWeights(Q, n, body, rest)
    yield
    const st = stretchMetric(Q, edgesOf(every), W.idx, W.w, restInv, poses.length ? poses : [rest], nb)
    report.metrics.stretch = st
    if (st.p99 > lim.stretchP99 || st.frac_gt_1_6 > lim.stretchFrac) why = `clay would stretch too much when the body bends (p99 ${st.p99}x)`
    else bind = { mode: 'chain', Q, W, M: PM }
  } else why = wheeled ? 'a vehicle rides on the torso' : body.legs.length ? 'skeleton binding not tried' : 'short legless body rides on the torso'
  report.reason = bind ? '' : why
  yield

  // 3. build the scene objects. object3D is in MuJoCo axes; `inner` turns the race-space (y up) work into z up.
  const object3D = new THREE.Group()
  object3D.name = 'clay-skin'
  const inner = new THREE.Group()
  inner.rotation.x = Math.PI / 2
  object3D.add(inner)
  const data = racer.data
  const created = []
  const q = new THREE.Quaternion(), p = new THREE.Vector3(), M = new THREE.Matrix4()
  let update

  if (bind) {
    const bones = restM.map((m) => { const b = new THREE.Bone(); b.matrixAutoUpdate = false; b.matrixWorld.copy(m); return b })
    const skeleton = new THREE.Skeleton(bones, restInv.map((m) => m.clone()))
    let o = 0
    geoms.forEach((g, k) => {
      const c = counts[k]
      g.attributes.position.array.set(bind.Q.subarray(3 * o, 3 * (o + c)))
      g.attributes.position.needsUpdate = true
      g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(bind.W.idx.slice(4 * o, 4 * (o + c)), 4))
      g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(bind.W.w.slice(4 * o, 4 * (o + c)), 4))
      fixNormals(g, bind.M)
      o += c
      const mesh = new THREE.SkinnedMesh(g, meshes[k].material)
      mesh.frustumCulled = false
      mesh.castShadow = mesh.receiveShadow = true
      mesh.bind(skeleton, new THREE.Matrix4())
      inner.add(mesh)
    })
    created.push(skeleton)
    update = () => {
      inner.updateWorldMatrix(true, false)
      const W0 = inner.matrixWorld, xpos = data.xpos, xquat = data.xquat
      for (let b = 1; b < nb; b++) bones[b].matrixWorld.multiplyMatrices(W0, bodyMatrix(xpos, xquat, b, M, q, p))
    }
  } else {
    // ride: uniform scale (keeps the doodle's proportions) by side-view area, feet on the physics ground
    const s = Math.min(Math.sqrt((ps.x * ps.y) / (ms.x * ms.y)), (1.5 * ps.x) / ms.x)
    const rideM = placed(s, s, s), Q = applyTo(rideM)
    const torso0 = v3(rest.xpos, 1), ground = body.box.min.y
    const legsN = body.legs.length, height = ms.y * s, length = ms.x * s
    const style = wheeled ? 'car' : legsN >= 5 ? 'ripple' : legsN >= 3 ? 'trot' : (!legsN && length > 1.8 * height) ? 'slither' : 'waddle'
    report.style = style
    const uniforms = { uPhase: { value: 0 }, uAmp: { value: 0 }, uLow: { value: 0.34 * height }, uLen: { value: length } }
    let o = 0
    geoms.forEach((g, k) => {
      const c = counts[k], arr = g.attributes.position.array
      for (let i = 0; i < c; i++) { // torso-local, ground at y=0 under the torso
        arr[3 * i] = Q[3 * (o + i)] - torso0.x; arr[3 * i + 1] = Q[3 * (o + i) + 1] - ground; arr[3 * i + 2] = Q[3 * (o + i) + 2] - torso0.z
      }
      g.attributes.position.needsUpdate = true
      g.computeBoundingSphere()
      fixNormals(g, rideM)
      o += c
      const mat = rideMaterial(meshes[k].material, uniforms, style)
      created.push(mat)
      const mesh = new THREE.Mesh(g, mat)
      mesh.castShadow = mesh.receiveShadow = true
      mesh.frustumCulled = false
      inner.add(mesh)
    })
    const rider = inner.children.slice()
    const lift = torso0.y - ground // torso height above the feet at rest
    const qYaw = new THREE.Quaternion(), qTilt = new THREE.Quaternion(), qW = new THREE.Quaternion(), fwd = new THREE.Vector3()
    const idQ = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), Xa = new THREE.Vector3(1, 0, 0), Za = new THREE.Vector3(0, 0, 1)
    const R = new THREE.Matrix4(), S = new THREE.Matrix4(), T = new THREE.Matrix4()
    const k0 = RIDE_TILT[style] ?? RIDE_TILT.default
    let tumble = 0, lastT = -1, lastYaw = 0, lastV = 0, lean = 0, pitch = 0, wheelPhase = 0
    update = () => {
      const now = racer.time ?? 0, dt = lastT < 0 ? 0 : clamp(now - lastT, 0, 0.1)
      lastT = now
      bodyMatrix(data.xpos, data.xquat, 1, M, q, p)
      fwd.set(1, 0, 0).applyQuaternion(q)
      const yaw = Math.atan2(-fwd.z, fwd.x)
      qYaw.setFromAxisAngle(Y, yaw)
      qTilt.copy(qYaw).invert().multiply(q) // the torso's own pitch and roll
      const down = (racer.downFor > 0 || racer.dazed > 0) ? 1 : 0
      tumble += (down - tumble) * clamp(dt * (down ? 10 : 4), 0, 1)
      qW.copy(idQ).slerp(qTilt, k0 + (1 - k0) * tumble)
      // gait motion
      const th = clamp(racer.throttle ?? 1, 0, 1), ph = racer.phase ?? now * 12
      const speed = data.qvel ? Math.hypot(data.qvel[0], data.qvel[1]) : 0
      let roll = 0, tip = 0, bob = 0, sq = 0
      if (style === 'waddle') { roll = 0.14 * th * Math.sin(ph); sq = 0.06 * th * Math.abs(Math.sin(ph)); bob = 0 }
      else if (style === 'trot') { tip = 0.06 * th * Math.sin(ph); sq = 0.04 * th * Math.abs(Math.sin(2 * ph)) }
      else if (style === 'ripple') { sq = 0.03 * th * Math.abs(Math.sin(2 * ph)) }
      else if (style === 'car' && dt > 0) {
        wheelPhase += speed * dt * 9
        const yawRate = Math.atan2(Math.sin(yaw - lastYaw), Math.cos(yaw - lastYaw)) / dt
        lean += (clamp(-0.06 * yawRate * speed, -0.18, 0.18) - lean) * clamp(dt * 6, 0, 1) // body rolls out of a turn
        pitch += (clamp(-0.05 * (speed - lastV) / dt, -0.12, 0.12) - pitch) * clamp(dt * 5, 0, 1) // squats when it speeds up
        roll = lean; tip = pitch
        bob = 0.012 * height * Math.sin(wheelPhase) * Math.min(1, speed) // suspension
      }
      lastYaw = yaw; lastV = speed
      uniforms.uPhase.value = style === 'car' ? wheelPhase : ph
      uniforms.uAmp.value = (style === 'ripple' ? 0.05 : 0.08) * length * th * (1 - tumble)
      // world = torso position (minus rest lift, so the feet stay on the ground) * yaw * part tilt * gait sway about the feet
      inner.updateWorldMatrix(true, false)
      // upright it pivots about its feet; tumbling it turns about the torso centre
      T.makeTranslation(p.x, p.y - lift * (1 - tumble) + bob, p.z)
      R.makeRotationFromQuaternion(qTilt.copy(qYaw).multiply(qW))
      T.multiply(R).multiply(S.makeTranslation(0, -lift * tumble, 0))
      T.multiply(S.makeRotationAxis(Xa, roll)).multiply(S.makeRotationAxis(Za, tip))
      const sy = 1 - sq, sxz = 1 / Math.sqrt(sy)
      T.multiply(S.makeScale(sxz, sy, sxz))
      for (const m of rider) { m.matrixAutoUpdate = false; m.matrix.copy(T); m.matrixWorldNeedsUpdate = true }
    }
  }

  function dispose() {
    object3D.removeFromParent()
    object3D.traverse((o) => o.geometry?.dispose?.())
    created.forEach((c) => c.dispose?.())
  }
  update()
  report.ok = true
  report.mode = bind ? bind.mode : 'ride'
  report.metrics.verts = n
  return done({ object3D, update, dispose, report })
}

/** Fit and bind in one go. Returns { skin, report }; skin is null only for a broken mesh. */
export function fitClaySkin(gltfScene, racer, opts) {
  const it = fitSteps(gltfScene, racer, opts)
  let r
  while (!(r = it.next()).done);
  return r.value
}

/** { object3D (MuJoCo axes), update(), dispose(), report } or null when the GLB has no usable mesh. */
export function makeClaySkin(gltfScene, racer, opts) {
  try {
    return fitClaySkin(gltfScene, racer, opts).skin
  } catch (e) {
    console.warn('clay-skin: kept the plain body', e)
    return null
  }
}

/**
 * Same as makeClaySkin, but gives the browser a frame between fitting phases (orient, weights, stretch test, build),
 * so no single block of main-thread work is long even on a cold page.
 */
export async function makeClaySkinAsync(gltfScene, racer, opts) {
  try {
    const it = fitSteps(gltfScene, racer, opts)
    let r
    while (!(r = it.next()).done) await new Promise((res) => (typeof requestAnimationFrame === 'function' ? requestAnimationFrame(() => res()) : setTimeout(res, 0)))
    return r.value.skin
  } catch (e) {
    console.warn('clay-skin: kept the plain body', e)
    return null
  }
}
