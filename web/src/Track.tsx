import {useEffect,useLayoutEffect,useMemo,useRef} from 'react'
import {useFrame} from '@react-three/fiber'
import {Environment,Html,useGLTF} from '@react-three/drei'
import * as T from 'three'
import type {Racer} from './sim.js'
import type {Creature} from './game'

const lanes=[-.95, .95,-2.85,2.85]
const half=Math.PI/2
const pose=new T.Matrix4()
function Skin({url}:{url:string}){
  const {scene}=useGLTF(url)
  return <primitive object={scene.clone()} rotation-x={half}/>
}
export function Clay({r,c,index}:{r:Racer,c:Creature,index:number}){
  const root=useRef<T.Group>(null!), body=useRef<T.Group>(null!), tag=useRef<T.Group>(null!)
  const shapes=useMemo(()=>r.shapes(),[r])
  const head=shapes.find(s=>s.body===1&&s.kind==='sphere')??shapes[0]
  useFrame(()=>{
    const p=r.data.geom_xpos,m=r.data.geom_xmat
    const y=lanes[index]+.74*Math.tanh(r.y)
    root.current.position.y=y-r.y
    tag.current.position.set(r.x,y,0)
    shapes.forEach(({geom},i)=>{
      const g=body.current.children[i], j=geom*9
      g.position.fromArray(p,geom*3)
      pose.set(m[j],m[j+1],m[j+2],0,m[j+3],m[j+4],m[j+5],0,m[j+6],m[j+7],m[j+8],0,0,0,0,1)
      g.quaternion.setFromRotationMatrix(pose)
    })
  })
  return <>
    <group ref={root}>{/* Keep all poses in the simulator's z-up basis. */}
      <group ref={body}>{shapes.map((s,i)=>{
        const radius=Math.max(.065,s.radius*(s===head?1.65:s.body===1?1.45:1.6))
        return <group key={s.geom}>
          {c.skin_url ? i===0&&<Skin url={c.skin_url}/> : <>
            <mesh rotation-x={half}>
              {s.kind==='sphere'?<sphereGeometry args={[radius,20,16]}/>:<capsuleGeometry args={[radius,s.halfLength*2,6,14]}/>}
              <meshStandardMaterial color={c.colors[s.body===1?0:i%c.colors.length]||'#df7042'} roughness={.84}/>
            </mesh>
            {s===head&&[-1,1].map(side=><group key={side} position={[radius*.42,radius*.68*side,radius*.55]} scale={radius}>
              <mesh><sphereGeometry args={[.51,16,12]}/><meshStandardMaterial color="white"/></mesh>
              <mesh position={[.28,.3*side,.04]}><sphereGeometry args={[.28,12,10]}/><meshStandardMaterial color="#201725"/></mesh>
            </group>)}
          </>}
        </group>
      })}</group>
    </group>
    <group ref={tag}>
      <mesh scale={[.92,.45,1]} position-z={.014}><circleGeometry args={[1,32]}/><meshBasicMaterial transparent opacity={.22} color="#341e36"/></mesh>
      <Html center position={[0,0,r.meta.z0+1.05]} style={{pointerEvents:'none'}}>
        <div className={index?'cpu':'cpu me'}>{!index&&c.doodle&&<img src={c.doodle} alt=""/>}{index?'CPU '+c.name:'YOU'}</div>
      </Html>
    </group>
  </>
}
type Placement=[number,number,number,number?,number?]
function Props({name,spots}:{name:string,spots:Placement[]}){
  const {scene}=useGLTF(`/assets/${name}.glb`)
  const batches=useMemo(()=>{
    const list:T.InstancedMesh[]=[]
    scene.updateMatrixWorld()
    scene.traverse(obj=>{
      if(!(obj instanceof T.Mesh))return
      const batch=new T.InstancedMesh(obj.geometry,obj.material,spots.length)
      spots.forEach(([x,y,scale,turn=0,z=0],i)=>{
        const m=new T.Matrix4().makeRotationZ(turn).multiply(new T.Matrix4().makeRotationX(half))
        batch.setMatrixAt(i,m.scale(new T.Vector3(scale,scale,scale)).setPosition(x,y,z).multiply(obj.matrixWorld))
      })
      list.push(batch)
    })
    return list
  },[scene,spots])
  useEffect(()=>()=>batches.forEach(b=>b.dispose()),[batches])
  return batches.map(b=><primitive key={b.uuid} object={b}/>)
}
function floor(world:string){
  const c=document.createElement('canvas')
  c.width=c.height=512
  const g=c.getContext('2d')!
  g.fillStyle=world==='ice'?'#7cd6ec':world==='sand'?'#ffbc61':'#e8faff'
  g.fillRect(0,0,512,512)
  for(let i=0;i<18000;i++){
    g.fillStyle=i%2?'#ffffff40':'#6b4b491a'
    g.fillRect(Math.random()*512,Math.random()*512,Math.random()*4,2)
  }
  for(let i=0;i<32;i++){
    const x=Math.random()*512,y=Math.random()*512
    g.strokeStyle='#ffffff48';g.lineWidth=Math.random()*5
    g.beginPath();g.moveTo(x,y)
    if(world==='ice')g.lineTo(x+80,y+120)
    else g.quadraticCurveTo(x+20,y+24,x,y+55)
    g.stroke()
  }
  g.setLineDash([35,25]);g.strokeStyle='#ffffffd9';g.lineWidth=5
  for(let i=1;i<4;i++){g.beginPath();g.moveTo(0,i*128);g.lineTo(512,i*128);g.stroke()}
  const t=new T.CanvasTexture(c)
  t.wrapS=T.RepeatWrapping;t.colorSpace=T.SRGBColorSpace;t.anisotropy=4
  return t
}
function Ground({world,x,length}:{world:string,x:number,length:number}){
  const map=useMemo(()=>floor(world),[world])
  useLayoutEffect(()=>{map.repeat.x=length/6;return ()=>map.dispose()},[length,map])
  return <mesh position={[x+length/2,0,-.15]}><boxGeometry args={[length,7.6,.3]}/>
    <meshStandardMaterial map={map} roughness={world==='ice'?.18:.97} metalness={world==='ice'?.28:0}/>
  </mesh>
}
export function Track({r}:{r:Racer}){
  const end=r.finishX
  const scenery=useMemo(()=>{
    const rows:Record<string,Placement[]>={}
    function add(name:string,...p:Placement){(rows[name]??=[]).push(p)}
    for(const s of [-1,1]){
      for(let i=-8;i<end+16;i++){
        add('cabin-fence',i,5*s,1,s<0?Math.PI:0)
        if(i%2===0)add('snow-pile',i,5.7*s,2.3)
        if(i%3===0)add('tree-snow-a',i,(8+Math.sin(i))*s,1.8+Math.cos(i)*.7)
        if(i%7===0)add('tree-decorated-snow',i,5.6*s,1.35)
        if(i%7===3)add('snowman-hat',i,5*s,1,-s*2.4)
        if(i%5===0)add('lantern',i,4.35*s,1)
        if(i%4===0)add('present-a-cube',i+.7,4.7*s,1.6)
      }
      for(let i=0;i<7;i++)add('tree-snow-a',end+9+i*.4,i*s,1.4+i%3)
    }
    return Object.entries(rows)
  },[end])
  return <>
    <fog attach="fog" args={['#bbd7eb',10,31]}/>
    <Environment files="/assets/studio.hdr" environmentIntensity={.45}/>
    <hemisphereLight intensity={1.65} color="#fff9ee" groundColor="#d5a3b2"/>
    <directionalLight position={[-5,3,8]} intensity={2.2} color="#fff0d5"/>
    <mesh position-z={-.19}><planeGeometry args={[200,200]}/><meshStandardMaterial color="#c4dbed"/></mesh>
    {scenery.map(([name,spots])=><Props key={name} name={name} spots={spots}/>)}
    {r.meta.track.map(([world,len],i)=><Ground key={i} world={world} x={r.edges[i]-len-(i?0:8)} length={len+(i?0:8)+(r.edges[i]===end?6:0)}/>)}
    {[-1,1].map(s=><group key={s} position={[end,s*3.95,0]}>
      {Array.from({length:12},(_,i)=><mesh key={i} position-z={i*.33+.16}><cylinderGeometry args={[.13,.13,.34,12]} rotation-x={half}/><meshStandardMaterial color={i%2?'white':'#cb2236'}/></mesh>)}
    </group>)}
    {Array.from({length:20},(_,i)=><group key={i} position={[end,(i-9.5)*.4,0]}>
      {[0,1].map(j=><mesh key={j} position-z={3.6+j*.4}><boxGeometry args={[.12,.401,.4]}/><meshBasicMaterial color={(i+j)%2?'#162b39':'white'}/></mesh>)}
      <mesh position-z={.01}><boxGeometry args={[.4,.4,.012]}/><meshBasicMaterial color={i%2?'#162b39':'white'}/></mesh>
    </group>)}
  </>
}
