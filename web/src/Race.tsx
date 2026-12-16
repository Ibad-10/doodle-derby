import {Suspense,use,useEffect,useRef,useState} from 'react'
import {Canvas,useFrame} from '@react-three/fiber'
import {Clay,Track} from './Track'
import {Racer} from './sim.js'
import {comment,ordinal,physics,sound,silence,type Creature,type Finish} from './game'

type Props={team:Creature[],finish:(f:Finish)=>void}
type Input={keys:Set<string>,gear:number}
const best=(r:Racer)=>Math.max(0,r.gears.findIndex(g=>g.world===r.world))
function setup(team:Creature[],mj:Awaited<typeof physics>){
  const racers=team.map(c=>new Racer(mj,c))
  const player=racers[0]
  const cpu=racers.map(r=>({gear:best(r),segment:0,delay:0}))
  let clock=-3,previous=0,caption='',last=-5,rank=1,world=player.world,split=0
  const splits:Finish['splits']=[]
  function say(key:Parameters<typeof comment>[0]){
    caption=comment(key);last=clock
  }
  function step(dt:number,{keys,gear}:Input){
    clock+=Math.min(dt,.1)
    const down=(...codes:string[])=>codes.some(c=>keys.has(c))
    if(clock>=0&&!player.finishedAt){
      if(!caption)say('start')
      racers.forEach((r,i)=>{
        if(r.finishedAt)return
        const bot=cpu[i]
        if(bot.segment!==r.segment()){
          bot.segment=r.segment()
          bot.delay=Math.random()<.13?Infinity:.4+Math.random()*1.1
        }
        if((bot.delay-=dt)<=0)bot.gear=best(r)
        const events=r.update(dt,i?{throttle:1,gear:bot.gear}:{
          throttle:+down('KeyW','ArrowUp'),steer:+down('KeyA','ArrowLeft')- +down('KeyD','ArrowRight'),
          gear,jump:down('Space'),sprint:down('ShiftLeft','ShiftRight')
        })
        // Soft lane edges stop a held turn from taking a racer off the finite floor.
        if(Math.abs(r.y)>1.5){r.data.qpos[1]=Math.sign(r.y)*1.5;r.data.qvel[1]=0}
        if(i)return
        for(const e of events){
          if(e.type==='fall'){say('fall');sound('bong')}
          if(e.type==='gear'||e.type==='jump')sound('click')
          if(e.type==='terrain'||e.type==='finish'){
            splits.push({world,gear:r.gear,seconds:r.time-split})
            split=r.time;world=r.world
            say(e.type==='finish'?'finish':'terrain')
          }
        }
      })
    }
    const order=racers.map((_,i)=>i).sort((a,b)=>{
      const l=racers[a],r=racers[b]
      return l.finishedAt||r.finishedAt?(l.finishedAt??Infinity)-(r.finishedAt??Infinity):r.x-l.x
    })
    const place=order.indexOf(0)+1
    if(clock-last>1.6&&place!==rank)say(place<rank?'pass':'lost')
    rank=place
    if(clock-last>2.5&&player.gears[player.gear].world!==player.world)say('wrong')
    if(clock<previous+.065&&clock>0)return
    previous=clock
    const time=player.finishedAt??player.time
    const result=player.finishedAt&&clock>time+1.2?{place,time,falls:player.falls,splits,order}:undefined
    return {clock,place,time,order,world,gear:player.gear,energy:player.stamina,progress:player.progress,
      caption:clock-last<3?caption:!down('KeyW','ArrowUp')?'Hold GO or W to run!':'',result}
  }
  return {racers,step,player}
}
type Session=ReturnType<typeof setup>
type HUD=NonNullable<ReturnType<Session['step']>>
function Scene({team,session,input,report}:{team:Creature[],session:Session,input:Input,report:(h:HUD)=>void}){
  const focus=useRef(0)
  useFrame(({camera,size},dt)=>{
    const hud=session.step(dt,input)
    if(hud)report(hud)
    const r=session.player
    focus.current+=(r.x-focus.current)*(1-Math.exp(-8*dt))
    const zoom=Math.min(1.65,Math.max(1,size.height/size.width))
    camera.position.set(focus.current-5.2*zoom,3.4*zoom,2.1)
    camera.lookAt(focus.current+1.65, .44, .1)
  },-1)
  return <group rotation-x={-Math.PI/2}>
    <Track r={session.player}/>
    {session.racers.map((r,i)=><Clay key={i} r={r} index={i} c={team[i]}/>)}
  </group>
}
function Heat({team,finish,restart}:Props&{restart:()=>void}){
  const mj=use(physics)
  const [session,setSession]=useState<Session>()
  const [hud,set]=useState<HUD>()
  const input=useRef<Input>({keys:new Set(),gear:0}).current
  useEffect(()=>{
    const s=setup(team,mj)
    input.gear=best(s.player)
    setSession(s)
    function key(e:KeyboardEvent){
      if(e.code==='KeyR'&&!e.repeat)return restart()
      if(!['KeyW','KeyA','KeyD','ArrowUp','ArrowLeft','ArrowRight','Space','ShiftLeft','ShiftRight','Digit1','Digit2','Digit3'].includes(e.code))return
      e.preventDefault()
      if(e.type==='keyup')input.keys.delete(e.code)
      else if(e.code.startsWith('Digit'))input.gear=Number(e.key)-1
      else input.keys.add(e.code)
    }
    const clear=()=>input.keys.clear()
    window.addEventListener('keydown',key);window.addEventListener('keyup',key);window.addEventListener('blur',clear)
    return ()=>{
      window.removeEventListener('keydown',key);window.removeEventListener('keyup',key);window.removeEventListener('blur',clear)
      s.racers.forEach(r=>r.dispose());silence()
    }
  },[team,mj,input,restart])
  return <div className="race">
    {session&&<Canvas dpr={[1,1.5]} camera={{fov:48}} gl={{antialias:true}}>
      <Suspense fallback={null}><Scene team={team} session={session} input={input} report={h=>h.result?finish(h.result):set(h)}/></Suspense>
    </Canvas>}
    {!hud?<b className="count">Setting the track...</b>:<>
      <div className="standings"><strong>{ordinal[hud.place-1]} / 4</strong> &nbsp; {hud.time.toFixed(1)}s
        {hud.order.map((i,j)=><div className={i?'':'gold'} key={i}>{j+1}. {i?team[i].name:'You'}</div>)}
      </div>
      <div className="course"><div>{team[0].race.meta.track.map(([w,len],i)=><span key={i} style={{flex:len}} className={w}>{w}</span>)}
        <i style={{left:`${100*hud.progress}%`}}/></div>
        <span className="surface">{hud.world}</span>
      </div>
      {hud.clock<.5?<b className="count">{hud.clock<0?Math.ceil(-hud.clock):'GO!'}</b>:<div className="caption">{hud.caption}</div>}
      <div className="gears">{team[0].gears.map((g,i)=><button key={i} className={hud.gear===i?'active':''} onClick={()=>input.gear=i}>{i+1} &middot; {g.world}</button>)}
        <label>Stamina <progress value={hud.energy}/></label>
      </div>
      <div className="touch">{[['KeyA','<'],['KeyD','>'],['Space','Jump'],['ShiftLeft','Sprint'],['KeyW','GO']].map(([k,t])=><button key={k}
        onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);input.keys.add(k)}} onLostPointerCapture={()=>input.keys.delete(k)}>{t}</button>)}</div>
      <button className="restart" onClick={restart}>Restart</button>
    </>}
  </div>
}
export default function Race(props:Props){
  const [n,set]=useState(0)
  const restart=useRef(()=>set(x=>x+1)).current
  return n?<Heat {...props} restart={restart} key={n}/>:<section className="paper">
    <h1>Ready to race?</h1>
    <p>Hold W / Up to run. A &amp; D or arrows steer.<br/>Space jumps. Hold Shift to sprint.</p>
    <p>Match your gear to the ground:</p>
    {props.team[0].gears.map((g,i)=><b key={i}> {i+1} &middot; {g.world} &nbsp;</b>)}
    <p>R restarts &middot; M mutes &middot; Touch buttons on mobile</p>
    <button onClick={restart}>Start race</button>
  </section>
}
