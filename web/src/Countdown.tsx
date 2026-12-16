import { useEffect } from 'react'
import { countdownClips,cue } from './game'
import './countdown.css'

export function Countdown({beat,silent=false}:{beat:number;silent?:boolean}) {
  useEffect(()=>{
    if(silent||beat<0||beat>3)return
    cue(countdownClips[beat])
    if(!beat)cue('bell')
  },[beat,silent])
  if(beat<0)return null
  return <b className="count signal" aria-live="assertive">
    <span key={beat} data-beat={beat} className={beat?'ready':'go'}>{beat||'GO!'}</span>
  </b>
}
