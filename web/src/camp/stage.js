import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// The toy deck and flag from lab/training, in the recorder's Z-up space.
const ink = 0x202039, cream = 0xfff4cd
const red = 0xe93340, honey = 0xffae26, belly = 0xffdc75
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

export function toy(canvas) {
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
  const belt = treadmill(stage)
  const checks = finish(stage)
  const base = shade(stage,3.7,1.82,.54)
  const contact = shade(stage,1.8,.757,.75)
  const ground = shade(stage,1.73,.944,.48)
  const bounds = new T.Box3(), point = new T.Vector3(), local = new T.Matrix4()
  let headroom, scale, width, height, middle, floor

  function fit(skin) {
    runner.clear()
    if (!skin) return
    const obj = skin.object3D
    skin.update()
    obj.updateMatrixWorld(true)
    bounds.setFromObject(obj, true)
    width = Math.max(.01, bounds.max.x - bounds.min.x)
    height = Math.max(.01, bounds.max.z - bounds.min.z)
    middle = (bounds.min.x + bounds.max.x) / 2
    floor = bounds.min.z
    runner.add(obj)
  }

  return {
    fit,
    resize(w, h, compact) {
      const wide = w/h >= 1.46
      scale = Math.min(w/2.98, h/(compact ? 4.85 : wide ? 2.88 : 3.98))
      const horizon = compact ? .785 : .638
      headroom = (horizon - (compact ? .57 : wide ? .25 : .39))*h/scale
      camera.left = -w/scale/2
      camera.right = -camera.left
      camera.top = h/scale*horizon
      camera.bottom = camera.top - h/scale
      camera.updateProjectionMatrix()
      renderer.setPixelRatio(Math.min(2,devicePixelRatio))
      renderer.setSize(w,h,false)
      return scale
    },
    draw(r, skin, beat, bounce, stretch) {
      const travel = beat.travel ?? 0
      const down = T.MathUtils.smoothstep(travel,.36,.7)
      const follow = travel*3.1 + T.MathUtils.smoothstep(travel,.62,1)*camera.right
      const x = .18*Math.sin(travel*Math.PI) - .33*down
      stage.position.z = .25*down
      belt(-follow, travel ? 0 : r?.x ?? 0, beat.ice)
      base.position.set(-follow,0,-.322)
      checks.visible = travel > 0
      checks.position.x = 4.04 - travel*3.1
      contact.visible = ground.visible = runner.visible = !!skin
      if (skin) {
        const size = Math.min(2.08/width, headroom/height)
        runner.scale.set(size, size, size*stretch)
        runner.position.set(x-(r.x+middle)*size,-r.y*size,bounce-.32*down-floor*size)
        skin.update()
        // Sample the deformed silhouette: a clay nose or foot may extend
        // past the physics shapes. Lift it out of the belt, preserving jumps.
        runner.updateMatrixWorld(true)
        bounds.makeEmpty()
        runner.traverse(m => {
          if (!m.isMesh) return
          local.copy(runner.matrixWorld).invert().multiply(m.matrixWorld)
          const n = m.geometry.attributes.position.count
          for (let i=0; i<n; i+=Math.max(1,Math.floor(n/240))) {
            bounds.expandByPoint(m.getVertexPosition(i,point).applyMatrix4(local))
          }
        })
        const lift = Math.max(0, floor - bounds.min.z*stretch) * size
        const high = (bounds.max.z*stretch-floor)*size + lift + bounce
        const framing = Math.min(1, headroom/Math.max(.01,high), 2.27 / Math.max(.01,(bounds.max.x-bounds.min.x)*size))
        stage.scale.setScalar(framing)
        runner.position.z += lift
        runner.position.x = x-(bounds.max.x+bounds.min.x)*size/2
        runner.position.y = -(bounds.max.y+bounds.min.y)*size/2
        skin.update()
        contact.position.set(x,0,.013)
        contact.scale.x = ground.scale.x = width*size/1.9
        contact.material.opacity = (1-down)*Math.max(.12,.86-bounce-(bounds.min.z-floor)*size)
        ground.position.set(x,0,-.298)
        ground.material.opacity = .55*down
      }
      renderer.render(scene,camera)
    },
    dispose() {
      runner.clear()
      scene.traverse(m => {
        if (!m.isMesh) return
        m.geometry.dispose()
        m.material.map?.dispose()
        m.material.dispose()
      })
      renderer.dispose()
    }
  }
}
