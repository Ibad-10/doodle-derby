// Run from the root: node web/src/stage/recordRace.mjs
import { readFile, writeFile } from 'node:fs/promises'
import { gzipSync } from 'node:zlib'
import load from '@mujoco/mujoco'
import { Box3, Matrix4, Quaternion, Vector3 } from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { bots } from '../../../tests/bots.mjs'
import { makeClaySkin } from '../clay-skin.js'
import { COURSES, STARTS, road } from '../course/course.js'
import { makeRace } from '../course/race.js'
import { Racer } from '../sim.js'

const mj = await load()
const team = ['Penguin','Camel','Spider','Snake','Penguin'].map(name=>bots.find(c=>c.name===name))
const fps = 20
const rounded = (_,n) => typeof n==='number' ? Math.round(n*1000)/1000 : n
async function save(name, chunks) {
  const bytes = gzipSync(Buffer.concat(chunks),{level:9})
  if (name.endsWith('.reel') && bytes.length>250000) throw Error(`${name} too long`)
  await writeFile(new URL(name,import.meta.url),bytes)
  console.log(name,bytes.length)
}

// Keep the original JPEG, UVs and all 6000 faces. Fit once on the recording
// machine. GLTFLoader can then read the mesh in Node without an image decoder.
const models = new Map(), chunks = [], headers = []
for (const c of new Set(team)) {
  const bytes = await readFile(new URL('../../public'+c.skin_url,import.meta.url))
  const size = bytes.readUInt32LE(12), doc = JSON.parse(bytes.subarray(20,20+size))
  const {byteOffset,byteLength} = doc.bufferViews[doc.images[0].bufferView]
  const start = 28+size+byteOffset
  const jpg = bytes.subarray(start,start+byteLength)
  delete doc.materials[0].pbrMetallicRoughness.baseColorTexture
  bytes.write(JSON.stringify(doc).padEnd(size),20)
  const {scene} = await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'')
  models.set(c,scene)
  const r = new Racer(mj,c), skin = makeClaySkin(scene,r,{guess:c.name})
  const mesh = skin.object3D.children[0].children[0], g = mesh.geometry
  const {position,normal,uv,skinWeight,skinIndex} = g.attributes
  const inverse = mesh.skeleton?.boneInverses.map(m=>m.toArray())
  headers.push({name:c.name,vertices:position.count,indices:g.index.count,jpeg:jpg.length,inverse})
  const put = a=>chunks.push(Buffer.from(a.buffer,a.byteOffset,a.byteLength))
  put(Int16Array.from(position.array,n=>Math.round(n*10000)))
  put(Int8Array.from(normal.array,n=>Math.round(n*127)))
  put(Uint16Array.from(uv.array,n=>Math.round(n*65535)))
  put(Uint16Array.from(g.index.array))
  if (inverse) {
    put(Uint8Array.from(skinIndex.array))
    put(Uint8Array.from(skinWeight.array,n=>Math.round(n*255)))
  }
  chunks.push(jpg)
  skin.dispose()
  r.dispose()
}
await save('cast.clay',[Buffer.from(JSON.stringify(headers,rounded)+'\n'),...chunks])

// The fitter works in Y-up inside the race's Z-up group. Record the actual
// bound bones (or the full rocking torso for a rigid skin), relative to the road.
const local = new Matrix4(), p = new Vector3(), q = new Quaternion(), scale = new Vector3()
const bounds = new Box3()
function snapshot(r,skin) {
  skin.update()
  skin.object3D.updateMatrixWorld(true)
  const inner = skin.object3D.children[0], mesh = inner.children[0], pose = []
  const {x,y,z} = r.g.p
  const matrices = mesh.skeleton ? mesh.skeleton.bones.slice(1).map(b=>b.matrixWorld) : [mesh.matrixWorld]
  for (const m of matrices) {
    local.copy(inner.matrixWorld).invert().multiply(m).decompose(p,q,scale)
    pose.push(p.x-x,p.y-z,p.z+y,...q.toArray())
  }
  bounds.setFromObject(skin.object3D,true)
  const floor = bounds.min.z-z
  // Correct only penetration, never cancel a physics jump.
  if (floor<0) for (let i=1;i<pose.length;i+=7) pose[i]-=floor
  return {s:r.s,side:r.side,pose,squash:scale.y,top:bounds.max.z-z-Math.min(floor,0),bottom:Math.max(0,floor),
    paint:r.painted/2.5,dye:r.dye}
}

// Shoot the opening on a tighter grid. Keep the full-width race for the
// obstacle cuts, so the drivers still meet the same jumps and paint.
function record(world, opening) {
  const track = road(COURSES[world])
  const spacing = opening ? .61 : 1
  const racers = team.map((c,i)=>new Racer(mj,{...c,race:{...c.race,road:track,side:STARTS[i]*spacing}}))
  const skins = racers.map((r,i)=>makeClaySkin(models.get(team[i]),r,{guess:team[i].name}))
  // Exhibition drivers ease off the throttle for stragglers and aim at
  // the paint instead of avoiding it. No pose or obstacle is scripted.
  racers.forEach((r,i)=>{
    const drive = r.autopilot.bind(r)
    r.autopilot = (...args)=>{
      const input = drive(...args), gap = r.s-Math.min(...racers.map(a=>a.s))
      if (gap>1.4) {
        input.throttle = Math.min(input.throttle,Math.max(0,1-(gap-1.4)*.45))
        input.sprint = false
      }
      if (opening) input.steer = Math.max(-1,Math.min(1,(r.home-r.side)*1.6))
      else if (r.s>86) input.steer = Math.max(-1,Math.min(1,([-1.2,1.2,-3.6,3.6,0][i]-r.side)*1.6))
      return input
    }
  })
  const race = makeRace(racers,track,{bots:[.75,.78,.85,.95,.85],seed:5})
  const frames = [], events = []
  const end = opening ? 5.5 : 120
  for (let f=0; f<=end*fps && !racers.some(r=>r.finishedAt); f++) {
    for (const {type,i,kind} of race.step(f/fps)) {
      if (['hit','fall','launch','paint'].includes(type)) events.push({type,i,kind,t:f/fps})
    }
    frames.push(racers.map((r,i)=>snapshot(r,skins[i])))
  }
  function cut(view,type,kind,lead=1.4) {
    const at = events.find(e=>e.type===type && (!kind || e.kind===kind))?.t
    if (type && !at) throw Error(`No ${kind??type} in ${world}. Check the drivers.`)
    const start = Math.min(at ? at-lead : 1.5, (frames.length-1)/fps-4)
    const first = Math.round(start*fps)
    return {view,start,fps,events:events.filter(e=>e.t>=start && e.t<start+4),frames:frames.slice(first,first+4*fps+1)}
  }
  skins.forEach(s=>s.dispose())
  racers.forEach(r=>r.dispose())
  return cut
}
for (const world of ['desert','mountain']) {
  const first = record(world,true)('front'), cut = record(world,false)
  const clips = [first,cut('bend','hit'),...(world==='desert'
    ? [cut('high','launch'),cut('front','paint',undefined,1)]
    : [cut('high','hit','lift'),cut('front','hit','zipper')])]
  await save(world+'.reel',[Buffer.from(JSON.stringify(clips,rounded))])
}
