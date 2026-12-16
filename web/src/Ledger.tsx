import {useLayoutEffect,useRef,useState} from 'react'
import type {Entry, Job} from './Workshop'

type Run={start:Entry;job:Job;result?:Entry;parent?:Run}
type Round={n:number;decisions:Entry[];runs:Run[]}
const metres=(d:number)=>Number(d.toFixed(2))+' m'
export function sculptor(event:Entry){
  const j=event.job
  return !!j&&/sculpt|clay|sf3d|gpu/i.test(`${j.key} ${j.style} ${j.world}`)
}
function location(code:string){
  const names:Record<string,string>={'us-east':'US East','eu-west':'Europe West',ca:'Canada',me:'Middle East'}
  return names[code]??code
}

export function training(events:Entry[]){
  const rounds=new Map<number,Round>(),jobs:Run[]=[]
  const best=new Map<string,Run>()
  let current=0
  function row(n:number){
    if(!rounds.has(n))rounds.set(n,{n,decisions:[],runs:[]})
    return rounds.get(n)!
  }
  for(const event of events){
    if(sculptor(event))continue
    const job=event.job
    if(event.type==='decision'){
      current=event.data?.round??current+1
      row(current).decisions.push(event)
    }else if(event.type==='modal_job'&&job){
      const n=job.round??(current||1)
      const run:Run={start:event,job,parent:job.from?jobs.find(j=>j.job.key===job.from):undefined}
      jobs.push(run)
      row(n).runs.push(run)
    }else if(event.type==='result'&&job){
      const run=jobs.find(j=>!j.result&&j.job.key===job.key)
      if(!run)continue
      run.result=event
      const previous=best.get(run.job.world)
      if(event.data?.kept||(!previous?.result?.data?.kept&&
        (event.data?.distance??-Infinity)>(previous?.result?.data?.distance??-Infinity)))
        best.set(run.job.world,run)
    }
  }
  const rows=[...rounds.values()].sort((a,b)=>a.n-b.n)
  const scores=jobs.filter(j=>j.result)
  const seconds=Math.max(0,...events.map(e=>e.t))
  const summary=[`${jobs.length} Modal jobs, ${(scores.length*168).toLocaleString('en-US')} attempts, ${Math.round(seconds)} s.`]
  const distances=rows.map(row=>{
    const found=new Map<string,number>()
    for(const {job,result} of row.runs){
      const d=result?.data?.distance
      if(typeof d==='number')found.set(job.world,Math.max(d,found.get(job.world)??-Infinity))
    }
    return found
  })
  if(distances.length>1){
    let compared=false,improved=false
    for(const [world,d] of distances[1]){
      const prev=distances[0].get(world)
      if(prev==null)continue
      compared=true
      if(d>prev){
        summary.push(`Round ${rows[1].n} improved ${world} from ${metres(prev)} to ${metres(d)}.`)
        improved=true
      }
    }
    if(compared&&!improved)summary.push(`Round ${rows[1].n} did not improve the best distances.`)
  }
  return {rows,jobs,best,summary:summary.join(' ')}
}

function Threads({runs,focus}:{runs:Run[];focus?:Run}){
  const svg=useRef<SVGSVGElement>(null!)
  const [paths,set]=useState<{run:Run;d:string}[]>([])
  useLayoutEffect(()=>{
    const canvas=svg.current,parent=canvas.parentElement!
    function update(){
      const rect=canvas.getBoundingClientRect()
      if(!rect.width)return
      const dx=canvas.clientWidth/rect.width,dy=canvas.clientHeight/rect.height
      const bounds=(run:Run)=>parent.querySelector(`[data-run="${run.start.i}"]`)?.getBoundingClientRect()
      set(runs.flatMap((run,i)=>{
        if(!run.parent)return []
        const a=bounds(run.parent),b=bounds(run)
        if(!a||!b)return []
        const anchor=(tile:DOMRect)=>{
          const right=tile.left>rect.left+.43*rect.width
          const x=((right?tile.right:tile.left)-rect.left)*dx
          return {x,y:(tile.top+tile.height/2-rect.top)*dy,edge:x+(right?1:-1)*(4+(i%4)*2)}
        }
        const start=anchor(a),finish=anchor(b)
        const round=parent.querySelector(`[data-run="${run.start.i}"]`)!.closest('article')!
        const gap=(round.getBoundingClientRect().top-rect.top)*dy-3
        return [{run,d:`M${start.x},${start.y} H${start.edge} V${gap} H${finish.edge} V${finish.y} H${finish.x}`}]
      }))
    }
    const observer=new ResizeObserver(update)
    observer.observe(parent)
    parent.querySelectorAll('[data-run]').forEach(el=>observer.observe(el))
    update()
    return ()=>observer.disconnect()
  },[runs])
  return <svg className="threads" ref={svg} aria-hidden>{paths.map(({run,d})=>
    <path key={run.start.i} d={d} stroke={focus===run?'#d33226':'#a26936'} strokeWidth={focus===run?2.7:1.4}/>)}</svg>
}

export function Ledger({data,time,select,selected}:{data:ReturnType<typeof training>;time:number;select:(n:number)=>void;selected?:number}){
  const {rows,jobs,best}=data
  const headings=['1. Coach decides','2. Runs on Modal','3. Comes back']
  const active=jobs.find(run=>run.start.i===selected)
  return <div className="ledger">
    <div className="chapter">{headings.map(h=><strong key={h}>{h}</strong>)}</div>
    <div className="rounds">
      {rows.map(({n,decisions,runs})=><article key={n} className="round">
        <div className="theory">
          <strong>Round {n}</strong>
          <h3>{headings[0]}</h3>
          {decisions.map(e=><p key={e.i}>{e.text}</p>)}
        </div>
        <h3>{headings[1]}</h3>
        <div className="experiments">
          {runs.map(({start,job,result,parent})=>{
            const ran=result?.data?.ran
            const seconds=ran?.seconds??Math.max(0,(result?.t??time)-start.t)
            const hint=[job.why,job.call_id,ran?.container,ran?.region,
              ...Object.entries(job.recipe??{}).map(([k,v])=>`${k}: ${String(v)}`)].filter(Boolean).join(' / ')
            return <button type="button" data-run={start.i} key={start.i}
              aria-pressed={start.i===selected} className={'slip'+(result?' returned':'')} title={hint}
              onClick={()=>select(start.i)}>
              <span><i/>{job.style} / {job.world}</span>
              <code>{seconds.toFixed(1)}s</code>
              <code className="machine">{ran?.container||job.call_id?.slice(-6)}{ran?.region&&` / ${location(ran.region)}`}</code>
              {(job.why||parent)&&<small>
                {parent&&<b>From {parent.job.style} &middot; </b>}{job.why}
              </small>}
            </button>
          })}
        </div>
        <h3>{headings[2]}</h3>
        <div className="evidence">
          {runs.map(run=>{
            const {job,result,start}=run
            const d=result?.data?.distance,falls=result?.data?.fall_rate
            const max=Math.max(.01,...jobs.filter(j=>j.job.world===job.world).map(j=>j.result?.data?.distance??0))
            return <div className={best.get(job.world)===run?'picked':''} key={start.i}>
              <span>{job.style} / {job.world}</span>
              {result?<><b>{d!=null?metres(d):result.text}</b>
              {falls!=null&&<em>{Math.round(falls*100)}% falls</em>}
              {best.get(job.world)===run&&<strong className="best-mark">Best</strong>}
              <i style={{width:`${Math.max(0,d??0)/max*100}%`}}/></>:<small>Training...</small>}
            </div>
          })}
        </div>
      </article>)}
      <Threads runs={jobs} focus={active}/>
    </div>
  </div>
}
