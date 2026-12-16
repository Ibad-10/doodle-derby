import load from '@mujoco/mujoco'
import wasm from '@mujoco/mujoco/mujoco.wasm?url'

export const title = 'Doodle Derby'
export const api = import.meta.env.VITE_API_URL?.replace(/\/$/, '')
export const physics = load({ locateFile: () => wasm })
export type Course = { id: string; text: string; track: [string, number][] }
export type Creature = {
  call?:Voice
  id: string
  name: string
  colors: string[]
  doodle: string
  skin_url?: string
  plan?: { name: string; legs: number; tail: number }
  race: { xml: string; meta: { track: Course['track']; z0: number } }
  gears: { label: string; world: string; distance: number; gait: unknown }[]
}
export type Finish = {
  dnf?: boolean
  place: number
  time: number
  falls: number
  splits: { world: string; seconds: number; gear: number }[]
  order: number[]
}
export const ordinal = ['1st', '2nd', '3rd', '4th']
export class RateLimit extends Error {}
export async function request<T>(path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  const timeout = AbortSignal.timeout(path.startsWith('/fixtures') ? 6000 : 30000) // Modal may need to wake up
  const res = await fetch(path, {
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    ...(body
      ? { method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' } }
      : {}),
  })
  if (res.status===429){
    const text=await res.text()
    let message=text
    try{
      const data=JSON.parse(text)
      message=data.detail||data.message||data.error||text
    }catch{/* Some servers use plain text. */}
    throw new RateLimit(String(message||'Please wait a little before trying again.').slice(0,400))
  }
  if (!res.ok) throw Error(String(res.status))
  return res.json()
}
export const fixtures = (id: string) =>
  request<Creature[]>(`/fixtures/rivals-${id === 'ridge' ? 'ridge' : 'lake'}.json`)
let muted = false, voice = 0
let audio: AudioContext | undefined
let music:GainNode|undefined
function duck(talking:boolean){
  if(audio&&music)music.gain.setTargetAtTime(talking?.12:1,audio.currentTime,.08)
}
export function carol(){
  if(!audio)return
  const ctx=audio, bus=ctx.createGain()
  music=bus
  bus.connect(ctx.destination)
  let beat=0
  const timer=setInterval(()=>{
    if(muted||document.hidden)return
    const note=[523,659,784,0,880,784,659,0,587,698,880,0,784,659,587,0][beat++%16]
    if(!note)return
    const tone=ctx.createOscillator(), envelope=ctx.createGain()
    tone.frequency.value=note
    const t=ctx.currentTime
    envelope.gain.setValueAtTime(.013,t)
    envelope.gain.exponentialRampToValueAtTime(.0001,t+.4)
    tone.connect(envelope).connect(bus)
    tone.start();tone.stop(t+.4)
  },325)
  return ()=>{clearInterval(timer);bus.disconnect();if(bus===music)music=undefined}
}
export function effect(kind: 'bells' | 'scratch' | 'crowd') {
  if (muted || !window.AudioContext) return
  const ctx = (audio ??= new AudioContext())
  if (ctx.state === 'suspended') void ctx.resume()
  const t = ctx.currentTime
  if (kind === 'bells') {
    for (const [i, hz] of [1046, 1319, 1568, 2093].entries()) {
      const tone = ctx.createOscillator(),
        gain = ctx.createGain(),
        start = t + i * 0.09
      tone.frequency.value = hz
      gain.gain.setValueAtTime(0.046, start)
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.66)
      tone.connect(gain).connect(ctx.destination)
      tone.start(start)
      tone.stop(start + 0.68)
    }
    return
  }
  const crowd = kind === 'crowd',
    duration = crowd ? 1.6 : 0.13
  const noise = ctx.createBuffer(1, ctx.sampleRate * duration, ctx.sampleRate)
  const samples = noise.getChannelData(0)
  for (let i = 0; i < samples.length; i++)
    samples[i] = (Math.random() - 0.5) * Math.sin((Math.PI * i) / samples.length)
  const source = ctx.createBufferSource(),
    filter = ctx.createBiquadFilter(),
    gain = ctx.createGain()
  source.buffer = noise
  filter.type = 'bandpass'
  filter.frequency.value = crowd ? 720 : 2600
  filter.frequency.linearRampToValueAtTime(crowd ? 1100 : 900, t + duration)
  gain.gain.value = crowd ? 0.24 : 0.11
  source.connect(filter).connect(gain).connect(ctx.destination)
  source.start()
}
const playing = new Set<HTMLAudioElement>()
let narrator: HTMLAudioElement | undefined
export function mute(value: boolean) {
  muted = value
  if (value) {
    silence()
    void audio?.suspend()
  }else void audio?.resume()
}
export function silence() {
  voice++
  narrator = undefined
  duck(false)
  playing.forEach((a) => a.pause())
  playing.clear()
}
async function play(source:string|Blob, spoken = false,rate=1,volume=1) {
  if (muted) return
  const url=typeof source==='string'?source:URL.createObjectURL(source)
  const a = new Audio(url)
  a.volume=volume
  a.preservesPitch=rate===1
  a.playbackRate=rate
  if (spoken) {
    narrator?.pause()
    narrator = a
    duck(true)
  }
  playing.add(a)
  const complete = () => {
    playing.delete(a)
    if (narrator === a) {narrator = undefined;duck(false)}
    a.onended=a.onpause=a.onerror=null
    if (typeof source!=='string') URL.revokeObjectURL(url)
  }
  a.onended = a.onpause = a.onerror = complete
  await a.play().catch(complete)
}
export const sound = (name: string) => play(`/assets/${name}_001.ogg`)
export type Voice={generated?:Blob;recorded?:Blob;last?:number}
export function callOut(call?:Voice,rival=false,force=false){
  const clip=call?.recorded??call?.generated
  if(!call||!clip||muted||document.hidden)return
  const now=performance.now()
  if(!force&&now-(call.last??-Infinity)<(rival?2400:650))return
  call.last=now
  void play(clip,false,.92+Math.random()*.16,rival?.17:.63)
}
const rivals=new Map<string,Voice>()
export function voiceFor(id:string,cpu=false){
  const call:Voice={}
  if(!api||!id||id==='demo')return call
  if(cpu){
    id=id.toLowerCase()
    if(!['camel','penguin','spider','snake'].includes(id))return call
    if(rivals.has(id))return rivals.get(id)!
    rivals.set(id,call)
  }
  const endpoint=api+'/sound'+(cpu?'/'+id:'')
  const options=cpu?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id})}
  void fetch(endpoint,{...options,signal:AbortSignal.timeout(30000)}).then(async r=>{
    if(r.status===200)call.generated=await r.blob()
    else if(cpu)rivals.delete(id)
  }).catch(()=>{if(cpu)rivals.delete(id)})
  return call
}
const clips=new Map<string,Promise<Blob|undefined>>()
let backoff=0
async function renderSpeech(text:string){
  try {
    const res = await fetch(`${api}/speak`, {
      method: 'POST',
      body: JSON.stringify({ text }),
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(12000),
    })
    if(res.status===429)backoff=Date.now()+60000
    if(res.ok)return await res.blob()
  } catch {
    /* Captions are always available. */
  }
}
function prepare(text:string){
  if(!api||muted||Date.now()<backoff)return
  if(!clips.has(text)){
    if(clips.size>=30)clips.delete(clips.keys().next().value!)
    clips.set(text,renderSpeech(text))
  }
  return clips.get(text)
}
export async function speak(text:string){
  const token=++voice
  const clip=await prepare(text)
  if(clip&&token===voice&&!muted)await play(clip,true)
}
const lines = {
  snow:['Direct hit! Free ice cream!','Snow delivery, signed for!'],
  last:['Last place. Saving the surprise?','Even the snowman is cheering you on!'],
  stretch:['Last stretch! The cocoa is getting cold!','Sprint! The ribbon is right there!'],
  pace:['Those feet are working overtime!','Keep it up, the elves are watching!'],
  hit: [
    'That left a snow print!',
    'A very frosty welcome.',
    'Someone rang the bell!',
    'Shake off that icing!',
    'A bump in the sleigh lane.',
    'That was almost graceful!',
  ],
  start: [
    'Hooves off the brakes!',
    'Let the wobbling begin!',
    'Run like the oven timer rang!',
    'Make those crayons proud!',
    'The sleigh can wait!',
    'Off you trot!',
  ],
  pass: [
    'Gift wrapped that pass!',
    'One less tail to chase.',
    'A very merry shortcut!',
    'That counts as flying.',
    'Look at those knees go!',
    'Signed, sealed, overtaken.',
  ],
  lost: [
    'A rival slips by!',
    'Follow those footprints.',
    'Someone had extra cocoa.',
    'Time to sprint?',
    'They found another gear!',
    'A little festive traffic.',
  ],
  fall: [
    'A quick floor inspection.',
    'Mind the knees!',
    'A snow angel in progress.',
    'That was a bow, surely.',
    'The ground says hello.',
    'Shake off the crumbs!',
  ],
  terrain: [
    'New ground, new rhythm!',
    'Check those gears.',
    'Fresh tracks ahead.',
    'How is the grip?',
    'Watch your footing!',
    'Time to change steps?',
  ],
  wrong: [
    'Try the matching gear.',
    'Those feet need a shift!',
    'Check the surface label!',
    'Wrong shoes for the party.',
    'Give the other gait a go.',
    'Match the gear to the ground!',
  ],
  finish: [
    'Across the ribbon!',
    'Cocoa all round!',
    'You made the nice list.',
    'Park those paws!',
    'What a final wobble!',
    'Pencils down, feet up!',
  ],
}
export type Cue=keyof typeof lines
export function commentary(name:string){
  const script=new Map<Cue,string>()
  const cues:Cue[]=['start','hit','pass','fall','snow','last','terrain','stretch','finish','lost','wrong','pace']
  for(const key of cues){
    const choices=lines[key]
    script.set(key,`${name}! ${choices[Math.floor(Math.random()*choices.length)]}`)
  }
  let next=0,stopped=false
  async function prime(){
    while(!stopped&&next<cues.length)await prepare(script.get(cues[next++])!)
  }
  void prime()
  void prime()
  return {
    stop(){stopped=true},
    say(key:Cue){
      const text=script.get(key)!
      void speak(text)
      return text
    }
  }
}
