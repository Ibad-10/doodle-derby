import script from './lines.json'
export const title = 'Doodle Derby'
export const api = import.meta.env.VITE_API_URL?.replace(/\/$/, '')
export type Course = { id: string; text: string; texts?: string[]; hint?: string; track: [string, number][]; day?: number } // day: this is the race of that day, see today()
export type Creature = {
  roasts?: string[]
  heard?: string[]
  call?: Voice
  id: string
  name: string
  colors: string[]
  doodle: string
  cutout?:string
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
  if (res.status === 429) {
    const text = await res.text()
    let message = text
    try {
      const data = JSON.parse(text)
      message = data.detail || data.message || data.error || text
    } catch {
      /* Some servers use plain text. */
    }
    const plain=typeof message==='string'&&message.length<=200&&message.trim().split(/\s+/).length>=3&&!/[<>{}]/.test(message)
    throw new RateLimit(plain?message:'The workshop is busy. Try again in a minute or use the recorded session.')
  }
  if (!res.ok) throw Error(String(res.status))
  return res.json()
}
export const fixtures = (id: string) =>
  request<Creature[]>(
    `/fixtures/rivals-${['lake', 'ridge', 'peak', 'village', 'garden', 'party'].includes(id) ? id : 'lake'}.json`,
  )
let muted = false,
  voice = 0
let audio: AudioContext | undefined
let music: GainNode | undefined
let stageQuiet=false
export function hushMusic(quiet:boolean){
  stageQuiet=quiet
  duck(!!narrator)
}
function duck(talking: boolean) {
  if (audio && music) music.gain.setTargetAtTime(stageQuiet?.035:talking||announcement ? 0.12 : 1, audio.currentTime, 0.08)
}
const buffers = new Map<string, Promise<AudioBuffer>>()
let loop: { node: AudioBufferSourceNode; gain: GainNode; name: string } | undefined
let selection = 0
export function soundtrack(page: string) {
  const name = page === 'race' ? 'race' : 'title'
  const token = ++selection
  async function start() {
    if (muted || !window.AudioContext || document.hidden) return
    const ctx = (audio ??= new AudioContext())
    if (ctx.state === 'suspended') await ctx.resume()
    if (token !== selection || loop?.name === name) return
    if (!music) {
      music = ctx.createGain()
      music.connect(ctx.destination)
      duck(!!narrator)
    }
    if (!buffers.has(name))
      buffers.set(
        name,
        fetch(`/assets/music/${name}.mp3`)
          .then((r) => r.arrayBuffer())
          .then((b) => ctx.decodeAudioData(b)),
      )
    const buffer = await buffers.get(name)!
    if (token !== selection || loop?.name === name || muted) return
    const node = ctx.createBufferSource(),
      gain = ctx.createGain(),
      t = ctx.currentTime
    node.buffer = buffer
    node.loop = true
    node.connect(gain).connect(music)
    gain.gain.setValueAtTime(0, t)
    gain.gain.linearRampToValueAtTime(name==='race'?.15:.2, t + 1)
    if (loop) {
      loop.gain.gain.cancelScheduledValues(t)
      loop.gain.gain.setValueAtTime(loop.gain.gain.value, t)
      loop.gain.gain.linearRampToValueAtTime(0, t + 1)
      loop.node.stop(t + 1)
    }
    node.start()
    loop = { name, node, gain }
  }
  const unlock = () => {
    void start().catch(() => buffers.delete(name))
  }
  const visible = () => {
    if (document.hidden) void audio?.suspend()
    else if (audio) unlock()
  }
  if (audio) unlock()
  window.addEventListener('pointerdown', unlock, { once: true })
  window.addEventListener('keydown', unlock, { once: true })
  document.addEventListener('visibilitychange', visible)
  return () => {
    selection++
    window.removeEventListener('pointerdown', unlock)
    window.removeEventListener('keydown', unlock)
    document.removeEventListener('visibilitychange', visible)
  }
}
export const countdownClips=['go','one','two','three','bell'] as const
const clockClips=['thirty','ten','tick','time'] as const
type Clip=typeof countdownClips[number]|typeof clockClips[number]
const decoded=new Map<Clip,AudioBuffer>()
let announcement:AudioBufferSourceNode|undefined
const localSounds=new Set<AudioBufferSourceNode>()
export async function loadClips(kind:'race'|'draw'){
  if(!window.AudioContext)return
  const ctx=(audio??=new AudioContext())
  await Promise.all((kind==='race'?countdownClips:clockClips).map(async name=>{
    if(decoded.has(name))return
    try{
      const response=await fetch(`/assets/voice/${name}.mp3`,{signal:AbortSignal.timeout(3000)})
      if(response.ok)decoded.set(name,await ctx.decodeAudioData(await response.arrayBuffer()))
    }catch{ /* The visible timer still works offline. */ }
  }))
}
export function cue(name:Clip){
  const buffer=decoded.get(name)
  if(!buffer||muted||!audio||document.hidden)return
  const source=audio.createBufferSource(),gain=audio.createGain()
  source.buffer=buffer
  gain.gain.value=name==='tick'?.22:name==='bell'?.35:.85
  if(name!=='tick'&&name!=='bell'){
    cancelSpeech()
    announcement?.stop()
    announcement=source
    duck(true)
  }
  source.connect(gain).connect(audio.destination)
  localSounds.add(source)
  source.onended=()=>{
    localSounds.delete(source)
    if(announcement===source){announcement=undefined;duck(!!narrator)}
  }
  source.start()
}
export function stopCues(){
  for(const node of localSounds)node.stop()
  localSounds.clear()
  announcement=undefined
  duck(!!narrator)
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
  if(crowd){
    localSounds.add(source)
    source.onended=()=>localSounds.delete(source)
  }
  source.start()
}
const playing = new Set<HTMLAudioElement>()
let narrator: HTMLAudioElement | undefined
let loadingVoice=false,quietUntil=0,caption=''
const changes=new Set<()=>void>()
export const spokenLine=()=>caption
export function watchSpeech(notify:()=>void){
  changes.add(notify)
  return ()=>{changes.delete(notify)}
}
function showCaption(text:string){
  caption=text
  changes.forEach(notify=>notify())
}
export function cancelSpeech(){
  voice++
  loadingVoice=false
  narrator?.pause()
  narrator=undefined
  quietUntil=0
  showCaption('')
  duck(false)
}
const muteChanges = new Set<() => void>()
export const isMuted = () => muted
export function watchMute(notify: () => void) {
  muteChanges.add(notify)
  return () => { muteChanges.delete(notify) }
}
export function mute(value: boolean) {
  muted = value
  muteChanges.forEach((notify) => notify())
  if (value) {
    silence()
    void audio?.suspend()
  } else void audio?.resume()
}
export function silence() {
  cancelSpeech()
  stopCues()
  playing.forEach((a) => a.pause())
  playing.clear()
}
async function play(source: string | Blob, spoken:string|false = false, rate = 1, volume = 1,limit?:number) {
  if (muted) return
  const url = typeof source === 'string' ? source : URL.createObjectURL(source)
  const a = new Audio(url)
  a.volume = volume
  a.preservesPitch = rate === 1
  a.playbackRate = rate
  if (spoken) {
    narrator = a
    a.onplaying=()=>{if(narrator===a)showCaption(spoken)}
    duck(true)
  }
  playing.add(a)
  let resolve!:()=>void
  const ended=new Promise<void>(done=>{resolve=done})
  const timer=limit?setTimeout(()=>a.pause(),limit):undefined
  const complete = () => {
    clearTimeout(timer)
    resolve()
    playing.delete(a)
    if (narrator === a) {
      narrator = undefined
      quietUntil=Date.now()+2500
      showCaption('')
      duck(false)
    }
    a.onended = a.onpause = a.onerror = a.onplaying = null
    if (typeof source !== 'string') URL.revokeObjectURL(url)
  }
  a.onended = a.onpause = a.onerror = complete
  await a.play().catch(complete)
  return ended
}
export function narrating(){return !!(loadingVoice||narrator||caption)}
export async function solo(call?:Voice){
  if(muted)return
  const clip=call?.recorded??call?.generated
  if(clip)await play(clip,false,1,.93,call?.recorded?10000:3000)
  else await play('/assets/bong_001.ogg',false,1,.5,1500)
}
/** Every animal of the podium makes its noise, one after the other. `light` gets the place that is singing. */
export async function roll(calls: (Voice | undefined)[], light: (rank: number) => void, ranks: number[], stopped: () => boolean) {
  const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
  hushMusic(true)
  for (const rank of ranks) {
    if (stopped()) return
    light(rank)
    const start = performance.now()
    await solo(calls[rank])
    if (stopped()) return
    await delay(Math.max(0, 620 - (performance.now() - start)))
    if (stopped()) return
    light(-1)
    await delay(500)
  }
  if (!stopped()) hushMusic(false)
}
/** One of the recorded jokes of Guess the Doodle. An important one cuts off the one before. */
export function heckle(name: string, text: string, now = false) {
  if (muted || document.hidden) return
  if (now) cancelSpeech()
  else if (narrator || loadingVoice) return
  void play(`/assets/voice/roast/${name}.mp3`, text)
}
export const sound = (name: string) => play(`/assets/${name}_001.ogg`)
export type Voice = { generated?: Blob; recorded?: Blob; last?: number }
export function callOut(call?: Voice, rival = false, force = false, distance = 0) {
  const clip = call?.recorded ?? call?.generated
  if (!call || !clip || muted || document.hidden) return
  const now = performance.now()
  if (!force && now - (call.last ?? -Infinity) < (rival ? 2400 : 650)) return
  call.last = now
  void play(clip, false, 0.92 + Math.random() * 0.16, rival ? 0.22 / (1 + distance * 0.28) : 0.63)
}
type Impact = 'bauble' | 'snowball' | 'cane' | 'fall' | 'up' | 'gear' | 'land' | 'pass' | 'drum'
const variations = new Map<Impact, number>()
export function impact(kind: Impact, volume = 1) {
  if (muted || !audio || document.hidden || volume < 0.025) return
  const ctx = audio,
    t = ctx.currentTime
  const variation = ((variations.get(kind) ?? 0) + 1 + Math.floor(Math.random() * 2)) % 3
  variations.set(kind, variation)
  const pitch = [0.85, 1, 1.15][variation] * (0.96 + Math.random() * 0.08)
  function ping(
    hz: number,
    end: number,
    length: number,
    level: number,
    delay = 0,
    wave: OscillatorType = 'sine',
  ) {
    const tone = ctx.createOscillator(),
      env = ctx.createGain(),
      at = t + delay
    tone.type = wave
    tone.frequency.setValueAtTime(hz * pitch, at)
    tone.frequency.exponentialRampToValueAtTime(end * pitch, at + length)
    env.gain.setValueAtTime(0, at)
    env.gain.linearRampToValueAtTime(level * volume, at + 0.005)
    env.gain.exponentialRampToValueAtTime(0.0001, at + length)
    tone.connect(env).connect(ctx.destination)
    tone.start(at)
    tone.stop(at + length)
  }
  if (kind === 'bauble') {
    ping(160, 48, 0.29, 0.25)
    ping(1100, 1060, 0.74, 0.085)
    ping(1640, 1630, 0.4, 0.04)
  }
  if (kind === 'fall') {
    ping(1450, 190, 0.41, 0.12)
    ping(112, 48, 0.22, 0.24, 0.32)
  }
  if (kind === 'cane') {
    ping(510, 160, 0.11, 0.23, 0, 'triangle')
    ping(230, 115, 0.14, 0.18, 0.03)
  }
  if (kind === 'snowball')
    for (let i = 0; i < 9; i++) ping(280 + Math.random() * 400, 65, 0.13, 0.06, i * 0.012, 'triangle')
  if (kind === 'up') {
    ping(164, 760, 0.31, 0.14)
    ping(370, 170, 0.13, 0.09, 0.18)
  }
  if (kind === 'land') ping(136, 38, 0.16, 0.16)
  if (kind === 'gear') for (let i = 0; i < 4; i++) ping(920 + i * 150, 340, 0.05, 0.045, i * 0.028, 'square')
  if (kind === 'drum')
    for (let i = 0; i < 12; i++) ping(220, 64, 0.12, 0.065 + 0.01 * i, i * 0.055, 'triangle')
  if (kind === 'pass') {
    const src = ctx.createBufferSource(),
      env = ctx.createGain(),
      filter = ctx.createBiquadFilter()
    src.buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 0.38), ctx.sampleRate)
    const noise = src.buffer.getChannelData(0)
    for (let i = 0; i < noise.length; i++)
      noise[i] = (Math.random() * 2 - 1) * Math.sin((Math.PI * i) / noise.length)
    filter.type = 'bandpass'
    filter.frequency.setValueAtTime(1600 * pitch, t)
    filter.frequency.exponentialRampToValueAtTime(180, t + 0.38)
    env.gain.value = volume * 0.3
    src.connect(filter).connect(env).connect(ctx.destination)
    src.start()
  }
}
const rivals = new Map<string, Voice>()
export function voiceFor(id: string, cpu = false) {
  const call: Voice = {}
  if (!id || id === 'demo' || (!cpu && !api)) return call
  if (cpu) {
    id = id.toLowerCase()
    if (!['camel', 'penguin', 'spider', 'snake'].includes(id)) return call
    if (rivals.has(id)) return rivals.get(id)!
    rivals.set(id, call)
  }
  const endpoint = cpu ? `/assets/voice/calls/${id}.mp3` : api + '/sound'
  const options = cpu
    ? {}
    : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id }) }
  void fetch(endpoint, { ...options, signal: AbortSignal.timeout(30000) })
    .then(async (r) => {
      if (r.status === 200) call.generated = await r.blob()
      else if (cpu) rivals.delete(id)
    })
    .catch(() => {
      if (cpu) rivals.delete(id)
    })
  return call
}
const clips = new Map<string, Promise<Blob | undefined>>()
let nextSpeech=0,rendering=false
type Mood = 'start' | 'roast' | 'hit' | 'fall' | 'win' | 'last' | 'stretch' | 'coach'
const moods: Record<Cue, Mood> = {
  start: 'start',
  won: 'win',
  finish: 'win',
  hit: 'hit',
  snow: 'hit',
  fall: 'fall',
  last: 'last',
  lost: 'last',
  stretch: 'stretch',
  pass: 'stretch',
  wrong: 'coach',
  terrain: 'coach',
  pace: 'roast',
}
async function renderSpeech(text: string, mood: Mood, id: string) {
  try {
    const res = await fetch(`${api}/speak`, {
      method: 'POST',
      body: JSON.stringify({ text, mood, id }),
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(12000),
    })
    if (res.ok) return await res.blob()
    if (res.status === 403) return // only this line was refused, so later lines may still be voiced
  } catch {
    /* Captions are always available. */
  } finally {
    rendering=false
  }
  nextSpeech=Infinity
}
function prepare(text: string, mood: Mood, id: string) {
  if(!api||muted||document.hidden||announcement)return
  if(clips.has(text))return clips.get(text)
  if(rendering||Date.now()<nextSpeech)return
  rendering=true
  nextSpeech=Date.now()+5000
  if(clips.size>=48)clips.delete(clips.keys().next().value!)
  const result=renderSpeech(text,mood,id)
  clips.set(text,result)
  return result
}
/** id: the creature this line is about. The server checks that the line was written for it. */
export function speak(text:string,mood:Mood,id:string,finish=false){
  if(document.hidden||announcement)return false
  if(!finish&&(loadingVoice||narrator||Date.now()<quietUntil))return false
  if(finish)cancelSpeech()
  const fallback=()=>{
    showCaption(text)
    const token=++voice
    quietUntil=Date.now()+2500
    setTimeout(()=>{if(token===voice)showCaption('')},2500)
  }
  if(!api||muted||nextSpeech===Infinity&&!clips.has(text)){
    fallback()
    return true
  }
  const request=prepare(text,mood,id)
  if(!request){
    if(finish)fallback()
    return finish
  }
  const token = ++voice
  loadingVoice=true
  void request.then(clip=>{
    if(token!==voice)return
    loadingVoice=false
    if(!clip||muted)fallback()
    else void play(clip,text)
  })
  return true
}
// Shared with server/app.py: /speak only voices these lines and what the coach wrote for this creature.
const lines = script.race
export type Cue = keyof typeof lines
export function podiumLine(f: Finish, name: string) {
  const { closed, first, second, third, fourth } = script.podium
  return (f.dnf ? closed : [first, second, third, fourth][f.place - 1] ?? closed)[0].replaceAll('{guess}', () => name)
}
/** Tell the server a race began, so it can check the finish time against its own clock. */
export function startClock(id: string) {
  if (!api || !/^[0-9a-f]{32}$/.test(id)) return
  void fetch(`${api}/races`, {
    method: 'POST',
    body: JSON.stringify({ id }),
    headers: { 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(12000),
  }).catch(() => {}) // without it the race still runs, only the leaderboard is skipped
}
function deck(name: string) {
  const cards = new Map<Cue, string[]>()
  for (const key of Object.keys(lines) as Cue[]) {
    const choices = lines[key].map((text) => text.replaceAll('{guess}', () => name))
    for (let i = choices.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[choices[i], choices[j]] = [choices[j], choices[i]]
    }
    cards.set(key, choices)
  }
  return cards
}
export function commentary(c: Creature) {
  const cards = deck(c.name)
  const original = [...new Set(c.roasts ?? [])].filter((text) => !c.heard?.includes(text))
  const custom = new Set(original)
  const heard=new Set<string>()
  let nextFall=0
  return {
    stop:silence,
    say(key: Cue) {
      if(key==='fall'&&Date.now()<nextFall)return
      const fresh=(line:string)=>!heard.has(line)
      const text=((key==='pace'||key==='fall')?original.find(fresh):undefined)
        ??cards.get(key)?.find(fresh)??cards.get('pace')?.find(fresh)
      if(!text||!speak(text,custom.has(text)?'roast':moods[key],c.id,key==='won'||key==='finish'))return
      heard.add(text)
      if(key==='fall')nextFall=Date.now()+8000
      return text
    },
  }
}
