import load from '@mujoco/mujoco'
import wasm from '@mujoco/mujoco/mujoco.wasm?url'

export const title = 'Doodle Derby'
export const api = import.meta.env.VITE_API_URL?.replace(/\/$/, '')
export const physics = load({ locateFile: () => wasm })
export type Course = { id: string; text: string; track: [string, number][] }
export type Creature = {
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
  place: number
  time: number
  falls: number
  splits: { world: string; seconds: number; gear: number }[]
  order: number[]
}
export const ordinal = ['1st', '2nd', '3rd', '4th']
export async function request<T>(path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  const timeout = AbortSignal.timeout(6000)
  const res = await fetch(path, {
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    ...(body
      ? { method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' } }
      : {}),
  })
  if (!res.ok) throw Error(String(res.status))
  return res.json()
}
export const fixtures = (id: string) =>
  request<Creature[]>(`/fixtures/rivals-${id === 'ridge' ? 'ridge' : 'lake'}.json`)
let muted = false,
  voice = 0,
  lastVoice = -Infinity
let audio: AudioContext | undefined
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
  }
}
export function silence() {
  voice++
  narrator = undefined
  playing.forEach((a) => a.pause())
  playing.clear()
}
async function play(url: string, spoken = false) {
  if (muted) return
  const a = new Audio(url)
  if (spoken) {
    narrator?.pause()
    narrator = a
  }
  playing.add(a)
  const complete = () => {
    playing.delete(a)
    if (narrator === a) narrator = undefined
    if (spoken) URL.revokeObjectURL(url)
  }
  a.onended = a.onpause = a.onerror = complete
  await a.play().catch(complete)
}
export const sound = (name: string) => play(`/assets/${name}_001.ogg`)
export async function speak(text: string) {
  if (!api || muted || performance.now() - lastVoice < 5000) return
  lastVoice = performance.now()
  const token = ++voice
  try {
    const res = await fetch(`${api}/speak`, {
      method: 'POST',
      body: JSON.stringify({ text }),
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(4500),
    })
    if (!res.ok) return
    const url = URL.createObjectURL(await res.blob())
    if (token === voice && !muted) await play(url, true)
    else URL.revokeObjectURL(url)
  } catch {
    /* Captions are always available. */
  }
}
const lines = {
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
const starts = new Map<string, number>()
export function comment(event: keyof typeof lines) {
  const i = ((starts.get(event) ?? Math.floor(Math.random() * 6)) + 1) % 6
  starts.set(event, i)
  const text = lines[event][i]
  speak(text)
  return text
}
