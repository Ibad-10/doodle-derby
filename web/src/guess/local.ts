import { judge } from '../../../shared/guess'
import type { Doodle, Player, Room } from '../../../shared/protocol'
import { stepMs, type FixtureDoodle, type GuessFeedItem } from './types'

// Five possible thoughts per subject. A correct thought is never spoken aloud.
const thoughts: Record<string, string> = {
  sun: 'coin wheel orange moon star', star: 'kite crown leaf sun sparkle',
  'ice cream': 'cone torch carrot cupcake sundae', tree: 'fork cloud broccoli bush forest',
  flower: 'pinwheel sun umbrella rose daisy', house: 'box hat tent shed hut',
  apple: 'ball peach heart pear fruit', banana: 'smile moon canoe lemon fruit',
  fish: 'leaf eye kite shark trout', bird: 'bean cloud duck goose pigeon',
  cat: 'potato bear fox tiger lion', dog: 'toast seal wolf fox coyote',
  snake: 'rope worm straw eel lizard', car: 'brick sofa van bus taxi',
  duck: 'shoe boat goose swan bird', cow: 'box pig goat bull calf',
  pig: 'potato balloon hippo boar hog', sheep: 'cloud popcorn rug goat lamb',
  rabbit: 'potato scissors carrot mouse hare', snail: 'curl bun shell worm slug',
  spider: 'sun button octopus crab bug', crab: 'bowl glasses spider beetle lobster',
  shark: 'triangle boat dolphin whale fish', bee: 'peanut egg fly wasp bug',
  lion: 'sun flower dog cat tiger', owl: 'egg glasses penguin eagle bird',
  bus: 'toast box van truck coach', truck: 'brick train bus van lorry',
  bicycle: 'moon glasses wheels cart scooter', airplane: 'stick cross rocket kite jet',
  train: 'box cake bus truck engine', boat: 'bowl hat whale canoe ship',
  horse: 'chair table dog pony donkey', turtle: 'rock bowl beetle snail tortoise',
  elephant: 'cloud boot mouse rhino mammoth', giraffe: 'ladder crane dinosaur horse zebra',
  octopus: 'balloon mop squid jellyfish spider', camel: 'hill mountain llama donkey horse',
  penguin: 'bean egg seal puffin bird', butterfly: 'bow flower heart bee moth',
}

const levels = ['easy', 'medium', 'hard'] as const

function deck(all: FixtureDoodle[], used: Set<string>) {
  const chosen: FixtureDoodle[] = []
  const pool = [...all]
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[pool[i],pool[j]] = [pool[j],pool[i]]
  }
  for (const level of levels) {
    for (let i=0; i<(level === 'medium' ? 4 : 3); i++) {
      if (used.size === all.length) used.clear()
      const fresh = pool.filter(d => !used.has(d.key) && !chosen.includes(d))
      const different = fresh.filter(d => !chosen.some(c => c.answer === d.answer))
      const d = different.find(d => d.level === level) ?? different[0] ?? fresh[0]
      if (!d) throw Error('Incomplete deck')
      used.add(d.key)
      chosen.push(d)
    }
  }
  return chosen.sort((a,b) => levels.indexOf(a.level)-levels.indexOf(b.level))
}

function player(name: string, seat: number): Player {
  return { id: String(seat), name, bot: seat !== 0, connected: true, drawn: false, ready: true, points: 0 }
}

type Pick = { player: string; text: string; points: number }

/** The local referee publishes the same snapshots as a room, including blank correct guesses. */
export class LocalMatch {
  room: Room
  feed: GuessFeedItem[] = []
  rounds: FixtureDoodle[]
  best = 0
  correct = 0
  private sharp?: { player: string; step: number; time: number }
  private beats = new Map<string, number>()
  private wild?: Pick
  private near = new Map<string, Pick>()
  private streak = 0
  private step = -1
  private event = 0
  private next = Infinity

  constructor(all: FixtureDoodle[], used: Set<string>, five: boolean) {
    this.rounds = deck(all, used)
    this.room = { mode:'guess', code:'', round:1, host:'0', phase:'reveal', phaseEndsAt:null,
      players: (five ? ['You','Zip','Dot','Sprout','Fizz'] : ['You']).map(player) }
    this.start(0, Date.now())
  }

  private start(index: number, now: number) {
    const { strokes } = this.rounds[index]
    this.feed = []
    this.near.clear()
    this.step = -1
    this.event = 0
    this.next = Infinity
    this.room.doodle = { artist:'', index, of:10, strokes, hint:'', startsAt:now, endsAt:now+5*stepMs, solved:[] }
    this.room.phaseEndsAt = this.room.doodle.endsAt
    this.advance(now)
  }

  private thought(d: Doodle, step: number) {
    const { answer } = this.rounds[d.index]
    const letters = answer.replaceAll(' ', '').length
    let clues = Math.min(Math.floor(letters/3), Math.max(0, step-2))
    d.hint = answer.replace(/\S/g, letter => clues-- > 0 ? letter : '_')
    const right = step >= [3,4,5,3,4,5,4,4,5,4][d.index]
    const word = thoughts[answer]?.split(' ')[step]
    d.robot = { right, text: right ? '' : word ? `${word}?` : 'Hmm...' }
  }

  private guess(id: string, text: string, at: number) {
    const d = this.room.doodle!
    if (d.answer || d.solved.includes(id) || at >= d.endsAt || !text) return
    const { answer } = this.rounds[d.index]
    const result = judge(text, answer)
    const right = result === 'right'
    const close = result === 'close'
    const containsAnswer = text.toLowerCase().replace(/[^a-z]/g,'').includes(answer.replaceAll(' ',''))
    this.feed = [...this.feed.slice(-49), { player:id, text:right || containsAnswer ? '' : text, right, close }]
    if (right) {
      const time = at - d.startsAt
      const bonus = !d.robot?.right
      this.room.players[Number(id)].points += 500 - this.step*100 + (bonus ? 50 : 0)
      d.solved.push(id)
      if (bonus) this.beats.set(id, (this.beats.get(id) ?? 0) + 1)
      if (!this.sharp || time < this.sharp.time) this.sharp = { player:id, step:this.step+1, time }
      if (id === '0') {
        this.correct++
        this.best = Math.max(this.best, ++this.streak)
      }
      if (d.solved.length === this.room.players.length) this.reveal(at)
    } else {
      const rank = thoughts[answer]?.split(' ').indexOf(text.toLowerCase()) ?? -1
      const points = close ? 80 : (rank+1)*12
      const pick = { player:id, text, points }
      if (!this.wild || points < this.wild.points) this.wild = pick
      if (points > (this.near.get(id)?.points ?? 0)) this.near.set(id, pick)
    }
  }

  private reveal(at: number) {
    const d = this.room.doodle!
    d.answer = this.rounds[d.index].answer
    d.endsAt = at
    d.closest = [...this.near.values()].filter(p => !d.solved.includes(p.player)).sort((a,b) => b.points-a.points)
    for (const p of d.closest) this.room.players[Number(p.player)].points += p.points
    if (!d.solved.includes('0')) this.streak = 0
    this.next = this.room.phaseEndsAt = at + 4000
  }

  private finish() {
    this.room.phase = 'podium'
    this.room.phaseEndsAt = null
    const [beater] = [...this.beats].sort((a,b) => b[1]-a[1])
    const awards = this.room.awards = [] as NonNullable<Room['awards']>
    if (this.sharp) awards.push({ kind:'sniper', player:this.sharp.player, text:`Sharpest eye on step ${this.sharp.step}` })
    if (beater) awards.push({ kind:'sniper', player:beater[0], text:`Robot beater (${beater[1]})` })
    if (this.wild) awards.push({ kind:'hardest', player:this.wild.player, text:`Wildest guess: "${this.wild.text}"` })
  }

  advance(now: number, input?: { text: string } | { emoji: string }) {
    const d = this.room.doodle!
    if (this.room.phase === 'podium') return
    if (now >= this.next) {
      if (d.index + 1 === d.of) this.finish()
      else this.start(d.index+1, now)
      return
    }
    if (d.answer) return
    const elapsed = now-d.startsAt
    const { answer } = this.rounds[d.index]
    if (this.room.players.length > 1) {
      // Replay crossed events in order even if the tab slept through several steps.
      const words = thoughts[answer]?.split(' ') ?? []
      const events = [
        [1500,1,words[0]], [3100,2,words[2]], [5200,3,null],
        [6100,4,answer.length >= 5 ? answer.slice(0,-1) : words[3]],
        [8400,1+d.index%2,answer], [10900,4,words[4]], [13100,3,null],
        [14600,2-d.index%2,answer], [17400,3,words[3]],
      ] as const
      while (this.event < events.length && events[this.event][0] <= elapsed) {
        const [ms, seat, text] = events[this.event++]
        this.thought(d, this.step = Math.floor(ms/stepMs))
        if (text === null) this.room.players[seat].connected = ms > 10000
        else this.guess(String(seat), text, d.startsAt+ms)
      }
    }
    const step = Math.min(4, Math.floor(elapsed/stepMs))
    if (step !== this.step) this.thought(d, this.step = step)
    if (elapsed >= 5*stepMs) this.reveal(d.endsAt)
    else if (input && 'text' in input) this.guess('0', input.text.trim().slice(0,40), now)
    else if (input) this.feed = [...this.feed.slice(-49), { player:'0', emoji:input.emoji }]
  }
}
