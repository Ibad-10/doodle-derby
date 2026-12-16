import {useEffect,useRef,useState,type PointerEvent} from 'react'
import {getStroke} from 'perfect-freehand'
import {motion,useReducedMotion} from 'motion/react'
import {sound,type Course} from './game'

export type Art={doodle:string,colors:string[]}
const crayons=['#263544','#df3c39','#eb8229','#e9b72f','#13916e','#2482cd']
type Stroke={color:string,size:number,points:number[][]}

export function Riddle({course,go}:{course:Course,go:()=>void}){
  const reduced=useReducedMotion()
  const [count,set]=useState(0)
  useEffect(()=>{
    sound('close')
    if(reduced)return
    const start=performance.now()+380
    const id=setInterval(()=>{
      const n=Math.max(0,Math.floor((performance.now()-start)/25))
      set(n)
      if(n>=course.text.length)clearInterval(id)
    },25)
    return ()=>clearInterval(id)
  },[course,reduced])
  return <motion.section className="paper riddle" initial={reduced?false:{rotateY:110,rotateZ:-9}} animate={{rotateY:0,rotateZ:-1}} transition={{type:'spring',stiffness:110,damping:14}}>
    <div className="stamp">NORTH POLE &nbsp; / &nbsp; RIDDLE {course.id==='ridge'?'02':'01'}</div>
    <h1>Who could make this trip?</h1>
    <p>{course.text.slice(0,reduced?undefined:count)}<span style={{visibility:'hidden'}}>{!reduced&&course.text.slice(count)}</span></p>
    <small>Draw a creature in 45 seconds. Give it legs or let it slither.</small>
    <button onClick={go}>Start drawing</button>
  </motion.section>
}
export function Draw({course,done}:{course:Course,done:(a:Art)=>void}){
  const canvas=useRef<HTMLCanvasElement>(null!)
  const strokes=useRef<Stroke[]>([]).current
  const pointer=useRef<number|null>(null)
  const [color,select]=useState(crayons[0]),[size,width]=useState(10)
  const [left,set]=useState(45),[message,alert]=useState('')
  function paint(){
    const g=canvas.current.getContext('2d')!
    g.fillStyle='white';g.fillRect(0,0,512,512)
    strokes.forEach(s=>{
      const outline=getStroke(s.points,{size:s.size,thinning:.52,smoothing:.6,streamline:.42,last:true})
      g.fillStyle=s.color;g.beginPath()
      for(const [x,y] of outline)g.lineTo(x,y)
      g.fill()
    })
  }
  function submit(){
    if(!strokes.length){alert('Even a little squiggle can race!');return false}
    done({doodle:canvas.current.toDataURL(),colors:[...new Set(strokes.map(s=>s.color))]})
    return true
  }
  useEffect(()=>{
    paint()
    let end=Date.now()+45000
    const timer=setInterval(()=>{
      const n=Math.max(0,Math.ceil((end-Date.now())/1000))
      set(n)
      if(!n){
        if(submit())clearInterval(timer)
        else end=Date.now()+45000
      }
    },150)
    return ()=>clearInterval(timer)
  },[])
  function mark(e:PointerEvent<HTMLCanvasElement>){
    if(e.pointerId!==pointer.current)return
    const rect=e.currentTarget.getBoundingClientRect()
    strokes.at(-1)?.points.push([(e.clientX-rect.x)*512/rect.width,(e.clientY-rect.y)*512/rect.height])
    paint()
  }
  return <section className="desk paper">
    <div className="tools">
      <h1>Draw your racer</h1>
      <p>{course.text}</p>
      <div className="palette">{crayons.map((c,i)=><button key={c} aria-label={['Ink','Red','Orange','Gold','Green','Blue'][i]} aria-pressed={color===c} style={{background:c}} onClick={()=>select(c)}/>)}</div>
      <div className="edits">{[10,24].map(n=><button key={n} aria-label={n===10?'Thin':'Thick'} aria-pressed={size===n} onClick={()=>width(n)}><i style={{width:n}}/></button>)}
        <button onClick={()=>{strokes.pop();paint()}}>Undo</button><button onClick={()=>{strokes.length=0;paint()}}>Clear</button>
      </div>
      <button className="done" onClick={submit}>Done</button>
    </div>
    <div className="sheet">
      <canvas width="512" height="512" ref={canvas} onPointerDown={e=>{
        if(pointer.current!==null)return
        pointer.current=e.pointerId;e.currentTarget.setPointerCapture(e.pointerId)
        strokes.push({color,size,points:[]});alert('');mark(e)
      }} onPointerMove={mark} onLostPointerCapture={e=>{if(pointer.current===e.pointerId)pointer.current=null}}/>
      <b role="alert">{message}</b>
    </div>
    <div className="timer"><strong style={{color:left<=10?'var(--red)':''}}>{left}s</strong><i style={{height:`${12+left*1.6}%`}}/></div>
  </section>
}
