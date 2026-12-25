import * as T from 'three'
import { painted } from '../course/scene/paint'
import clay from './cast.clay?url'
import desert from './desert.reel?url'
import mountain from './mountain.reel?url'

type Sample = { s:number; side:number; bottom:number; top:number; pose:number[]; squash:number; paint:number; dye:number }
export type Clip = { view:'front'|'bend'|'high'; start:number; fps:number; frames:Sample[][] }
type Header = { name:string; vertices:number; indices:number; jpeg:number; inverse?:number[][] }

async function unpack(url:string) {
  const response = await fetch(url)
  if (!response.ok || !response.body) throw Error('Missing title race')
  return new Response(response.body.pipeThrough(new DecompressionStream('gzip')))
}

// recordRace.mjs writes a line of mesh sizes followed by tightly packed attributes.
async function cast() {
  const data = new Uint8Array(await (await unpack(clay)).arrayBuffer())
  let cursor = data.indexOf(10)+1
  const headers:Header[] = JSON.parse(new TextDecoder().decode(data.subarray(0,cursor)))
  function take(bytes:number) {
    const start=cursor
    cursor+=bytes
    return data.slice(start,cursor)
  }
  return Promise.all(headers.map(async ({name,vertices:n,indices,jpeg,inverse})=>{
    const geometry = new T.BufferGeometry()
    const position = new Int16Array(take(n*6).buffer)
    geometry.setAttribute('position',new T.BufferAttribute(Float32Array.from(position,x=>x/10000),3))
    geometry.setAttribute('normal',new T.BufferAttribute(new Int8Array(take(n*3).buffer),3,true))
    geometry.setAttribute('uv',new T.BufferAttribute(new Uint16Array(take(n*4).buffer),2,true))
    geometry.setIndex(new T.BufferAttribute(new Uint16Array(take(indices*2).buffer),1))
    if (inverse) {
      geometry.setAttribute('skinIndex',new T.BufferAttribute(take(n*4),4))
      geometry.setAttribute('skinWeight',new T.BufferAttribute(take(n*4),4,true))
    }
    const image = await createImageBitmap(new Blob([take(jpeg)],{type:'image/jpeg'}))
    const map = new T.Texture(image)
    map.flipY=false
    map.colorSpace=T.SRGBColorSpace
    map.needsUpdate=true
    return {name,geometry,map,inverse}
  }))
}

export async function loadReplay(count:number) {
  const [models,sand,snow] = await Promise.all([cast(),unpack(desert),unpack(mountain)])
  const reels:Record<'desert'|'mountain',Clip[]> = {desert:await sand.json(),mountain:await snow.json()}
  const runners = [0,1,2,3,0].slice(0,count).map((id,i)=>{
    const {name,geometry,map,inverse} = models[id]
    const root = new T.Group()
    root.name=i===4?'Rose penguin':name
    const material = new T.MeshStandardMaterial({map,roughness:.85,color:i===4?'#ff91b8':'#ffffff'})
    const mesh = inverse ? new T.SkinnedMesh(geometry,material) : new T.Mesh(geometry,material)
    mesh.castShadow=mesh.receiveShadow=true
    mesh.frustumCulled=false
    root.add(mesh)
    let parts:T.Object3D[]=[mesh]
    if (mesh instanceof T.SkinnedMesh && inverse) {
      const bones=inverse.map(()=>new T.Bone())
      root.add(...bones)
      mesh.bind(new T.Skeleton(bones,inverse.map(m=>new T.Matrix4().fromArray(m))),new T.Matrix4())
      mesh.normalizeSkinWeights()
      parts=bones.slice(1)
    }
    const q = new T.Quaternion(), end = new T.Vector3()
    function play(a:Sample,b:Sample,u:number) {
      for (let j=0;j<parts.length;j++) {
        const obj=parts[j], k=j*7
        obj.position.fromArray(a.pose,k).lerp(end.fromArray(b.pose,k),u)
        obj.quaternion.fromArray(a.pose,k+3).normalize().slerp(q.fromArray(b.pose,k+3).normalize(),u)
      }
      const h=T.MathUtils.lerp(a.squash,b.squash,u)
      if (!inverse) mesh.scale.set(1/Math.sqrt(h),h,1/Math.sqrt(h))
      painted(mesh,a.dye,a.paint)
    }
    function dispose() {
      painted(mesh,0,0)
      if (mesh instanceof T.SkinnedMesh) mesh.skeleton.dispose()
      material.dispose()
    }
    return {root,play,dispose}
  })
  return {runners,reels,dispose(){
    runners.forEach(r=>r.dispose())
    for (const {geometry,map} of models) {
      geometry.dispose()
      map.dispose()
      map.image.close()
    }
  }}
}
export type Replay = Awaited<ReturnType<typeof loadReplay>>
