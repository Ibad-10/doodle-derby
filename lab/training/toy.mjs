import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { smooth } from './replay.mjs'

const mint = 0x35ce95, pine = 0x078f78, ink = 0x202039, cream = 0xfff4cd
const red = 0xe93340, honey = 0xffae26, belly = 0xffdc75
const v = (...p) => new T.Vector3(...p)
const materials = new Map()
const clay = new T.MeshStandardMaterial({ vertexColors: true, roughness: .77 })
const sphere = new T.SphereGeometry(1, 22, 14)

function group(parent, ...p) {
  const g = new T.Group()
  parent.add(g)
  if (p.length) g.position.set(...p)
  return g
}

function put(parent, geometry, color, x, y, z) {
  if (!materials.has(color)) materials.set(color, new T.MeshStandardMaterial({ color, roughness: .74 }))
  const m = new T.Mesh(geometry, materials.get(color))
  m.position.set(x, y, z)
  parent.add(m)
  return m
}

function dot(g, c, x, y, z, w, d = w, h = w) {
  const m = put(g, sphere, c, x, y, z)
  m.scale.set(w, d, h)
  return m
}

function box(g, c, x, y, z, w, d, h, r = 0) {
  return put(g, r ? new RoundedBoxGeometry(w, d, h, 2, r) : new T.BoxGeometry(w, d, h), c, x, y, z)
}

function stroke(g, c, r, ...points) {
  const curve = new T.CatmullRomCurve3(points.map(p => v(...p)))
  return put(g, new T.TubeGeometry(curve, 18, r, 8), c, 0, 0, 0)
}

// Bake rigid pieces into a single draw per moving part.
function bake(g) {
  const parts = g.children.map(m => {
    m.updateMatrix()
    const geo = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()
    geo.applyMatrix4(m.matrix)
    const rgb = new Float32Array(geo.attributes.position.count * 3)
    for (let i = 0; i < rgb.length; i += 3) m.material.color.toArray(rgb, i)
    geo.setAttribute('color', new T.BufferAttribute(rgb, 3))
    return geo
  })
  g.clear().add(new T.Mesh(mergeGeometries(parts), clay))
}

function lizard(root, plan) {
  const body = group(root)
  dot(body, mint, 0, 0, 0, .516, .192, .177)
  dot(body, belly, .015, 0, -.071, .455, .18, .123)
  dot(body, mint, .39, 0, .084, .18, .166, .19)
  const tail = plan.tail
  for (let i = 0; i < 11; i++) {
    const f = i / 10, r = .132 - .104 * f
    dot(body, mint, -.34 - tail * f, 0, .205 * f ** 2, r + .037, r, r)
  }
  for (let i = 0; i < 7; i++) {
    const x = .25 - i * .148, z = .167 - x * x * .22
    const r = .082 - .006 * i
    dot(body, honey, x, 0, z, r, r * .69, r * 1.32).rotation.y = -.29
  }
  for (const [x, z, r] of [[-.19,.038,.043],[-.095,.084,.026],[-.061,.013,.032],[.095,.062,.048],[.178,.012,.022]]) {
    const y = -.192 * Math.sqrt(1 - (x / .516) ** 2 - (z / .177) ** 2)
    dot(body, pine, x, y, z, r, .011, r).rotation.x = -z * 5
  }
  bake(body)

  const head = group(root, .528, 0, .2)
  head.rotation.z = -.48
  dot(head, mint, .03, 0, .03, .29, .252, .229)
  dot(head, belly, .159, 0, -.050, .21, .219, .105)
  dot(head, mint, .151, 0, .006, .23, .235, .125)
  for (const s of [-1, 1]) {
    dot(head, pine, .33, s*.083, .077, .018, .016, .019)
    dot(head, 0xff8272, .038, s*.244, -.006, .051, .014, .028)
  }
  stroke(head, 0x522731, .009, [.103,-.234,-.032],[.2,-.217,-.071],[.32,-.137,-.062],[.371,0,-.046],[.32,.137,-.062],[.15,.226,-.052])
  bake(head)
  const eyes = group(head, .045, 0, .155)
  for (const s of [-1, 1]) {
    dot(eyes, mint, -.03, s*.145, -.012, .13)
    dot(eyes, 0xfffcf3, .038, s*.166, .013, .105)
    dot(eyes, ink, .105, s*.166 - .045, .014, .061, .061, .071)
    dot(eyes, 0xffffff, .126, s*.166 - .089, .048, .020)
  }
  bake(eyes)

  const scarf = group(root, .363, 0, .112)
  scarf.rotation.y = .58
  dot(scarf, red, 0, 0, 0, .21, .218, .069)
  dot(scarf, 0xff4143, 0, 0, .055, .21, .212, .058)
  dot(scarf, red, -.115, -.144, .07, .083)
  bake(scarf)
  const tie = group(root, .29, -.16, .231)
  box(tie, red, -.17, 0, 0, .39, .048, .106, .022)
  for (const x of [-.32, -.274]) box(tie, cream, x, 0, 0, .022, .052, .108, .009)
  bake(tie)

  // The fixture's hip has X then Y hinges. Each knee has one Y hinge.
  const legs = Array.from({ length: plan.legs }, (_, i) => {
    const s = i % 2 ? -1 : 1, dz = -plan.leg_length * .4944, dy = s * .0224
    const hip = group(root, (i < 2 ? 1 : -1) * plan.body_length * .4, s*.09, -.03)
    dot(hip, s < 0 ? mint : pine, 0, dy * 2, dz/2, .089, .082, .139)
    const knee = group(hip, 0, dy, dz)
    dot(knee, s < 0 ? 0x29bd88 : 0x087e69, 0, dy, dz/2, .067, .067, .116)
    dot(knee, honey, .029, dy, dz, .098, .077, .056)
    for (const y of [-.04, 0, .04]) dot(knee, belly, .1, dy + y, dz, .036, .03, .033)
    bake(knee)
    return { hip, knee, foot:v(.029,dy,dz) }
  })
  const point = v()
  return (q, t, cheering) => {
    root.quaternion.set(q[4], q[5], q[6], q[3]).normalize()
    // The recording has soft sand and a smaller head. Lift the whole skin
    // out of the hard belt without changing the angles or erasing airtime.
    let floor = 0
    legs.forEach(({ hip, knee, foot }, i) => {
      const k = 7 + 3*i
      hip.rotation.set(q[k], q[k+1], 0)
      knee.rotation.y = q[k+2]
      point.copy(foot).applyQuaternion(knee.quaternion).add(knee.position)
        .applyQuaternion(hip.quaternion).add(hip.position).applyQuaternion(root.quaternion)
      floor = Math.max(floor, .052-point.z)
    })
    point.set(.75,-.09,.165).applyQuaternion(root.quaternion)
    root.position.z += Math.max(0, floor-q[2], .127-point.z-q[2])
    eyes.scale.z = Math.min(1, .08 + Math.abs(t % 3.3 - 1.84) * 13)
    head.rotation.z = -.48 - .29 * cheering
    tie.rotation.y = .2 + Math.sin(t*10) * .12
  }
}

function treadmill(stage) {
  const deck = group(stage)
  const frame = group(deck)
  box(frame, 0x98233a, 0,0,-.192, 2.55,1.06,.179,.086)
  for (const s of [-1,1]) {
    box(frame, red, 0,s*.482,-.127, 2.64,.15,.22,.073)
    box(frame, 0xff7761, 0,s*.536,-.071, 2.5,.044,.029,.014)
    box(frame, ink, s*1.013,0,-.27, .35,.89,.1,.04)
    for (let i = 0; i < 3; i++) box(frame, 0x951932, s*(.59+i*.084),-.559,-.149,.042,.01,.081,.004).rotation.y = -.33
    dot(frame, 0x782637, s*1.108,-.553,-.133,.102,.025,.102)
    dot(frame, honey, s*1.108,-.57,-.133,.078,.025,.078)
    dot(frame, cream, s*1.108,-.59,-.133,.036,.011,.036)
    for (let j = 0; j < 2; j++) box(frame, belly, s*.236,-.562,-.112-j*.048,.19-j*.06,.019,.027,.009)
  }
  dot(frame, 0xa82431,0,-.56,-.131,.142,.036,.142)
  dot(frame, honey,0,-.584,-.131,.122,.032,.122)
  const star = new T.Shape()
  for (let i = 0; i < 10; i++) {
    const r = i%2 ? .044 : .09
    star[i ? 'lineTo' : 'moveTo'](r*Math.sin(i*Math.PI/5), r*Math.cos(i*Math.PI/5))
  }
  put(frame, new T.ExtrudeGeometry(star, { depth:.009, bevelThickness:.004, bevelSize:.004, bevelSegments:2 }), cream,0,-.62,-.13).rotation.x = Math.PI/2
  bake(frame)
  const belt = box(deck, 0x214250,0,0,-.088,2.48,.879,.175,.075)
  const ribs = group(deck)
  for (let i = -9; i <= 9; i++) {
    const x = i * .116
    box(ribs,0x172b3e,x,0,.002,.011,.802,.004)
    if (!(i%2)) for (const s of [-1,1]) box(ribs,cream,x+.053,.342*s,.006,.104,.034,.005)
  }
  bake(ribs)
  return (x, distance, ice) => {
    deck.position.x = x
    belt.material.color.setHex(ice ? 0x407eb2 : 0x214250)
    ribs.position.x = .232*Math.round(distance/.232) - distance
  }
}

function finish(stage) {
  const line = group(stage)
  box(line,cream,0,0,-.31,.26,3.2,.016)
  for (let i = 0; i < 32; i++) box(line,ink,i%2 ? .05 : -.05,(i-15.5)*.1,-.299,.1,.1,.01)
  const y = .58
  put(line,new T.CylinderGeometry(.035,.035,1.05,16),cream,0,y,.21).rotation.x = Math.PI/2
  for (let i = 0; i < 7; i++) put(line,new T.CylinderGeometry(.036,.036,.084,16),red,0,y,i*.15-.22).rotation.x = Math.PI/2
  dot(line,honey,0,y,.749,.067)
  box(line,cream,-.284,y,.46,.54,.032,.37,.012)
  for (let i = 0; i < 12; i++) {
    const row = Math.floor(i/3)
    box(line,ink,-.081-(2*(i%3)+row%2)*.085,y-.019,.59-row*.086,.086,.01,.086)
  }
  bake(line)
  return line
}

function shade(parent, w, d, opacity) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 96
  const ctx = canvas.getContext('2d')
  const fill = ctx.createRadialGradient(48,48,0,48,48,48)
  fill.addColorStop(0,'#10152a')
  fill.addColorStop(.55,'#16223999')
  fill.addColorStop(1,'#273f5b00')
  ctx.fillStyle = fill
  ctx.fillRect(0,0,96,96)
  const shadow = new T.Mesh(new T.PlaneGeometry(w,d),new T.MeshBasicMaterial({
    map:new T.CanvasTexture(canvas), transparent:true, opacity, depthWrite:false
  }))
  parent.add(shadow)
  return shadow
}

export function toy(canvas, plan) {
  const renderer = new T.WebGLRenderer({ canvas, alpha:true, antialias:true })
  const scene = new T.Scene()
  // Stay in the recorder's coordinates: X forward, Z up.
  const camera = new T.OrthographicCamera(-1,1,1,-1,.1,30)
  camera.up.set(0,0,1)
  camera.position.set(3.1,-10,2.85)
  camera.lookAt(0,0,0)
  const sun = new T.DirectionalLight(0xffebcb,2.21)
  sun.position.set(-3,-5,8)
  const edge = new T.DirectionalLight(0xfff1d6,2.4)
  edge.position.set(3,5,4)
  scene.add(sun,edge,new T.HemisphereLight(0xf9fcff,0xe4dbff,1.74))
  const stage = group(scene)
  const runner = group(stage)
  const pose = lizard(runner, plan)
  const belt = treadmill(stage)
  const checks = finish(stage)
  const base = shade(stage,3.7,1.82,.54)
  const contact = shade(stage,1.8,.757,.75)
  const ground = shade(stage,1.73,.944,.48)
  let headroom
  return {
    resize(w,h,room) {
      const wide = w/h >= 1.46
      const scale = Math.min(w/2.98, h/(room ? 4.85 : wide ? 2.77 : 3.98))
      const horizon = room ? .785 : .638
      headroom = (horizon - (room ? .57 : wide ? .253 : .379))*h/scale
      camera.left = -w/scale/2
      camera.right = -camera.left
      camera.top = h/scale*horizon
      camera.bottom = camera.top - h/scale
      camera.updateProjectionMatrix()
      renderer.setPixelRatio(Math.min(2,devicePixelRatio))
      renderer.setSize(w,h,false)
      return scale
    },
    draw(state, t, hatch, cheer) {
      const { q, leaving, lineX } = state
      stage.scale.setScalar(Math.min(1,headroom/(state.height ?? 1)))
      const travel = leaving ? q[0] : 0
      const down = smooth((travel - 1.04)/.73)
      const follow = leaving ? travel - .28*Math.sin(travel * Math.PI / (lineX-.96)) + .34*down : 0
      const x = leaving ? .09 + travel-follow : .09 + .125*Math.tanh(q[0]*1.5)
      stage.position.z = .25*down
      runner.position.set(x, q[1]*.115, q[2]-.32*down+.13*Math.sin(hatch*Math.PI))
      runner.scale.setScalar(hatch)
      runner.visible = hatch > .01
      pose(q,t,cheer)
      belt(-follow, leaving ? 0 : q[0], state.ice)
      base.position.set(-follow,0,-.322)
      contact.position.set(x,0,.013)
      contact.material.opacity = hatch*(1-down)*Math.max(.12,1-q[2])
      ground.position.set(x,0,-.298)
      ground.material.opacity = .55*down
      checks.visible = leaving
      if (leaving) checks.position.x = lineX - follow
      renderer.render(scene,camera)
      return { ...renderer.info.render, zoom:stage.scale.x }
    }
  }
}
