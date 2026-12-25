import { lazy, Suspense, useEffect, useRef, useState, type PointerEvent } from 'react'
import { fixtures, impact } from '../game'
import { colourPicture } from '../Crayon'
import { Recovery } from '../Recovery'
import type { Visitor } from './ink'
import { useStill } from './useStill'
import './stage.css'

const Broadcast = lazy(()=>import('./Broadcast'))
const cast = ['Penguin','Camel','Spider','Snake']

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
  const [visitor,show]=useState<Visitor>()
  const [setting,change]=useState(world??'desert')
  const [drawing,draw]=useState(false)
  const paper=useRef<HTMLCanvasElement>(null!)
  const generation=useRef(0), timer=useRef(0)
  useEffect(()=>{
    let active=true
    fixtures('lake').then(team=>Promise.all(team.map(async c=>[c.name,await colourPicture(c)])))
      .then(entries=>{if(active)load(Object.fromEntries(entries))}).catch(()=>{})
    return ()=>{active=false; generation.current++;clearTimeout(timer.current)}
  },[])
  useEffect(()=>()=>visitor?.dispose(),[visitor])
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
      if(!drawing)pen.clearRect(0,0,512,512)
      show(undefined)
      draw(true)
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
      const result=await import('./ink').then(m=>m.inflate(url)).catch(()=>undefined)
      if(id!==generation.current)return result?.dispose()
      if(!result)return
      show(result)
      draw(false)
      impact('up')
    },520)
  }
  return <div className="parade" data-world={setting}>
    <Recovery fallback={null}><Suspense fallback={null}>
      <Broadcast world={setting} fixed={!!world} change={change} still={still} visitor={visitor}/>
    </Suspense></Recovery>
    <div className="sketch-pad">
      <strong>Draw something!</strong>
      <div className="ink-area">
        {!drawing&&!visitor&&drawings&&<div className="auto-ink" key={cycle}><Pencil src={drawings[cast[cycle%4]]} still={still}/></div>}
        <canvas ref={paper} aria-label="Draw something!" width="512" height="512"
          onPointerDown={stroke} onPointerMove={stroke} onPointerUp={lift} onPointerCancel={lift}/>
      </div>
    </div>
    <svg className="pen-arrow" aria-hidden viewBox="0 0 104 60" fill="none" strokeLinecap="round" strokeLinejoin="round">
      {['white','#172d4b'].map((color,i)=><path key={color} stroke={color} strokeWidth={i?5:11} d="M8 52Q46 -7 58 23C69 53 18 20 59 11Q78 6 94 32L76 29M94 32L94 14"/>)}</svg>
  </div>
}
