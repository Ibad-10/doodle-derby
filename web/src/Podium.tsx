import { useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import type { World as Landscape } from '../../shared/worlds'
import { CourseWorld } from './course/setting'
import confetti from 'canvas-confetti'
import { useModels, type Model } from './Toy'
import { useClay } from './Sculpture'
import { effect, ordinal, type Creature } from './game'
import { Recovery } from './Recovery'
import { Share } from './party/Share'
import { studio } from './stage/portrait'
import { useStill } from './stage/useStill'
import World from './stage/World'
import './stage/stage.css'
import './stage/podium.css'

export const places = (n: number) => [3, 1, 0, 2, 4].filter(rank => rank < n)
export const reveal = (n: number) => [2, 1, 0, 3, 4].filter(rank => rank < n)
export const placeName = (rank: number) => ordinal[rank] ?? `${rank + 1}th`
const badges = ['#64c7ff','#ffb63e','#ee93ce','#42d6ac','#c3afff']
const shapes = ['M20 2a18 18 0 1 0 .1 0','M15 7Q20 -1 25 7L38 30Q40 37 32 37H8Q0 37 2 30Z',
  'M11 3H29Q37 3 37 11V29Q37 37 29 37H11Q3 37 3 29V11Q3 3 11 3Z',
  'M16 4Q20 0 24 4L36 16Q40 20 36 24L24 36Q20 40 16 36L4 24Q0 20 4 16Z',
  'M11 10C12 -1 28 -1 29 10C41 9 43 24 33 27C36 39 24 41 20 34C16 41 4 39 7 27C-3 24 -1 9 11 10Z']
function Badge({seat}:{seat:number}) {
  return <svg aria-hidden width="26" height="26" viewBox="0 0 40 40" stroke="#172d4b" strokeWidth="2.5" strokeLinecap="round">
    <path fill={badges[seat]} d={shapes[seat]}/><path fill="none" d="M15 17v4m10-4v4m-8 4q3 4 6 0"/>
  </svg>
}

type Portrait = { src:string; triangles:number; aspect:number; clay:boolean }
type Camera = ReturnType<typeof studio>

// Render a cutout once per binding, not five spinning WebGL views. Late clay
// replaces the puffed drawing in both the show and the share picture.
function Photo({model,c,camera,save}:{model:Model;c:Creature;camera:Camera;save:(p:Portrait)=>void}) {
  const skin = useClay(c,model.r,true) ?? model.skin
  useEffect(()=>{
    if (!skin) return
    const {canvas,triangles,aspect} = camera.take(skin,512,c.name==='Snake'?1.45:1.05)
    save({src:canvas.toDataURL(),triangles,aspect,clay:skin!==model.skin})
  },[camera,skin,c])
  return null
}

function Photos({team,save}:{team:Creature[];save:(i:number,p:Portrait)=>void}) {
  const models = useModels(team)
  const [camera,set] = useState<Camera>()
  useEffect(()=>{
    const lens = studio()
    set(lens)
    return ()=>lens.dispose()
  },[])
  return camera && models?.map((model,i)=><Recovery key={i} fallback={null}>
    <Photo camera={camera} c={team[i]} model={model} save={p=>save(i,p)}/>
  </Recovery>)
}

type Choice = { name:string; action:()=>void } | { name:string; content:ReactNode }
type Props = {
  team:Creature[]; order:number[]; mine:number; world:Landscape; seed?:number
  headline:ReactNode; time?:number|null; dnf?:boolean; line?:string; tip?:string; spotlight?:number
  labels?:string[]; points?:number[]; missed?:boolean[]; champion?:boolean; choices:Choice[]; initial?:string
  again?:()=>void; mainLabel?:string; home?:()=>void; room?:()=>void
}

export function Podium({team,order,mine,world:fallback,seed,headline,time,dnf:missedRace,line,tip,spotlight,
  labels,points,missed,champion,choices,initial,again,mainLabel,home,room}:Props) {
  const world = useContext(CourseWorld) ?? fallback
  const still = useStill()
  const [photos,set] = useState<Portrait[]>([])
  const [second,pair] = useState(false)
  const [panel,open] = useState(initial)
  const burst = useRef<HTMLCanvasElement>(null!)
  const rank = order.indexOf(mine)
  // The scripted preview omits the clock for cup totals; a missed heat has a null clock.
  const standings = champion ?? (points && time===undefined && rank>=0)
  const dnf = !standings && missedRace
  const medal = !dnf && rank>=0 && rank<3
  const ready = !!photos[order[0]]
  useEffect(()=>{
    if (still) return
    const t = setTimeout(()=>pair(true),ready?2300:4300)
    return ()=>clearTimeout(t)
  },[ready,still])
  useEffect(()=>{
    if (!medal || still) return
    const fire = confetti.create(burst.current,{resize:true})
    const t = setTimeout(()=>{
      effect('crowd')
      for(const x of [.06,.94]) fire({particleCount:48,angle:x<.5?65:115,spread:68,
        origin:{x,y:.65},colors:badges,disableForReducedMotion:true})
    },430)
    return ()=>{clearTimeout(t);fire.reset()}
  },[medal,still])
  const current = choices.find(item=>item.name===panel)
  return <section className="showtime" data-world={world}>
    <Recovery fallback={null}><World world={world} seed={seed} still={still} finish/></Recovery>
    <Recovery fallback={null}><Photos team={team} save={(i,p)=>set(prev=>{
      const next=prev.slice(); next[i]=p; return next
    })}/></Recovery>
    <header><h1>{headline}</h1>{time!=null && !dnf && <time>{time.toFixed(2)}s</time>}</header>
    <div className={`rostrum-show n${order.length} ${second||still?'paired':'opening'}`}>
      {places(order.length).map(place=>{
        const i=order[place], c=team[i], photo=photos[i]
        const name=i===mine?'You':labels?.[i]??c.name
        const reaction=place===0?'leap':place===order.length-1?'sulk':'watch'
        return <div key={i} className={`standee step${place} ${spotlight===place?'singing':''}`} data-triangles={photo?.triangles}
          data-reaction={reaction}
          data-material={photo?.clay?'clay':'ink'}>
          <div className="partners">
            <div className="keepsake"><img src={c.doodle} alt={`Drawing by ${name}`}/></div>
            <img className="sculpture" src={photo?.src??c.doodle} alt={c.name}
              style={{'--ratio':Math.min(1.24,Math.max(1,photo?.aspect??1))} as React.CSSProperties}/>
          </div>
          <div className="plinth">
            <strong>{(!standings && missed?.[place]) || (i===mine&&dnf)?'DNF':placeName(place)}</strong>
            <span title={labels?.[i]??name}><Badge seat={i}/><b>{name}</b></span>
            {points&&<small>{standings?'':'+'}{points[place]}</small>}
          </div>
        </div>
      })}
    </div>
    {medal&&<canvas ref={burst} className="streamers" aria-hidden/>}
    <footer>
      {(line||tip)&&<button className="whisper" onClick={()=>open(tip?"Coach's tips":'More')}><span>{line||tip}</span></button>}
      <div className="next-keys">
        {rank>=0&&<Share image={photos[mine]?.src??team[mine].doodle} doodle={team[mine].doodle}
          place={placeName(rank)} dnf={dnf} line={line} world={world}/>}
        {again?<button className="sun-key" onClick={again}>{mainLabel??'Race again'}</button>:<b>Waiting for the host</b>}
        {room&&<button onClick={room}>Room</button>}
        {home&&<button onClick={home}>Home</button>}
        <button onClick={()=>open('More')}>More</button>
      </div>
    </footer>
    {panel&&<dialog className="stage-dialog" aria-label={panel} ref={d=>{if(d&&!d.open)d.showModal()}} onCancel={()=>open(undefined)}>
      {current&&'content' in current?<><h2>{panel}</h2>{current.content}</>:<div className="extra-keys">
        {choices.map(item=><button key={item.name} onClick={()=>{
          if ('action' in item) {open(undefined);item.action()} else open(item.name)
        }}>{item.name}</button>)}
      </div>}
      <button className="sea-key close-show" onClick={()=>open(undefined)}>Close</button>
    </dialog>}
  </section>
}
