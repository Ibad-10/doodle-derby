// Surface effects: sand that splashes, ice that scratches and sprays, snow that puffs, for all racers at once.
//
//   const fx = makeSurfaceFx(racers, { quality: 'high', lane })   // lane: the game's (racer, index) => lateral position
//   zUpGroup.add(fx.object3D); every frame after the physics step: fx.update(dt, camera); when done: fx.dispose()
//
// Space: object3D's local frame is the simulator's own (x forward, y left, z up). Racer i's physics point (x, y, z)
// is drawn at (x, y - racer.y + lane(racer, i), z), the same mapping the game uses for its clay bodies.
// Reads racer.data (geom_xpos, qpos, qvel, xmat), racer.parts/shapes(), racer.meta, racer.events; never writes to a racer.
// Budget: 2 draw calls (one Points pool, one InstancedMesh of ground decals), 2200 + 300 elements ('low': a quarter),
// nothing allocated in update().
import * as THREE from 'three'

const LANES = [-0.95, 0.95, -2.85, 2.85]
const defaultLane = (r, i) => LANES[i % 4] + 0.74 * Math.tanh(r.y) // same as the game's Snowplay lane()
const SAND = 0, ICE = 1, SNOW = 2, GRASS = 3, MUD = 4, JELLY = 5
const surfaceOf = { sand: SAND, ice: ICE, snow: SNOW, grass: GRASS, mud: MUD, jelly: JELLY }
// particle kinds
const GRAIN = 0, DUST = 1, SHARD = 2, GLINT = 3, PUFF = 4, FLAKE = 5, PETAL = 6, DROP = 7
const SECOND = [0, 1, 0, 1, 0, 1, 1, 0] // kinds drawn in the surface's second colour
// decal kinds (fragment shader shapes)
const PRINT = 0, SCRATCH = 1, CRACK = 2, TRACK = 3, TRAIL = 4, RING = 5

const PCOL = [ // per surface and kind, linear-ish RGB
  [[0.80, 0.62, 0.36], [0.93, 0.84, 0.66]], // sand: grain, dust
  [[0.86, 0.97, 1.00], [1.00, 1.00, 1.00]], // ice: shard, glint
  [[0.97, 0.98, 1.00], [1.00, 1.00, 1.00]], // snow: puff, flake
  [[0.30, 0.62, 0.20], [1.00, 0.72, 0.84]], // grass: blade, petal
  [[0.30, 0.19, 0.09], [0.42, 0.28, 0.14]], // mud: heavy drop, splat
  [[0.90, 0.08, 0.16], [1.00, 0.62, 0.68]], // jelly: shiny drop, highlight
]

const pointsVS = `
attribute float aSize; attribute float aAlpha; attribute vec3 aColor;
varying float vAlpha; varying vec3 vColor;
uniform float uScale;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  float d = -mv.z;
  vAlpha = aAlpha * smoothstep(0.6, 1.6, d); // never smear the lens: fade what flies right up to the camera
  vColor = aColor;
  gl_PointSize = aSize * uScale / max(d, 0.1);
}`
const pointsFS = `
varying float vAlpha; varying vec3 vColor;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float r = length(c) * 2.0;
  float a = smoothstep(1.0, 0.55, r) * vAlpha;
  if (a < 0.01) discard;
  gl_FragColor = vec4(vColor * (1.0 - 0.18 * r), a);
}`
const decalVS = `
attribute vec4 aData; attribute vec3 aColor; // kind, alpha, seed, grow
varying vec2 vUv; varying vec4 vData; varying vec3 vColor;
void main() {
  vUv = uv; vData = aData; vColor = aColor;
  gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
}`
const decalFS = `
varying vec2 vUv; varying vec4 vData; varying vec3 vColor;
float h(float n) { return fract(sin(n) * 43758.5453); }
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float kind = vData.x, alpha = vData.y, seed = vData.z, grow = vData.w;
  float d = length(p), a = 0.0; vec3 col = vColor;
  if (kind < 0.5) {            // footprint: dark dent with a soft lighter rim
    a = smoothstep(1.0, 0.75, d) * 0.55; col *= mix(0.62, 1.12, smoothstep(0.55, 0.95, d));
  } else if (kind < 1.5) {     // skate scratch: thin bright line, tapered
    a = smoothstep(0.35, 0.0, abs(p.y)) * smoothstep(1.0, 0.6, abs(p.x)) * 0.8;
  } else if (kind < 2.5) {     // crack: jagged spokes that grow outwards
    float ang = atan(p.y, p.x) / 6.2832 + 0.5;
    float n = 7.0, k = floor(ang * n), f = fract(ang * n);
    float jag = 0.5 + 0.18 * sin(d * 23.0 + seed * 9.0 + k * 3.1) * (0.4 + h(k + seed));
    float line = smoothstep(0.06, 0.0, abs(f - jag) * (1.0 + 2.0 * d)) * step(0.2, h(k * 7.0 + seed));
    float ring = smoothstep(0.03, 0.0, abs(d - 0.45 - 0.1 * h(k + seed * 3.0))) * 0.6;
    a = max(line, ring) * smoothstep(1.0, 0.8, d) * step(d, grow) * 0.9;
  } else if (kind < 3.5) {     // deep snow track: shadowed hollow, bright raised edge
    float rim = smoothstep(0.7, 0.88, d) * smoothstep(1.0, 0.9, d);
    float hole = smoothstep(0.85, 0.55, d);
    col = mix(vColor * 0.78, vec3(1.0), rim); a = max(hole * 0.45, rim * 0.5);
  } else if (kind > 4.5) {     // jelly wobble: a ring that runs outwards
    float r = 0.15 + 0.8 * grow;
    a = smoothstep(0.12, 0.0, abs(d - r)) * (1.0 - grow); col = mix(vColor, vec3(1.0), 0.65); // light, glossy ring on red
  } else {                     // ploughed trail: dark furrow, light ridges
    float e = abs(p.y);
    col = mix(vColor * 0.65, vColor * 1.15, smoothstep(0.35, 0.8, e)); a = smoothstep(1.0, 0.75, e) * 0.55;
  }
  a *= alpha;
  if (a < 0.01) discard;
  gl_FragColor = vec4(col, a);
}`

/**
 * One instance for all racers. opts.quality: 'high' (default) or 'low' (a quarter of the particles and decals).
 * opts.lane(racer, index): lateral draw position of racer `index` (pass the game's lane()); defaults to the Snowplay formula.
 * opts.colors: ground colours { sand, ice, snow } used to tint prints and trails (hex strings).
 */
export function makeSurfaceFx(racers, opts = {}) {
  const low = opts.quality === 'low'
  const NP = low ? 550 : 2200, ND = low ? 75 : 300, rate = low ? 0.4 : 1
  const lane = opts.lane || defaultLane
  const ground = [opts.colors?.sand || '#e2c48a', opts.colors?.ice || '#cfe9f7', opts.colors?.snow || '#f4f6fa', opts.colors?.grass || '#5e9e3a',
    opts.colors?.mud || '#5a3d24', opts.colors?.jelly || '#e0404a'].map((c) => new THREE.Color(c))

  // ---- particle pool (Points, 1 draw call)
  const pos = new Float32Array(3 * NP), col = new Float32Array(3 * NP), size = new Float32Array(NP), alpha = new Float32Array(NP)
  const vel = new Float32Array(3 * NP), life = new Float32Array(NP), maxLife = new Float32Array(NP), base = new Float32Array(NP)
  const grav = new Float32Array(NP), drag = new Float32Array(NP), kind = new Uint8Array(NP), grow = new Float32Array(NP)
  const pg = new THREE.BufferGeometry()
  pg.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage))
  pg.setAttribute('aColor', new THREE.BufferAttribute(col, 3).setUsage(THREE.DynamicDrawUsage))
  pg.setAttribute('aSize', new THREE.BufferAttribute(size, 1).setUsage(THREE.DynamicDrawUsage))
  pg.setAttribute('aAlpha', new THREE.BufferAttribute(alpha, 1).setUsage(THREE.DynamicDrawUsage))
  pg.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6)
  const pmat = new THREE.ShaderMaterial({ vertexShader: pointsVS, fragmentShader: pointsFS, uniforms: { uScale: { value: 400 } },
    transparent: true, depthWrite: false })
  const points = new THREE.Points(pg, pmat)
  points.frustumCulled = false
  points.renderOrder = 2
  const buf = new THREE.Vector2()
  points.onBeforeRender = (renderer, scene, camera) => {
    renderer.getDrawingBufferSize(buf)
    pmat.uniforms.uScale.value = 0.5 * buf.y * (camera.projectionMatrix?.elements[5] || 1)
  }

  // ---- ground decals (InstancedMesh, 1 draw call)
  const dgeo = new THREE.PlaneGeometry(1, 1)
  const dData = new Float32Array(4 * ND), dCol = new Float32Array(3 * ND)
  dgeo.setAttribute('aData', new THREE.InstancedBufferAttribute(dData, 4).setUsage(THREE.DynamicDrawUsage))
  dgeo.setAttribute('aColor', new THREE.InstancedBufferAttribute(dCol, 3).setUsage(THREE.DynamicDrawUsage))
  const dmat = new THREE.ShaderMaterial({ vertexShader: decalVS, fragmentShader: decalFS, transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
  const decals = new THREE.InstancedMesh(dgeo, dmat, ND)
  decals.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  decals.frustumCulled = false
  decals.renderOrder = 1
  const dAge = new Float32Array(ND).fill(1e9), dLife = new Float32Array(ND).fill(1), dGrow = new Float32Array(ND)
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1)
  M.makeScale(0, 0, 0)
  for (let i = 0; i < ND; i++) decals.setMatrixAt(i, M)

  const object3D = new THREE.Group()
  object3D.name = 'surface-fx'
  object3D.add(decals, points)

  // ---- per racer contact points: foot spheres (legs) or the body segments that rest on the ground (legless)
  const R = racers.map((r) => {
    const parts = r.parts || r.shapes()
    let feet = parts.filter((s) => s.kind === 'sphere' && s.body !== 1)
    const legless = feet.length === 0
    if (legless) feet = parts.filter((s) => s.kind === 'capsule')
    const n = feet.length
    return { r, feet, legless, n, prev: new Float32Array(3 * n), touch: new Uint8Array(n), acc: new Float32Array(n),
      travel: new Float32Array(n), air: false, lastSpeed: 0, trailX: -1e9, trailY: 0, first: true, dust: 0, glint: 0 }
  })

  let pNext = 0, dNext = 0, clock = 0
  const rnd = Math.random
  function surfaceAt(r, x) {
    const e = r.edges
    let i = 0
    while (i < e.length - 1 && x > e[i]) i++
    return surfaceOf[r.meta.track[i][0]] ?? SAND
  }
  function spawn(k, s, x, y, z, vx, vy, vz, sz, lf, g, dr) {
    const i = pNext
    pNext = (pNext + 1) % NP
    pos[3 * i] = x; pos[3 * i + 1] = y; pos[3 * i + 2] = z
    vel[3 * i] = vx; vel[3 * i + 1] = vy; vel[3 * i + 2] = vz
    const c = PCOL[s][SECOND[k]], j = 0.9 + 0.2 * rnd()
    col[3 * i] = c[0] * j; col[3 * i + 1] = c[1] * j; col[3 * i + 2] = c[2] * j
    kind[i] = k; base[i] = sz; size[i] = sz; life[i] = lf; maxLife[i] = lf; grav[i] = g; drag[i] = dr
    grow[i] = k === PUFF ? 1.8 : k === DUST ? 0.8 : 0
    alpha[i] = 1
  }
  function decal(k, s, x, y, yaw, sx, sy, lf, seed = rnd()) {
    const i = dNext
    dNext = (dNext + 1) % ND
    Q.setFromAxisAngle(Z, yaw)
    M.compose(P.set(x, y, 0.006 + 0.0004 * (i % 8)), Q, S.set(sx, sy, 1))
    decals.setMatrixAt(i, M)
    const g = ground[s]
    dCol[3 * i] = g.r; dCol[3 * i + 1] = g.g; dCol[3 * i + 2] = g.b
    const grows = k === CRACK || k === RING
    dData[4 * i] = k; dData[4 * i + 1] = 1; dData[4 * i + 2] = seed; dData[4 * i + 3] = grows ? 0 : 2
    dAge[i] = 0; dLife[i] = lf; dGrow[i] = k === RING ? 0.7 : grows ? 0.35 : 0 // seconds to grow fully
    decals.instanceMatrix.needsUpdate = true
  }
  // material-specific bursts, used for landings, falls, hits and surface changes
  function burst(s, x, y, n, power) {
    n = Math.round(n * rate)
    for (let k = 0; k < n; k++) {
      const a = rnd() * 6.2832, v = power * (0.4 + rnd())
      if (s === SAND) spawn(GRAIN, s, x, y, 0.03, Math.cos(a) * v, Math.sin(a) * v, 1.2 + 2.2 * rnd() * power, 0.03 + 0.02 * rnd(), 1.2, 9.8, 0.4)
      else if (s === ICE) spawn(k % 4 ? SHARD : GLINT, s, x, y, 0.03, Math.cos(a) * v * 1.6, Math.sin(a) * v * 1.6, 0.6 + 1.2 * rnd() * power, k % 4 ? 0.022 : 0.05, 0.7, 9.8, 0.2)
      else if (s === SNOW) spawn(k % 3 ? FLAKE : PUFF, s, x, y, 0.05, Math.cos(a) * v * 0.7, Math.sin(a) * v * 0.7, 0.8 + 1.6 * rnd() * power, k % 3 ? 0.03 : 0.16, k % 3 ? 1.6 : 1.0, k % 3 ? 2.5 : 0.6, k % 3 ? 1.5 : 3)
      else if (s === GRASS) spawn(k % 3 ? GRAIN : PETAL, s, x, y, 0.04, Math.cos(a) * v * 0.6, Math.sin(a) * v * 0.6, 1.0 + 1.8 * rnd() * power, k % 3 ? 0.028 : 0.04, 1.6, k % 3 ? 5 : 1.6, k % 3 ? 1.2 : 2.2)
      else if (s === MUD) spawn(DROP, s, x, y, 0.03, Math.cos(a) * v * 0.8, Math.sin(a) * v * 0.8, 0.8 + 1.4 * rnd() * power, 0.045 + 0.03 * rnd(), 1.0, 12, 0.2)
      else spawn(k % 4 ? DROP : GLINT, s, x, y, 0.04, Math.cos(a) * v * 0.7, Math.sin(a) * v * 0.7, 1.2 + 1.6 * rnd() * power, k % 4 ? 0.035 : 0.05, 0.9, 9.8, 0.3)
    }
    if (s === MUD) decal(PRINT, MUD, x, y, rnd() * 6.28, 0.3 * power + 0.12, 0.24 * power + 0.1, 8) // a dark splat
    if (s === JELLY) decal(RING, JELLY, x, y, 0, 0.9, 0.9, 0.9) // the jelly wobbles outwards
    if (s === SAND && rate > 0) for (let k = 0; k < 4; k++) spawn(DUST, s, x, y, 0.1, (rnd() - 0.5) * 0.6, (rnd() - 0.5) * 0.6, 0.3 + 0.3 * rnd(), 0.32, 2.2, 0.1, 1.2)
  }

  function update(dt, camera) { // camera is accepted for API symmetry; the shader fades near-lens particles itself
    dt = Math.min(Math.max(dt || 0, 0), 0.1)
    clock += dt
    for (let ri = 0; ri < R.length; ri++) {
      const st = R[ri], r = st.r, d = r.data, gp = d.geom_xpos, qv = d.qvel, xm = d.xmat // read each view once
      const off = lane(r, ri) - r.y // physics y -> drawn y
      const speed = Math.hypot(qv[0], qv[1])
      const fx = xm[9], fy = xm[12], yaw = Math.atan2(fy, fx) // torso forward (body 1)
      const here = surfaceAt(r, r.x)
      // events from this physics step
      const ev = r.events || []
      for (let k = 0; k < ev.length; k++) {
        const e = ev[k]
        if (e.type === 'terrain') { // crossing a border: a burst of both materials
          const was = surfaceAt(r, r.x - 0.4)
          burst(was, r.x, r.y + off, 18, 1); burst(here, r.x, r.y + off, 18, 1)
        } else if (e.type === 'fall' || e.type === 'hit') {
          burst(here, r.x, r.y + off, e.type === 'fall' ? 46 : 34, 1.3)
          if (here === ICE) decal(CRACK, ICE, r.x, r.y + off, rnd() * 6.28, 0.9, 0.9, 4)
          if (here === SNOW) decal(TRACK, SNOW, r.x, r.y + off, yaw, 0.7, 0.5, 8)
        } else if (e.type === 'jump') burst(here, r.x, r.y + off, 10, 0.6)
      }
      // landings (from the torso height), and braking
      const z = d.qpos[2], z0 = r.meta.z0
      if (z > z0 + 0.25) st.air = true
      else if (st.air && z < z0 + 0.06) {
        st.air = false
        burst(here, r.x, r.y + off, 28, 1.1)
        if (here === ICE) decal(CRACK, ICE, r.x, r.y + off, rnd() * 6.28, 0.7, 0.7, 4)
      }
      const decel = st.first ? 0 : (st.lastSpeed - speed) / Math.max(dt, 1e-3)
      st.lastSpeed = speed
      // contact points
      for (let k = 0; k < st.n; k++) {
        const s = st.feet[k], g = s.geom, x = gp[3 * g], y = gp[3 * g + 1], zz = gp[3 * g + 2]
        const vx = st.first || dt === 0 ? 0 : (x - st.prev[3 * k]) / dt, vy = st.first || dt === 0 ? 0 : (y - st.prev[3 * k + 1]) / dt
        st.prev[3 * k] = x; st.prev[3 * k + 1] = y; st.prev[3 * k + 2] = zz
        const touching = zz < s.radius + 0.025
        const was = st.touch[k]
        st.touch[k] = touching ? 1 : 0
        if (!touching || st.first) continue
        const surf = surfaceAt(r, x), dy = y + off, footV = Math.hypot(vx, vy)
        const push = st.legless ? speed : Math.max(speed, footV)
        // prints and tracks on touchdown (legs) or every 12 cm (legless, ploughing)
        if (!st.legless && !was && speed > 0.15) {
          if (surf === SAND) decal(PRINT, SAND, x, dy, yaw, 2.4 * s.radius + 0.05, 1.8 * s.radius + 0.04, 8)
          else if (surf === SNOW) decal(TRACK, SNOW, x, dy, yaw, 2.0 * s.radius + 0.05, 1.6 * s.radius + 0.04, 8)
          else if (surf === GRASS) decal(PRINT, GRASS, x, dy, yaw, 2.2 * s.radius + 0.04, 1.6 * s.radius + 0.03, 6) // flattened grass
          if (surf !== ICE) burst(surf, x, dy, 4, 0.35) // mud adds a dark splat print, jelly a wobble ring
        }
        st.travel[k] += footV * dt
        if (surf === ICE && st.travel[k] > 0.12 && footV > 0.25) { // skate scratches along the foot's path
          st.travel[k] = 0
          decal(SCRATCH, ICE, x, dy, Math.atan2(vy, vx), Math.min(0.5, 0.15 + footV * 0.12), 0.035, 8)
        }
        if (st.legless && k === 0 && Math.hypot(x - st.trailX, dy - st.trailY) > 0.12) { // ploughed trail under the head segment
          st.trailX = x; st.trailY = dy
          if (surf !== ICE) decal(TRAIL, surf, x, dy, yaw, 0.2, 2.4 * s.radius, 8) // a furrow, in sand or snow
          else decal(SCRATCH, ICE, x, dy, yaw, 0.22, 0.05, 8)
        }
        // continuous spray, scaled by speed
        const kick = surf === ICE ? 0 : surf === MUD || surf === JELLY ? 0.5 : 1 // heavy stuff flies less often
        st.acc[k] += rate * dt * kick * (st.legless ? 10 : 26) * Math.min(push, 4) / Math.max(1, st.n / 4)
        while (st.acc[k] >= 1) {
          st.acc[k] -= 1
          const back = -(0.6 + 0.9 * rnd()) * Math.min(push, 3), side = (rnd() - 0.5) * 1.6
          if (surf === SAND) spawn(GRAIN, SAND, x, dy, 0.02, back + vx * 0.2, side, 0.6 + 1.4 * rnd(), 0.022 + 0.018 * rnd(), 1.1, 9.8, 0.3)
          else if (surf === SNOW) spawn(rnd() < 0.7 ? FLAKE : PUFF, SNOW, x, dy, 0.03, back * 0.6, side * 0.6, 0.5 + 1.1 * rnd(), rnd() < 0.7 ? 0.025 : 0.11, 1.0, 2.2, 1.6)
          else if (surf === GRASS) { // blades flick up and tumble down; now and then a petal floats
            const petal = rnd() < 0.25
            spawn(petal ? PETAL : GRAIN, GRASS, x, dy, 0.03, back * 0.5, side * 0.7, 0.9 + 1.4 * rnd(), petal ? 0.04 : 0.026, petal ? 1.8 : 1.0, petal ? 1.4 : 6, petal ? 2.4 : 1.0)
          } else if (surf === MUD) spawn(DROP, MUD, x, dy, 0.02, back * 0.5, side * 0.5, 0.4 + 0.9 * rnd(), 0.04 + 0.03 * rnd(), 0.9, 12, 0.2) // heavy brown drops
          else spawn(rnd() < 0.8 ? DROP : GLINT, JELLY, x, dy, 0.03, back * 0.5, side * 0.6, 0.8 + 1.3 * rnd(), 0.032, 0.8, 9.8, 0.4) // shiny red droplets
        }
        // ice: bright shards when a planted foot slips sideways, or the racer brakes hard
        const sideSlip = Math.abs(-vx * Math.sin(yaw) + vy * Math.cos(yaw))
        if (surf === ICE && (sideSlip > 0.6 || decel > 2.5) && rnd() < rate * dt * 30) {
          for (let q = 0; q < 3; q++) spawn(SHARD, ICE, x, dy, 0.02, (rnd() - 0.5) * 1.5 - 0.5 * vx, Math.sign(vy || 1) * (0.5 + rnd()) * 1.4, 0.4 + 0.9 * rnd(), 0.02, 0.55, 9.8, 0.3)
        }
        if (surf === ICE && rnd() < rate * dt * 2.5) spawn(GLINT, ICE, x + (rnd() - 0.5) * 0.3, dy + (rnd() - 0.5) * 0.3, 0.01, 0, 0, 0, 0.06, 0.35, 0, 0)
      }
      // faint drifting sand dust around a moving racer
      if (here === SAND && speed > 0.5) {
        st.dust += rate * dt * 2.2
        while (st.dust >= 1) { st.dust -= 1; spawn(DUST, SAND, r.x - 0.2 - 0.4 * rnd(), r.y + off + (rnd() - 0.5) * 0.6, 0.06, -0.3 * speed * rnd(), (rnd() - 0.5) * 0.3, 0.15 + 0.2 * rnd(), 0.3, 2.4, 0.05, 1.0) }
      }
      st.first = false
    }

    // integrate particles
    for (let i = 0; i < NP; i++) {
      if (life[i] <= 0) { if (alpha[i] !== 0) { alpha[i] = 0; size[i] = 0 } continue }
      life[i] -= dt
      const k = kind[i], i3 = 3 * i
      const dr = Math.exp(-drag[i] * dt)
      vel[i3] *= dr; vel[i3 + 1] *= dr; vel[i3 + 2] = vel[i3 + 2] * dr - grav[i] * dt
      pos[i3] += vel[i3] * dt; pos[i3 + 1] += vel[i3 + 1] * dt; pos[i3 + 2] += vel[i3 + 2] * dt
      if (pos[i3 + 2] < 0.008) { // settle on the ground: stop and fade out
        pos[i3 + 2] = 0.008
        vel[i3] = vel[i3 + 1] = vel[i3 + 2] = 0
        if (life[i] > 0.4) life[i] = 0.4
      }
      if (pos[i3 + 2] > 0.9) { pos[i3 + 2] = 0.9; vel[i3 + 2] = Math.min(0, vel[i3 + 2]) } // never a curtain in front of the player
      const t = 1 - life[i] / maxLife[i]
      size[i] = base[i] * (1 + grow[i] * t)
      alpha[i] = (k === DUST ? 0.16 : k === PUFF ? 0.55 : 0.95) * Math.min(1, life[i] / 0.4) * Math.min(1, t * 12 + 0.2)
      if (k === GLINT) alpha[i] *= 0.5 + 0.5 * Math.sin(clock * 40 + i)
      if (life[i] <= 0) { alpha[i] = 0; size[i] = 0 }
    }
    pg.attributes.position.needsUpdate = pg.attributes.aColor.needsUpdate = pg.attributes.aSize.needsUpdate = pg.attributes.aAlpha.needsUpdate = true

    // age decals
    let dirty = false
    for (let i = 0; i < ND; i++) {
      if (dAge[i] > dLife[i]) continue
      dAge[i] += dt
      const t = dAge[i] / dLife[i]
      dData[4 * i + 1] = t >= 1 ? 0 : Math.min(1, (1 - t) * 3) // hold, then fade over the last third
      if (dGrow[i]) dData[4 * i + 3] = Math.min(1, dAge[i] / dGrow[i]) // cracks spread, jelly rings run outwards
      dirty = true
    }
    if (dirty) dgeo.attributes.aData.needsUpdate = true
    if (dirty) dgeo.attributes.aColor.needsUpdate = true
  }

  function dispose() {
    object3D.removeFromParent()
    pg.dispose(); pmat.dispose(); dgeo.dispose(); dmat.dispose(); decals.dispose?.()
  }
  return { object3D, update, dispose }
}
