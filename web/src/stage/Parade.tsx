import { lazy, Suspense, useEffect, useRef, useState, type PointerEvent } from 'react'
import { fixtures, impact } from '../game'
import { colourPicture } from '../Crayon'
import { Recovery } from '../Recovery'
import { useStill } from './useStill'
import penguin from './penguin.webp'
import camel from './camel.webp'
import spider from './spider.webp'
import snake from './snake.webp'
import './stage.css'

const World = lazy(()=>import('./World'))
const sheets = { Penguin:penguin, Camel:camel, Spider:spider, Snake:snake }
const cast = Object.keys(sheets) as (keyof typeof sheets)[]
type Actor = { url:string; name:string; triangles?:number; flat?:boolean }
const bot = (i:number) => ({name:cast[i%4],url:sheets[cast[i%4]]})

function Runner({actor, still, offset=0}: {actor:Actor; still:boolean; offset?:number}) {
  const node = useRef<HTMLButtonElement>(null!)
  useEffect(()=>{
    const el=node.current, sprite=el.firstElementChild as HTMLElement
    if (still) return
    const start=performance.now()-offset
    let raf=0
    function walk(now:number) {
      const age=(now-start)/1000
      const step=Math.max(0,Math.floor((age-6.05)*19))
      const frame=step<8?step:8+step%8
      if (!actor.flat && step>0) sprite.style.backgroundPosition=`${frame%4*100/3}% ${Math.floor(frame/4)*100/3}%`
      if(age<8) raf=requestAnimationFrame(walk)
    }
    raf=requestAnimationFrame(walk)
    return ()=>cancelAnimationFrame(raf)
  },[actor.url,actor.flat,offset,still])
  return <button className="run-toy" ref={node} aria-label={`Bounce ${actor.name}`} data-skin={actor.triangles?'doodle':'clay'}
    data-triangles={actor.triangles} style={{animationDelay:`${-offset}ms`}}
    onClick={()=>{
      impact('up')
      if(still)return
      node.current.firstElementChild!.animate([{translate:'0 0'},{translate:'0 -42%',rotate:'-18deg'},{translate:'0 0'}],500)
      node.current.closest('.lineup')?.querySelectorAll('h1 i').forEach((letter,i)=>letter.animate([
        {translate:'0 0'},{translate:'0 -.24em',rotate:'12deg'},{translate:'0 0'}],{duration:360,delay:i*27}))
    }}><span className={actor.name==='Camel'?'tumble':''} style={{backgroundImage:`url(${actor.url})`,backgroundSize:actor.flat?'contain':undefined,
      animationDelay:actor.name==='Camel'?`0s,${-offset}ms`:undefined}}/></button>
}

// Only raster originals are available. Lay down the ink along the pencil's zigzag.
function Pencil({src,still}:{src:string;still:boolean}) {
  const canvas=useRef<HTMLCanvasElement>(null!), tip=useRef<HTMLElement>(null!)
  useEffect(()=>{
    const pen=canvas.current.getContext('2d')!, pencil=tip.current
    const img=new Image()
    let raf=0
    img.onload=()=>{
      pen.drawImage(img,0,0)
      const ink=pen.getImageData(0,0,512,512)
      for(let i=0;i<ink.data.length;i+=4) {
        if(Math.min(ink.data[i],ink.data[i+1],ink.data[i+2])>248)ink.data[i+3]=0
      }
      pen.clearRect(0,0,512,512)
      const start=performance.now()
      let last=0
      function trace(now:number) {
        const end=still?256:Math.min(256,Math.floor((now-start)/8))
        for(;last<end;last++) {
          const row=last>>4, col=row%2?15-last%16:last%16
          pen.putImageData(ink,0,0,col*32,row*32,32,32)
          pencil.style.left=`${(col+.5)*6.25}%`
          pencil.style.top=`${(row+.5)*6.25}%`
        }
        pencil.hidden=end>=256
        if(!pencil.hidden)raf=requestAnimationFrame(trace)
      }
      raf=requestAnimationFrame(trace)
    }
    img.src=src
    return ()=>{img.onload=null;cancelAnimationFrame(raf)}
  },[src,still])
  return <><canvas width="512" height="512" ref={canvas}/><i ref={tip} className="pencil" hidden/></>
}

export default function Parade({world}:{world?:'desert'|'mountain'}) {
  const still=useStill()
  const [drawings,load]=useState<Record<string,string>>()
  const [cycle,advance]=useState(0)
  const [visitor,show]=useState<{id:number;actor:Actor}>()
  const [drawing,draw]=useState(false)
  const [flying,fly]=useState(false)
  const paper=useRef<HTMLCanvasElement>(null!)
  const generation=useRef(0), timer=useRef(0)
  useEffect(()=>{
    for(const url of Object.values(sheets)) new Image().src=url
    let active=true
    fixtures('lake').then(team=>Promise.all(team.map(async c=>[c.name,await colourPicture(c)])))
      .then(entries=>{if(active)load(Object.fromEntries(entries))}).catch(()=>{})
    return ()=>{active=false; generation.current++;clearTimeout(timer.current)}
  },[])
  useEffect(()=>{
    if(still || !drawings)return
    const clock=setInterval(()=>advance(n=>n+1),8000)
    return ()=>clearInterval(clock)
  },[still,drawings])
  function stroke(e:PointerEvent<HTMLCanvasElement>) {
    const c=e.currentTarget, pen=c.getContext('2d')!, box=c.getBoundingClientRect()
    if(!e.isPrimary)return
    const x=512*(e.clientX-box.left)/box.width, y=512*(e.clientY-box.top)/box.height
    if(e.type==='pointerdown') {
      c.setPointerCapture(e.pointerId)
      generation.current++
      clearTimeout(timer.current)
      if(!drawing||flying)pen.clearRect(0,0,512,512)
      draw(true);fly(false)
      pen.lineCap=pen.lineJoin='round';pen.lineWidth=18;pen.strokeStyle='#172d4b'
      pen.beginPath();pen.moveTo(x-.1,y)
    }
    if(!c.hasPointerCapture(e.pointerId))return
    pen.lineTo(x,y);pen.stroke()
  }
  function lift(e:PointerEvent<HTMLCanvasElement>){
    if(!e.isPrimary)return
    const id=generation.current
    timer.current=window.setTimeout(async()=>{
      const url=paper.current.toDataURL()
      const result=await import('./ink').then(m=>m.inflate(url,still)).catch(()=>undefined)
      if(id!==generation.current)return
      fly(true)
      timer.current=window.setTimeout(()=>{
        show({id,actor:{name:'your drawing',...(result??{url,flat:true})}})
        draw(false);fly(false);paper.current.getContext('2d')!.clearRect(0,0,512,512)
        impact('up')
        if(!still)timer.current=window.setTimeout(()=>show(undefined),4800)
      },still?0:650)
    },520)
  }
  const setting=world??(!still&&cycle%2?'mountain':'desert')
  return <div className="parade" data-world={setting}>
    <Recovery fallback={null}><Suspense fallback={null}><World still={still} world={setting}/></Suspense></Recovery>
    <div className="peeker" aria-hidden><i/><i/><b/></div>
    <div className="sketch-pad">
      <strong>Draw something!</strong>
      <div className="ink-area">
        {!drawing&&drawings&&<div className="auto-ink" key={cycle}><Pencil src={drawings[cast[cycle%4]]} still={still}/></div>}
        <canvas ref={paper} aria-label="Draw something!" className={flying?'lift-ink':''} width="512" height="512"
          onPointerDown={stroke} onPointerMove={stroke} onPointerUp={lift} onPointerCancel={lift}/>
      </div>
    </div>
    <svg className="pen-arrow" aria-hidden viewBox="0 0 104 60" fill="none" strokeLinecap="round" strokeLinejoin="round">
      {['white','#172d4b'].map((color,i)=><path key={color} stroke={color} strokeWidth={i?5:11} d="M8 52Q46 -7 58 23C69 53 18 20 59 11Q78 6 94 32L76 29M94 32L94 14"/>)}</svg>
    <div className="cast" key={cycle}>
      {!still&&!visitor&&<Runner actor={bot(cycle?cycle+3:0)} still={false} offset={4900}/>}
      {(!visitor||!still)&&<Runner actor={bot(cycle)} still={still} offset={-3100}/>}
    </div>
    {visitor&&<Runner key={visitor.id} actor={visitor.actor} still={still} offset={still?0:3200}/>}
  </div>
}
