import {useEffect,useRef,useState} from 'react'
import {Racer} from './sim.js'
import {api,fixtures,physics,request,sound,speak,type Creature,type Course} from './game'
import type {Art} from './Draw'

type Job={key:string,style:string,world:string,call_id:string}
type Entry={i:number,t:number,text:string,type:string,job?:Job,data?:{
  round?:number,guesses?:{name:string,confidence:number}[],curve?:number[],distance?:number,
  fall_rate?:number,kept?:boolean,frames?:number[][],flop?:number[][],gears?:{world:string,label:string}[]
}}
type Batch={events:Entry[],done:boolean,creature:Creature|null}
export type Book={events:Entry[],team:Creature[],id:string,demo:boolean}
const delay=(ms:number)=>new Promise(resolve=>setTimeout(resolve,ms))

async function train(course:Course,art:Art,live:boolean,signal:AbortSignal,update:(book:Book)=>void){
  let book:Book={events:[],team:[],id:'',demo:!live}
  const publish=(events:Entry[],team:Creature[]=book.team)=>{
    if(signal.aborted)return
    for(const e of events){
      if(e.type==='roast')speak(e.text)
      if(e.data?.kept)sound('confirmation')
    }
    book={...book,events:[...book.events,...events],team}
    update(book)
  }
  if(live)try{
    const {id}=await request<{id:string}>(api+'/creatures',{riddle_id:course.id,doodle:art.doodle},signal)
    book.id=id
    let after=-1
    const start=performance.now()
    while(!signal.aborted&&performance.now()-start<90000){
      const batch=await request<Batch>(`${api}/creatures/${encodeURIComponent(id)}?after=${after}`,undefined,signal)
      const events=batch.events.filter(e=>e.i>after).sort((a,b)=>a.i-b.i)
      after=events.at(-1)?.i??after
      publish(events,batch.creature?[{...batch.creature,doodle:art.doodle}]:undefined)
      if(batch.done){
        if(!book.team.length)throw Error('missing creature')
        const rivals=await request<Creature[]>(`${api}/rivals?riddle_id=${encodeURIComponent(course.id)}`,undefined,signal)
        if(rivals.length<3)throw Error('missing rivals')
        publish([],[book.team[0],...rivals.slice(0,3)])
        return
      }
      await delay(700)
    }
  }catch{ /* Switch the entire session so replays and track match the demo rig. */ }
  if(signal.aborted)return
  book={events:[],team:[],id:'demo',demo:true}
  publish(live?[{i:-1,t:0,type:'error',text:'Coach offline. Switching to the recorded workshop.'}]:[])
  const [sample,team]=await Promise.all([request<Batch>('/fixtures/workshop.json'),fixtures(course.id)])
  const player={...(course.id==='ridge'?team[0]:sample.creature!),...art,cpu:false}
  team[0]=player
  const start=performance.now()
  for(const e of sample.events){
    await delay(Math.max(0,e.t*1300-(performance.now()-start)))
    if(signal.aborted)return
    if(e.type==='gears')e.data={gears:player.gears}
    publish([e],e.type==='gears'?team:[player])
  }
}

function Belt({c,event}:{c:Creature,event:Entry}){
  const ref=useRef<HTMLCanvasElement>(null!)
  useEffect(()=>{
    let stop=false,timer=0,r:Racer|undefined
    const frames=event.data?.frames??[], flop=event.data?.flop??[]
    if(!frames.length)return
    const reduced=matchMedia('(prefers-reduced-motion:reduce)').matches
    physics.then(mj=>{
      if(stop)return
      const rig=r=new Racer(mj,c)
      const parts=rig.shapes()
      const g=ref.current.getContext('2d')!
      let tick=reduced?flop.length:0
      function draw(){
        const n=tick++%(frames.length+flop.length)
        const q=n<flop.length?flop[n]:frames[n-flop.length]
        if(q.length!==rig.data.qpos.length)return
        rig.data.qpos.set(q)
        mj.mj_kinematics(rig.model,rig.data)
        // Kinematics updates bodies; forward also refreshes the geom transforms.
        mj.mj_forward(rig.model,rig.data)
        const p=rig.data.geom_xpos,m=rig.data.geom_xmat
        g.clearRect(0,0,300,144)
        g.fillStyle='#25414a';g.font='20px Lilita'
        g.fillText(n<flop.length?'First try':'Trained',6,23)
        g.fillRect(18,123,264,17)
        g.fillStyle='#8fa6a1'
        for(let i=0;i<12;i++)g.fillRect(265-i*20-(tick*4%20),126,8,10)
        g.lineCap='round'
        const scale=105/Math.max(1.5,rig.meta.z0*1.7)
        parts.forEach(({geom,halfLength,body,kind,radius},i)=>{
          const x=150+scale*(p[geom*3]-rig.x),y=123-scale*p[geom*3+2]
          const dx=m[geom*9+2]*halfLength*scale,dy=m[geom*9+8]*halfLength*scale
          g.strokeStyle=c.colors[body===1?0:i%c.colors.length]||'#da6551'
          g.lineWidth=Math.max(10,radius*scale*2.8)
          g.beginPath();g.moveTo(x-dx,y+dy);g.lineTo(x+dx+.01,y-dy);g.stroke()
          if(kind==='sphere'&&body===1){
            g.fillStyle='#fff';g.beginPath();g.arc(x+3,y-4,6,0,7);g.fill()
            g.fillStyle='black';g.beginPath();g.arc(x+6,y-4,3,0,7);g.fill()
          }
        })
      }
      draw()
      if(!reduced)timer=window.setInterval(draw,40)
    })
    return ()=>{stop=true;clearInterval(timer);r?.dispose()}
  },[c,event])
  return <canvas width="300" height="144" ref={ref} aria-label="First attempt and trained gait"/>
}
function Trial({entry,result,c,time}:{entry:Entry,result?:Entry,c?:Creature,time:number}){
  const job=entry.job!,data=result?.data,curve=data?.curve??[]
  const max=Math.max(...curve,1)
  return <div className={'trial '+(!result?'running':data?.kept?'kept':'scrap')}>
    <div className="job"><b>MODAL JOB</b> {Math.max(0,(result?.t??time)-entry.t).toFixed(1)}s</div>
    <strong>{job.style} / {job.world}</strong>
    <code>{job.call_id}</code>
    {result?<>
      {c&&data?.frames?.length?<Belt event={result} c={c}/>:<small>Waiting for the rig...</small>}
      <div className="score"><b>RESULT</b> {data?.distance} m &middot; {Math.round((data?.fall_rate??0)*100)}% falls</div>
      <svg className="curve" viewBox="0 0 180 28" aria-label="Distance over training">
        <polyline points={curve.map((v,i)=>`${i*180/(curve.length-1||1)},${26-24*v/max}`).join(' ')} fill="none" stroke="currentColor" strokeWidth="3"/>
      </svg>
      {data?.kept&&<b className="ribbon">WINNER</b>}
    </>:<div className="working">Training<span>...</span></div>}
  </div>
}
export function Notebook({book,art,archive=false}:{book:Book,art:Art,archive?:boolean}){
  const {events,team}=book
  const [time,set]=useState(0)
  const feed=useRef<HTMLDivElement>(null!)
  const last=events.at(-1)
  useEffect(()=>{
    if(!last||archive)return
    const start=Date.now()
    set(last.t)
    feed.current.scrollTop=feed.current.scrollHeight
    const id=setInterval(()=>set(last.t+(Date.now()-start)/(book.demo?1300:1000)),150)
    return ()=>clearInterval(id)
  },[last,archive,book.demo])
  const guess=events.find(e=>e.type==='guess'),roast=events.find(e=>e.type==='roast')
  const rounds:Entry[][]=[]
  for(const e of events){
    if(e.type==='modal_job'&&rounds.at(-1)?.[0].type==='modal_job')rounds.at(-1)!.push(e)
    else if(['modal_job','decision','error'].includes(e.type))rounds.push([e])
  }
  return <div className="book" ref={feed}>
    <div className="reveal">
      <img src={art.doodle} alt="Your drawing"/>
      <div><small>THE COACH'S GUESS</small>
        <h2 key={guess?.i}>{guess?.text??'Let me see...'}</h2>
        {guess?.data?.guesses?.map(g=><span key={g.name}>{g.name} {Math.round(g.confidence*100)}% &nbsp;</span>)}
      </div>
      {roast&&<p>{roast.text}</p>}
    </div>
    {rounds.map(([e,...rest])=>e.type==='modal_job'?
      <div className="jobs" key={e.i}>{[e,...rest].map(j=><Trial key={j.i} entry={j} time={time} c={team[0]}
        result={events.find(r=>r.type==='result'&&r.i>j.i&&j.job?.key===r.job?.key)}/>)}</div>:
      <div key={e.i} className="decision"><b>{e.type==='error'?'COACH UPDATE':`DECISION ${e.data?.round??''}`}</b> {e.text}</div>)}
  </div>
}
export function Workshop({course,art,live,ready,demo}:{course:Course,art:Art,live:boolean,ready:(b:Book)=>void,demo:()=>void}){
  const [book,set]=useState<Book>({events:[],team:[],id:'',demo:!live})
  useEffect(()=>{
    const ctrl=new AbortController()
    train(course,art,live,ctrl.signal,b=>{set(b);if(b.demo)demo()})
    return ()=>ctrl.abort()
  },[course,art,live])
  return <section className="paper notebook">
    <header><h1>Coach's notebook</h1><b>{book.demo?'Recorded session':'Live session'}</b></header>
    <Notebook book={book} art={art}/>
    {book.team.length===4?<footer>
      <strong>Your gears</strong>
      {book.team[0].gears.map((g,i)=><span key={i}>{i+1}. {g.world} / {g.label}</span>)}
      <button onClick={()=>ready(book)}>Race</button>
    </footer>:<footer>{book.demo?'Demo: recorded camel training on sand and ice':'Training your creature'}</footer>}
  </section>
}
