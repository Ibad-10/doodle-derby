import { useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { MathUtils, PCFShadowMap, PerspectiveCamera, Vector2, Vector3, type Mesh } from 'three'
import { impact } from '../game'
import { COURSES, road, type Road } from '../course/course.js'
import { Scene } from '../course/scene'
import { paint } from '../course/scene/clay'
import { relief } from '../course/scene/road'
import type { Visitor } from './ink'
import { loadReplay, type Clip, type Replay } from './replay'

type World = 'desert'|'mountain'
type Props = {world:World; change:(w:World)=>void; fixed:boolean; still:boolean; visitor?:Visitor}
type Mark = {s:number; side:number; top:number; bottom:number; radius:number; hop:number; el:HTMLButtonElement|null}
const {lerp,smoothstep}=MathUtils
const point=new Vector3()

// Fit the projected pack, not just the centre of the lane. Shifting the lens
// keeps the horizon level even when the menu takes the left third of the shot.
function direct(camera:PerspectiveCamera,track:Road,marks:Mark[],view:Clip['view'],w:number,h:number,
  frame:DOMRect,dt:number,cut:boolean,centre:Vector2) {
  const middle=marks.reduce((sum,a)=>sum+a.s,0)/marks.length
  const p=track.at(middle)
  const snow=track.course.id==='mountain'
  const close=view==='front' && middle<14 && w>=1280 && w>h
  const [forward,side,up]=close?[6.5,.7,1.95]:view==='front'?[7.7,2.35,3.4]:view==='bend'?[snow?-4.8:5,4.5,2.65]:[4.6,-3.8,9]
  const c=Math.cos(p.yaw),s=Math.sin(p.yaw)
  camera.position.set(p.x+c*forward-s*side,p.z+up,-p.y-s*forward-c*side)
  camera.lookAt(p.x,p.z+.65,-p.y)
  camera.updateMatrixWorld()
  let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity
  for(const a of marks) {
    const lane=track.at(a.s,a.side)
    for(const y of [a.bottom,a.top]) {
      point.set(lane.x,lane.z+y,-lane.y).applyMatrix4(camera.matrixWorldInverse)
      const depth=-point.z, x=point.x/depth, v=-point.y/depth
      const dx=a.radius*Math.hypot(1,x)/(depth-.5)
      const dy=(.14+a.radius*Math.min(1,(up+1)/depth))/(depth-.5)
      left=Math.min(left,x-dx); right=Math.max(right,x+dx)
      top=Math.min(top,v-dy); bottom=Math.max(bottom,v+dy)
    }
  }
  const focal=Math.min(frame.width/(right-left),frame.height/(bottom-top),h*(close?2.1:1.65))
  const previous=h/(2*Math.tan(camera.fov*Math.PI/360))
  const zoom=cut?focal:Math.min(focal,MathUtils.damp(previous,focal,3,dt))
  // Follow the pack, not each individual footfall. Stop at the safe edges.
  const follow=(was:number,min:number,max:number,span:number)=>{
    const aim=(min+max)/2
    return cut?aim:MathUtils.clamp(MathUtils.damp(was,aim,5,dt),max-span/2,min+span/2)
  }
  centre.x=follow(centre.x,left,right,frame.width/zoom)
  centre.y=follow(centre.y,top,bottom,frame.height/zoom)
  const x=frame.x+frame.width/2-zoom*centre.x
  const y=frame.y+frame.height/2-zoom*centre.y
  camera.fov=360/Math.PI*Math.atan(h/(2*zoom))
  camera.setViewOffset(w,h,w/2-x,h/2-y,w,h)
}

function framing(canvas:HTMLCanvasElement,w:number,h:number) {
  const lineup=canvas.closest('.lineup')!
  const box=(query:string)=>lineup.querySelector(query)!.getBoundingClientRect()
  const title=box('h1'), pad=box('.sketch-pad'), keys=box('.start-keys')
  const left=w<=h?12:Math.max(title.right,keys.right)+20
  const top=w<=h?title.bottom+18:76
  return {w,h,area:new DOMRect(left,top,w-left-15,pad.top-top-20),ink:box('.ink-area'),parade:lineup.querySelector('.parade')!}
}

function Film({world,change,fixed,still,visitor,replay,marks,weak}:Props & {replay:Replay; marks:Mark[]; weak:boolean}) {
  const track=useMemo(()=>road(COURSES[world]),[world])
  const time=useRef(0), elapsed=useRef(0), previous=useRef<Clip>(undefined)
  const layout=useRef<ReturnType<typeof framing>>(undefined)
  const centre=useMemo(()=>new Vector2(),[])
  const shadow=useRef<Mesh>(null!)
  const shade=useMemo(()=>paint(64,64,g=>{
    const fade=g.createRadialGradient(32,32,2,32,32,32)
    fade.addColorStop(0,'#23163299');fade.addColorStop(1,'#23163200')
    g.fillStyle=fade;g.fillRect(0,0,64,64)
  }),[])
  useEffect(()=>()=>shade.dispose(),[shade])
  const age=useRef(0)
  useEffect(()=>{
    age.current=0
    return ()=>layout.current?.parade.classList.remove('flying')
  },[visitor])
  useEffect(()=>{
    const observe=new ResizeObserver(()=>{layout.current=undefined})
    const title=marks[0].el?.closest('.lineup')?.querySelector('h1')
    if (title) observe.observe(title)
    return ()=>observe.disconnect()
  },[marks])
  useFrame(({camera,gl,size,invalidate},delta)=>{
    if (!(camera instanceof PerspectiveCamera)) return
    const {width:w,height:h}=size, canvas=gl.domElement
    const dt=still||document.hidden?0:Math.min(delta,.1)
    const clips=replay.reels[world]
    if (layout.current?.w!==w || layout.current.h!==h) layout.current=framing(canvas,w,h)
    const {area,ink,parade}=layout.current
    if (still) elapsed.current=1.8
    elapsed.current+=dt
    if (elapsed.current>=clips.length*4) {
      elapsed.current=0
      if (!fixed) {
        change(world==='desert'?'mountain':'desert')
        return
      }
    }
    const clip=clips[Math.floor(elapsed.current/4)], local=elapsed.current%4
    time.current=clip.start+local
    const f=local*clip.fps, k=Math.floor(f), u=f-k
    let lead=0
    for(const [i,{root,play}] of replay.runners.entries()) {
      const a=clip.frames[k][i], b=clip.frames[k+1][i], mark=marks[i]
      mark.s=lerp(a.s,b.s,u); mark.side=lerp(a.side,b.side,u)
      lead=Math.max(lead,mark.s)
      const p=track.at(mark.s,mark.side), jump=bounce(mark,dt,still)
      root.position.set(p.x,p.z+relief(mark.s,mark.side)+jump,-p.y)
      mark.bottom=lerp(a.bottom,b.bottom,u)+jump
      mark.top=lerp(a.top,b.top,u)+jump
      play(a,b,u)
    }
    const guest=marks[replay.runners.length]
    const t=age.current=still?1.1:age.current+dt
    if (visitor) {
      const lag=smoothstep(t,2.3,4.6)
      guest.s=Math.max(.4,lead+1.35-3.4*lag)
      guest.side=-2.65+.45*Math.sin(t*1.4)
      guest.bottom=bounce(guest,dt,still)
      guest.top=guest.bottom+visitor.height
    }
    direct(camera,track,marks,clip.view,w,h,area,dt,still || clip!==previous.current,centre)
    previous.current=clip
    if (visitor) {
      const {root,scale}=visitor, p=track.at(guest.s,guest.side)
      const flight=smoothstep(t,0,.85), bump=Math.sin(Math.PI*smoothstep(t,.85,1.1))
      const ground=p.z+relief(guest.s,guest.side)
      root.position.set(p.x,ground+guest.bottom,-p.y)
      shadow.current.position.set(p.x,ground+.032,-p.y)
      shadow.current.rotation.set(-Math.PI/2,p.yaw,Math.atan(p.slope),'YZX')
      shadow.current.scale.setScalar(flight)
      parade.classList.toggle('flying',flight<1)
      let growth=1
      if (flight<1) {
        // Start at the paper's pixel, close to the lens, then arc into world space.
        point.set((2*ink.left+ink.width)/w-1,1-2*(ink.bottom-.15*ink.height)/h,.9).unproject(camera)
        root.position.lerp(point,1-flight)
        root.position.y+=1.6*Math.sin(flight*Math.PI)
        growth=lerp(.28,1,flight)
      }
      root.scale.setScalar(scale*growth*(1+.14*bump))
      root.scale.y=scale*growth*(1-.29*bump)
      // Keep the ink legible in a head-on shot while the feet waddle.
      visitor.walk(t,Math.atan2(camera.position.x-p.x,camera.position.z+p.y)-.32)
    }
    for (const [i,m] of marks.entries()) {
      if (!m.el) continue
      const p=track.at(m.s,m.side)
      point.set(p.x,p.z+(m.top+m.bottom)/2,-p.y).project(camera)
      const x=(point.x+1)*w/2, y=(1-point.y)*h/2
      const pixels=camera.projectionMatrix.elements[5]*h/(-2*point.set(p.x,p.z,-p.y).applyMatrix4(camera.matrixWorldInverse).z)
      const width=Math.max(44,1.8*m.radius*pixels), height=Math.max(44,(m.top-m.bottom)*pixels)
      Object.assign(m.el.style,{width:`${width}px`,height:`${height}px`,transform:`translate(${x-width/2}px,${y-height/2}px)`,
        zIndex:String(m===guest?1000:Math.round(pixels))})
    }
    const peak=Math.max(Number(canvas.dataset.triangles)||0,gl.info.render.triangles)
    if (peak && canvas.dataset.triangles!==String(peak)) canvas.dataset.triangles=String(peak)
    if (!peak && still) invalidate()
  },-1)
  return <>
    <Scene road={track} racers={marks} time={time} quality={weak?'low':'auto'}/>
    <group name="title-race">
      {replay.runners.map(({root})=><primitive key={root.uuid} object={root}/>)}
      {visitor&&<primitive object={visitor.root}/>}
    </group>
    {visitor&&<mesh ref={shadow}><planeGeometry args={[1.85,1.45]}/><meshBasicMaterial map={shade} transparent depthWrite={false}/></mesh>}
  </>
}

function bounce(mark:Mark,dt:number,still:boolean) {
  mark.hop=still?0:Math.max(0,mark.hop-dt)
  return 1.1*Math.sin(Math.PI*mark.hop/.65)
}

export default function Broadcast(props:Props) {
  const [weak]=useState(()=>navigator.hardwareConcurrency<=4 || ((navigator as Navigator & {deviceMemory?:number}).deviceMemory??8)<=2)
  const [count]=useState(()=>weak ? (innerWidth>=1280 ? 3 : 2) : 5)
  const [replay,setReplay]=useState<Replay>()
  useEffect(()=>{
    let active=true, loaded:Replay|undefined
    loadReplay(count).then(data=>{
      if (!active) return data.dispose()
      loaded=data;setReplay(data)
    }).catch(()=>{}) // Drawing and Play still work if the art is unavailable.
    return ()=>{active=false;loaded?.dispose()}
  },[count])
  const marks=useMemo<Mark[]>(()=>[.48,.84,.55,.85,.48].slice(0,count).concat(.78)
    .map(radius=>({radius,s:0,side:0,bottom:0,top:0,hop:0,el:null})),[count])
  if (!replay) return null
  const actors=props.visitor?[...replay.runners,props.visitor]:replay.runners
  const field=marks.slice(0,actors.length)
  return <>
    <div className="stage-world" aria-hidden>
      <Canvas dpr={weak?1:[1,1.35]} shadows={weak?false:{type:PCFShadowMap}} frameloop={props.still?'demand':'always'}>
        <Film {...props} replay={replay} marks={field} weak={weak}/>
      </Canvas>
    </div>
    {actors.map(({root},i)=><button key={root.uuid} ref={el=>{field[i].el=el}} className="run-toy"
      data-skin={root.name==='visitor'?'doodle':'clay'} aria-label={`Bounce ${root.name==='visitor'?'your drawing':root.name}`}
      onClick={e=>{
        impact('up')
        if(props.still)return
        field[i].hop=.65
        e.currentTarget.closest('.lineup')?.querySelectorAll('h1 i').forEach((letter,j)=>letter.animate([
          {translate:'0 0'},{translate:'0 -.24em',rotate:'12deg'},{translate:'0 0'}],{duration:360,delay:j*27}))
      }}/>)}
  </>
}
