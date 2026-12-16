import load from '@mujoco/mujoco'
import wasm from '@mujoco/mujoco/mujoco.wasm?url'

export const title = 'Doodle Derby'
export const api = import.meta.env.VITE_API_URL?.replace(/\/$/, '')
export const physics = load({ locateFile: () => wasm })
export type Course = { id: string; text: string; track: [string, number][] }
export type Creature = {
  roasts?: string[]
  heard?: string[]
  call?: Voice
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
  if (res.status === 429) {
    const text = await res.text()
    let message = text
    try {
      const data = JSON.parse(text)
      message = data.detail || data.message || data.error || text
    } catch {
      /* Some servers use plain text. */
    }
    throw new RateLimit(String(message || 'Please wait a little before trying again.').slice(0, 400))
  }
  if (!res.ok) throw Error(String(res.status))
  return res.json()
}
export const fixtures = (id: string) =>
  request<Creature[]>(`/fixtures/rivals-${id === 'ridge' ? 'ridge' : 'lake'}.json`)
let muted = false,
  voice = 0
let audio: AudioContext | undefined
let music: GainNode | undefined
function duck(talking: boolean) {
  if (audio && music) music.gain.setTargetAtTime(talking ? 0.12 : 1, audio.currentTime, 0.08)
}
export function carol() {
  if (!audio) return
  const ctx = audio,
    bus = ctx.createGain()
  music = bus
  bus.connect(ctx.destination)
  let beat = 0
  const timer = setInterval(() => {
    if (muted || document.hidden) return
    const note = [523, 659, 784, 0, 880, 784, 659, 0, 587, 698, 880, 0, 784, 659, 587, 0][beat++ % 16]
    if (!note) return
    const tone = ctx.createOscillator(),
      envelope = ctx.createGain()
    tone.frequency.value = note
    const t = ctx.currentTime
    envelope.gain.setValueAtTime(0.013, t)
    envelope.gain.exponentialRampToValueAtTime(0.0001, t + 0.4)
    tone.connect(envelope).connect(bus)
    tone.start()
    tone.stop(t + 0.4)
  }, 325)
  return () => {
    clearInterval(timer)
    bus.disconnect()
    if (bus === music) music = undefined
  }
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
  } else void audio?.resume()
}
export function silence() {
  voice++
  narrator = undefined
  duck(false)
  playing.forEach((a) => a.pause())
  playing.clear()
}
async function play(source: string | Blob, spoken = false, rate = 1, volume = 1) {
  if (muted) return
  const url = typeof source === 'string' ? source : URL.createObjectURL(source)
  const a = new Audio(url)
  a.volume = volume
  a.preservesPitch = rate === 1
  a.playbackRate = rate
  if (spoken) {
    narrator?.pause()
    narrator = a
    duck(true)
  }
  playing.add(a)
  const complete = () => {
    playing.delete(a)
    if (narrator === a) {
      narrator = undefined
      duck(false)
    }
    a.onended = a.onpause = a.onerror = null
    if (typeof source !== 'string') URL.revokeObjectURL(url)
  }
  a.onended = a.onpause = a.onerror = complete
  await a.play().catch(complete)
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
  if (!api || !id || id === 'demo') return call
  if (cpu) {
    id = id.toLowerCase()
    if (!['camel', 'penguin', 'spider', 'snake'].includes(id)) return call
    if (rivals.has(id)) return rivals.get(id)!
    rivals.set(id, call)
  }
  const endpoint = api + '/sound' + (cpu ? '/' + id : '')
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
let backoff = 0
async function renderSpeech(text: string) {
  try {
    const res = await fetch(`${api}/speak`, {
      method: 'POST',
      body: JSON.stringify({ text }),
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(12000),
    })
    if (res.status === 429) backoff = Date.now() + 60000
    if (res.ok) return await res.blob()
  } catch {
    /* Captions are always available. */
  }
}
function prepare(text: string) {
  if (!api || muted || Date.now() < backoff) return
  if (!clips.has(text)) {
    if (clips.size >= 48) clips.delete(clips.keys().next().value!)
    clips.set(text, renderSpeech(text))
  }
  return clips.get(text)
}
export async function speak(text: string) {
  const token = ++voice
  const clip = await prepare(text)
  if (clip && token === voice && !muted) await play(clip, true)
}
const lines = {
  won: ['First place! Art teachers everywhere are furious.', 'Ugly, but quick!'],
  snow: ['Direct hit! Free ice cream!', 'Snow delivery, signed for!'],
  last: ['Last! To be fair, it was drawn that way.', 'The snowman is judging you, and he has no legs.'],
  stretch: ['Last stretch! The cocoa is getting cold!', 'Sprint! The ribbon is right there!'],
  pace: [
    'Which class are you in? Asking for your art teacher.',
    'Need a drawing teacher? Call me after the race.',
    'Somewhere, a real {guess} is calling its lawyer.',
    'Drawn with confidence. Not accuracy, but confidence.',
  ],
  hit: [
    'That bauble had better outlines than you.',
    'Bonk! That is one way to fix the proportions.',
    'Even the snowball is better drawn.',
  ],
  start: ['Is that a {guess}? I beg to disagree.', 'Our judges were told it is a {guess}. They want proof.'],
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
    'Down it goes! Blame the artist.',
    'The legs were only ever a suggestion.',
    'Have you tried an eraser?',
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
  finish: ['A {guess}, allegedly, has finished!'],
}
export type Cue = keyof typeof lines
function deck(name: string) {
  const script = new Map<Cue, string[]>()
  for (const key of Object.keys(lines) as Cue[]) {
    const choices = lines[key].map((text) => text.replaceAll('{guess}', () => name))
    for (let i = choices.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[choices[i], choices[j]] = [choices[j], choices[i]]
    }
    script.set(key, choices)
  }
  return script
}
export function warmSpeech(name: string) {
  const script = deck(name)
  const cues: Cue[] = [
    'start',
    'hit',
    'pass',
    'fall',
    'snow',
    'last',
    'terrain',
    'stretch',
    'finish',
    'won',
    'lost',
    'wrong',
    'pace',
  ]
  const queue = cues.flatMap((key) => script.get(key)!.slice(0, key === 'start' ? 2 : 1))
  let next = 0,
    stopped = false
  async function prime() {
    while (!stopped && next < queue.length) await prepare(queue[next++])
  }
  void prime()
  void prime()
  return () => {
    stopped = true
  }
}
export function commentary(c: Creature) {
  const script = deck(c.name)
  const original = [...new Set(c.roasts ?? [])].filter((text) => !c.heard?.includes(text))
  const stop = warmSpeech(c.name)
  for (const text of original.slice(0, 2)) void prepare(text)
  return {
    stop,
    say(key: Cue) {
      const text =
        (key === 'pace'
          ? original.shift()
          : key === 'fall' && original.length > 1
            ? original.pop()
            : undefined) ??
        script.get(key)?.shift() ??
        script.get('pace')?.shift()
      if (!text) return
      void speak(text)
      return text
    },
  }
}
