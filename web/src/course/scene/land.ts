import * as T from 'three'
import type { Road } from '../course.js'
import type { Level } from './follow'
import { Clay, cream, gold, ink, random, red } from './clay'
import type { Contact } from './hazards'
import type { Library } from './models'
import { busy, verge } from './place'

function cactus(k: Clay, h: number, rand: () => number) {
  const green = rand() < .5 ? '#23865e' : '#459854'
  k.tube(green, [0, 0, h / 2], .28, .24, h, undefined, 8)
  k.ball(green, [0, 0, h], [.24, .24, .25], undefined, 6)
  for (const i of [-1, 1]) {
    const z = h * (.36 + rand() * .26)
    k.box(green, [0, i * .32, z], [.34, .8, .34], .14)
    k.ball(green, [0, i * .55, z + .34 * h / 2.4], [.2, .2, .52 * h / 2.4], undefined, 6)
  }
  for (const i of [-1, 0, 1])
    k.ball('#f43a57', [0, i * .11, h + .26], [.1, .09, .16], [-i * .55, 0, 0], 5)
}

function pine(k: Clay, h: number) {
  k.tube('#854435', [0, 0, .17 * h], .18, .13, .38 * h, undefined, 6)
  for (let i = 0; i < 3; i++) {
    const z = (.35 + i * .22) * h, width = (.32 - i * .065) * h
    k.add(new T.ConeGeometry(width, h * .4, 8, 1, true).rotateX(Math.PI / 2),
      i === 1 ? '#12596a' : '#15455e', [0, 0, z])
    k.tube('#faffff', [0, 0, z + .075 * h], width * .985, 0, h * .395, undefined, 8)
  }
}

function lodge(k: Clay) {
  k.box('#9f4240', [0, 0, 1.55], [3.3, 3.7, 3.4], .12)
  k.box('#a94137', [0, 0, 3.22], [3.25, 2.56, 2.56], 0, [Math.PI / 4, 0, 0])
  for (const i of [-1, 1]) {
    k.box(ink, [0, 1.1 * i, 4.02], [4, 3.2, .26], 0, [-i * .76, 0, 0])
    k.box('#ffffff', [0, 1.1 * i, 4.21], [4.1, 3.34, .26], .1, [-i * .76, 0, 0])
    k.box(gold, [-1.66, i * .89, 1.86], [.06, .89, 1.15])
    k.box(ink, [-1.7, i * .89, 1.86], [.05, .075, 1.18])
    k.box(ink, [-1.7, i * .89, 1.86], [.05, .92, .08])
  }
  k.box('#693839', [.9, .87, 4.73], [.55, .55, 1.66])
  k.box(cream, [.9, .87, 5.55], [.68, .68, .17], .075)
}

function lizard(k: Clay) {
  k.ball('#bc5735', [0, 0, .24], [.94, .83, .68])
  const green = '#85ce31'
  k.ball(green, [0, 0, .93], [.48, .25, .18])
  k.ball(green, [.56, -.05, .83], [.47, .095, .09], [0, .23, -.25])
  k.ball(green, [-.46, 0, 1.08], [.3, .32, .25])
  for (const i of [-1, 1]) {
    k.ball(cream, [-.57, i * .18, 1.24], [.12, .12, .13])
    k.ball(ink, [-.65, i * .19, 1.26], [.066, .07, .084])
    for (const d of [-1, 1]) k.ball(green, [d * .24, i * .25, .83], [.11, .23, .07])
  }
  k.box(red, [-.84, 0, 1.06], [.31, .06, .04])
}

// A folded skyline, with a broken snowline or ledges in the sandstone.
function ridge(k: Clay, snow: boolean, rand: () => number) {
  const count = k.low ? 48 : 88
  const colors = (snow ? ['#617ea4','#799ac1','#e6f2ff','#ffffff'] :
    ['#9e4b49','#ae5340','#e88855','#b9543e','#d66b42','#ffad6b']).map(c => new T.Color(c))
  const n = colors.length, start = k.positions.length / 3
  for (let i = 0; i < count; i++) {
    const a = i * Math.PI * 2 / count
    const radius = 91 + 9*rand()
    const h = snow ? 11 + 15*rand() + 5*Math.cos(7*a) : 8 + 6*Math.cos(5*a) + 2*Math.floor(3*rand())
    const line = h*(.52+.23*rand())
    const heights = snow ? [-5,line,line+1.3,h] : [-5,h*.45,h*.49,h*.59,h-.7,h]
    for (const [j,c] of colors.entries()) {
      const d = radius + (snow ? heights[j]*.65 : [0,4,4,5,6,5][j])
      const t = a + (snow && j === n-1 ? .039 : 0)
      k.positions.push(d*Math.cos(t),d*Math.sin(t),heights[j])
      k.colors.push(c.r,c.g,c.b)
      if (j === n-1) continue
      const b = start+i*n+j, next = start+((i+1)%count)*n+j
      k.indices.push(b,b+1,next,next,b+1,next+1)
    }
  }
  const g = k.geometry()
  g.deleteAttribute('normal')
  g.computeVertexNormals()
  return g
}

function dune(k: Clay, snow: boolean, height: number, color: string) {
  const shape = new T.SphereGeometry(1, k.low ? 6 : 10, k.low ? 3 : 5, 0, Math.PI*2, 0, Math.PI/2)
  shape.rotateX(Math.PI/2)
  const p = shape.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i)
    p.setXYZ(i, x*8, y*7.8 + (snow ? .9 : 2.9)*z*z, height*z*(1-.41*x*x) + .94*x)
  }
  shape.computeVertexNormals()
  k.add(shape, color, [0,0,0])
}

export function land(r: Road, snow: boolean, quality: Level, mat: T.Material, models?: Library) {
  const rand = random(121), w = r.width / 2
  const jungle = r.course.id === 'jungle', candy = r.course.id === 'candy'
  const group = new T.Group()
  const distant = new Clay(!quality)
  const mid = r.at(r.length / 2), floorZ = Math.min(...r.points.map(p => p.z)) - 3
  distant.box(jungle ? '#18bdb6' : candy ? '#ffbdc6' : snow ? '#cce4fa' : '#eb8743', [mid.x, mid.y, floorZ - 1], [330, 330, 2])
  const peaks = quality ? 12 : 8
  for (let i = 0; i < peaks; i++) {
    const a = i * Math.PI * 2 / peaks, x = 96 * Math.cos(a), y = 96 * Math.sin(a)
    distant.base.setPosition(mid.x, mid.y, floorZ + 3)
    if (i % 2 === 0) {
      const z = 16 + rand() * 8
      for (let j = -1; j <= 1; j++)
        distant.ball(snow ? '#ffffff' : '#fff1d9', [x * .89, y * .84 + j * 5, z + rand()], [6, 6, 2.8 - Math.abs(j)], undefined, 6)
    }
  }
  if (jungle || candy) {
    for (let i = 0; i < 20; i++) {
      const a = i*Math.PI/10
      const cap = new T.SphereGeometry(1,8,4,0,Math.PI*2,0,Math.PI/2).rotateX(Math.PI/2)
      distant.add(cap.scale(18,18,10+rand()*13), jungle ? i%2 ? '#116653' : '#36984c' : i%2 ? '#cf80da' : '#ffa965',
        [80*Math.cos(a),80*Math.sin(a),-3])
    }
  } else distant.add(ridge(new Clay(!quality), snow, rand), '#ffffff', [0,0,0])
  // Stay inside the tightest bend radius. Drop a skirt to the valley floor.
  const ground = new Clay()
  const soil = new T.Color(jungle ? '#47993f' : candy ? '#ffc697' : snow ? '#d1e8ff' : '#f4ae65')
  const water = new T.Color('#10bcb6'), foam = new T.Color('#a4ffde')
  for (const sign of [-1, 1]) {
    const river = jungle && sign === 1
    const banks = river ? [-.1,2.06,2.15,2.29,4.46,4.52] : [-.1,4.46,4.52]
    for (let s = -16; s <= r.length + 16; s++) {
      for (const [j, d] of banks.entries()) {
        const p = r.at(s, sign * (w + d + (river && j > 0 && j < 4 ? .28*Math.sin(s*.53) : 0)))
        const n = ground.positions.length / 3
        const skirt = j === banks.length-1
        ground.positions.push(p.x, p.y, skirt ? floorZ : p.z - .05)
        const shade = skirt ? .51 : .94 + .06*Math.sin(s*.78+sign*j)
        const tint = river && j >= 2 ? j === 2 ? foam : water : soil
        ground.colors.push(tint.r*shade, tint.g*shade, tint.b*shade)
        if (j && s > -16) {
          const prev = n - banks.length
          const face = [prev-1, n-1, n, prev-1, n, prev]
          ground.indices.push(...(sign > 0 ? face : face.reverse()))
        }
      }
      if (river && s%3 === 0 && Math.abs(s-r.length) > 7) {
        distant.at(r, s, w+3.32+.43*Math.sin(s), -.027)
        distant.ball('#8ef6e2', [0,0,0], [.72,.057,.025], undefined, 5)
        distant.ball('#dbfff0', [.31,.21,0], [.34,.045,.023], undefined, 5)
      }
    }
  }
  const g = ground.geometry()
  g.deleteAttribute('normal')
  g.computeVertexNormals()
  distant.base.identity()
  distant.add(g, '#ffffff', [0,0,0])
  const floor = new T.Mesh(distant.geometry(), mat)
  floor.receiveShadow = true
  group.add(floor)
  const sections: { start: number; end: number; s: number; roots: [number, number, number][] }[] = []
  const batches = new Map<string,T.InstancedMesh>()
  const sites: { s: number; name: string; matrix: T.Matrix4; tint: T.Color; sphere: T.Sphere }[] = []
  const k = new Clay(!quality)
  function plant(name: string, s: number, side: number, scale: number, height: number, z = -.14) {
    const p = r.at(s, side), turn = p.yaw + (rand()-.5)*1.44
    const matrix = new T.Matrix4().makeRotationZ(turn).scale(new T.Vector3(scale,scale,height)).setPosition(p.x,p.y,p.z+z)
    const tint = new T.Color().setRGB(.79+rand()*.3,.86+rand()*.18,.79+rand()*.24)
    if (snow && name === 'Shale') tint.multiply(new T.Color().setRGB(.47,1.28,3.05))
    const hill = name === 'Hill'
    const sphere = new T.Sphere(new T.Vector3(p.x,p.z+z+height*(hill ? 4 : 1.6),-p.y),
      hill ? Math.hypot(5.5*scale, height*7) : height*(jungle || candy ? 3.7 : 2.6))
    sites.push({ name, s, matrix, tint, sphere })
  }
  let species = 0
  for (let start = -10; start < r.length + 10; start += 15) {
    const first = k.indices.length
    const roots: [number, number, number][] = []
    for (const sign of [-1, 1]) {
      if (jungle || candy) {
        if (!models?.Tree) continue
        for (let i = 0; i < 2; i++) {
          const s = start + i*7.5 + rand()*1.7, far = sign*(15+rand()*3)
          if (verge(r,s,far,7.2)) plant('Hill',s,far,1+rand()*.3,.83+rand()*.61,floorZ-r.at(s).z)
          const bank = sign*(8.48+rand()*.32)
          if (Math.abs(s-r.length) < 8 || busy(r,s,.54) || !verge(r,s,bank,2.84)) continue
          const temple = jungle && sign < 0 && i === 0
          plant(temple ? 'Temple' : 'Tree',s,bank,.84+rand()*.25,.85+rand()*.49)
          if (jungle && sign === 1) {
            k.at(r,s,bank,-.04)
            k.ball('#61ae3f',[0,0,0],[1.13,.79,.22],undefined,7)
          }
          roots.push([s,bank,3.48])
          if (!temple && !busy(r,s+2.43,1.36) && verge(r,s+2.43,bank,1.54)) {
            const edge = jungle && sign > 0 ? 7.4 : bank
            plant('Border',s+2.43,edge,.93,1.12)
            roots.push([s+2.43,edge,2.39])
          }
        }
        continue
      }
      for (let i = 0; i < 3; i++) {
        const s = start + i * 5 + rand() * 2
        const sideFar = sign * (w + 11.5 + rand() * 2)
        const h = 5 + rand() * 8
        if (verge(r, s, sideFar, 10) && !r.obstacles.some(o =>
          (o.kind === 'lift' || o.kind === 'zipper' || o.kind === 'snowball' || o.kind === 'boulder') &&
          Math.abs(o.s-s) < (o.kind === 'snowball' || o.way === 'along' ? 21 : 10))) {
          k.at(r, s, sideFar, -3, rand())
          if (snow) {
            const height = .65 * h
            dune(k, true, height, '#c7def8')
            if (models?.Pine && i !== 1 && quality) plant('Pine',s,sideFar,1.3,1.46,height-3.68)
          } else {
            dune(k, false, 4.7+rand()*2, i % 2 ? '#fbb965' : '#f5a65a')
            k.at(r, s, sideFar + sign * 5, -4)
            if (i !== 1 && verge(r, s, sideFar + sign * 5, 8)) {
              k.tube('#a64938', [0, 0, h * .5], 7, 5.3, h, undefined, 8)
              k.tube('#d67647', [0, 0, h * .66], 6.14, 6, .72, undefined, 8)
              k.tube('#f39a5f', [0, 0, h], 5.68, 5.35, .87, undefined, 8)
            }
          }
        }
        if ((!quality && i === 2) || busy(r, s, 3.6) || Math.abs(s - r.length) < 8 || Math.abs(s) < 5) continue
        const side = sign * (w + 2.7 + rand() * .52)
        if (!verge(r, s, side, 2.3)) continue
        k.at(r, s, side, -.19, rand() * 1.6 - .8)
        roots.push([s, side, snow ? 3.7 : 2.45])
        if (models?.Shale) {
          const name = snow ? 'Pine' : ['Saguaro','Cluster','Barrel'][species++ % 3]
          plant(name,s,side,.79+rand()*.34,.82+rand()*.56)
          const size = .47+rand()*.51
          if (verge(r,s-1.13,side+sign*.38,1.04))
            plant('Shale',s-1.13,side+sign*.38,size,size*(.57+rand()*.47))
          continue
        }
        if (snow) pine(k, 2.5 + rand() * 3.5)
        else if (i !== 2) cactus(k, 1.45 + rand() * 1.64, rand)
        for (let j = 0; j < Math.max(1, quality); j++) {
          const radius = .26 + rand() * .58
          k.ball(snow ? '#f5fbff' : j % 2 ? '#ea783e' : '#fc9142',
            [rand() * 1.1, sign * .45, .05], [radius, radius * .72, radius * 1.12], [rand(), 0, 0], 5)
        }
      }
    }
    const house = start + 10, bank = start === 35 ? -9 : 9
    if (snow && [20, 35, 80].includes(start) && Math.abs(house - r.length) > 11 &&
        !busy(r, house, 5.5) && verge(r, house, bank, 3.48)) {
      k.at(r, house, bank, -.45, start === 35 ? -.4 : .4)
      lodge(k)
    }
    if (!snow && !jungle && !candy && start === 5 && !busy(r, 11) && verge(r, 11, w + 2, 1.7)) {
      k.at(r, 11, w + 2, -.14, .72)
      lizard(k)
      roots.push([11, w + 2, 3])
    }
    sections.push({ start:first, end:k.indices.length, s:start+7, roots })
  }
  const middle = new T.Mesh(k.geometry(),mat)
  group.add(middle)
  for (const name of new Set(sites.map(site => site.name))) for (const suffix of quality ? ['', 'Low'] : ['Low']) {
    const mesh = new T.InstancedMesh(models![name+suffix],mat,sites.length)
    mesh.name = name+suffix
    mesh.frustumCulled = false
    mesh.receiveShadow = true
    group.add(mesh)
    batches.set(mesh.name,mesh)
  }
  const frustum = new T.Frustum(), projection = new T.Matrix4()
  function arrange(s: number, camera?: T.Camera) {
    if (camera) frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
    for (const mesh of batches.values()) mesh.count = 0
    for (const site of sites) {
      const ahead = site.s-s
      if (camera && (ahead < -9 || ahead > (!quality && (jungle || candy) ? 32 : 43) || !frustum.intersectsSphere(site.sphere))) continue
      const mesh = batches.get(site.name + (!quality || camera && (ahead > 14 || site.name === 'Hill') ? 'Low' : ''))!
      mesh.setColorAt(mesh.count,site.tint)
      mesh.setMatrixAt(mesh.count++,site.matrix)
    }
    for (const mesh of batches.values()) {
      mesh.visible = mesh.count > 0
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    }
  }
  arrange(0)
  return { group, floor, update(s: number, contact: Contact, camera?: T.Camera) {
    arrange(s,camera)
    let first = Infinity, last = 0
    for (const section of sections) {
      const dx = section.s - s
      if (dx >= [34, 41, 48][quality] || dx <= -16) continue
      first = Math.min(first,section.start)
      last = section.end
      for (const [s, side, size] of section.roots) contact(s, side, size, size)
    }
    middle.visible = last > first
    if (middle.visible) middle.geometry.setDrawRange(first,last-first)
  } }
}
