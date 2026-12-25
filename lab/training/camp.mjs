import { camp, smooth } from './replay.mjs'
import { toy } from './toy.mjs'
import { valley } from './valley.mjs'

const $ = id => document.getElementById(id)
const query = new URLSearchParams(location.search)
const room = query.has('room')
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const session = await fetch('../../web/public/fixtures/workshop.json').then(r => r.json())
const play = camp(session)
const wait = Math.max(10, Math.min(90, Number(query.get('wait')) || 25))
const model = toy($('stage'), session.creature.plan)
const ctx = $('snow').getContext('2d')
const sketch = $('sketch'), action = $('action'), guess = $('guess')
sketch.querySelector('img').src = session.creature.doodle
document.body.classList.toggle('room', room)
if (room) {
  const examples = await fetch('../../web/public/fixtures/rivals-lake.json').then(r => r.json())
  const drawing = examples.find(e => e.name === 'Spider')
  guess.querySelector('img').src = drawing.doodle
  guess.querySelectorAll('button').forEach(button => {
    button.onclick = () => {
      for (const b of guess.querySelectorAll('button')) b.setAttribute('aria-pressed', b === button)
      guess.querySelector('p').textContent = button.textContent === drawing.name ? 'You got it!' : 'Try another one!'
    }
  })
}

const title = document.querySelector('h1')
const letters = title.textContent
title.setAttribute('aria-label',letters)
title.replaceChildren(...Array.from(letters,(ch,i) => {
  const letter = document.createElement('i')
  letter.dataset.letter = letter.textContent = ch
  const n = i-(letters.length-1)/2
  letter.style.transform = `translateY(${n*n*.005}em) rotate(${n*1.6+(i%2?2:-2)}deg)`
  return letter
}))

let start, scale, lastStill, raf, round = 0, lastTap = -10
const sounds = ['click','confirmation','bong'].map(name => new Audio(`../../web/public/assets/${name}_001.ogg`))
function sound(i) {
  if ($('sound').getAttribute('aria-pressed') !== 'true') return
  sounds[i].currentTime = 0
  sounds[i].play().catch(() => {})
}
$('sound').onclick = () => {
  const on = $('sound').getAttribute('aria-pressed') === 'true'
  $('sound').setAttribute('aria-pressed',!on)
  if (on) sounds.forEach(s => s.pause())
  else sound(0)
}

function resize() {
  const w = innerWidth, h = innerHeight, dpr = Math.min(2,devicePixelRatio)
  scale = model.resize(w,h,room)
  document.body.style.setProperty('--scale',`${scale}px`)
  document.body.style.setProperty('--floor',`${h*(room?.785:.638)}px`)
  valley($('scenery'),w,h,room)
  $('snow').width = w*dpr
  $('snow').height = h*dpr
  ctx.scale(dpr,dpr)
  lastStill = null
  if (start != null) render()
}

const flakes = Array.from({ length:65 },(_,i) => ({
  x:(i*.61803)%1, y:(i*i*.371)%1, speed:9+i%9*3, r:i%5*.48+1
}))
const heart = new Path2D('M0 10 C-28 -7 -7 -18 0 -7 C8 -18 27 -7 0 10')
function effects(t,state,age,still,zoom) {
  const w = innerWidth, h = innerHeight
  const baseline = h*(room?.785:.638)
  ctx.clearRect(0,0,w,h)
  if (!still && !room && !state.arrived) {
    ctx.fillStyle = '#ffffffad'
    for (const f of flakes) {
      ctx.beginPath()
      ctx.arc(f.x*w+13*Math.sin(t+f.x*45),(f.y*h+t*f.speed)%h,f.r,0,Math.PI*2)
      ctx.fill()
    }
  }
  if (state.impact >= 0 && state.impact < 12 && !still) {
    const a = state.impact/12
    const size = scale*zoom
    ctx.fillStyle = `rgba(255,252,234,${1-a})`
    for (let i=0;i<12;i++) {
      ctx.beginPath()
      ctx.arc(w/2+(.54+(.12+.57*a)*Math.sin(i*4))*size,baseline-a*(.45-a*.33)*(i%5+1)*.41*size,size*(.028+i%3*.014),0,Math.PI*2)
      ctx.fill()
    }
  }
  if (age >= 1.35 || state.leaving || room) return
  const a = still ? .47 : age/1.35
  for (let i=-3;i<=3;i++) {
    if (!i) continue
    ctx.save()
    const spread = .54 + .24*Math.abs(i)
    ctx.translate(w/2+Math.sign(i)*spread*scale*smooth(a*3),baseline+scale*(.15-1.94*a+.235*(Math.abs(i)-2)))
    ctx.rotate(i*.16)
    ctx.scale(scale/152,scale/152)
    ctx.globalAlpha = Math.min(1,4*(1-a))
    ctx.lineWidth = 3.7
    ctx.strokeStyle = '#fff5de'
    ctx.fillStyle = ['#ed284a','#ff7a97','#ffbf22'][(i+round+3)%3]
    ctx.stroke(heart)
    ctx.fill(heart)
    ctx.restore()
  }
}

let beat = ''
function render() {
  cancelAnimationFrame(raf)
  const t = (performance.now()-start)/1000, age = t-lastTap
  const still = reduced.matches
  const state = play(t,wait,still)
  const hatch = still ? Number(t >= 2) : smooth((t-1.16)/.59)
  sketch.hidden = hatch >= 1
  if (!sketch.hidden) sketch.style.scale = `${1-hatch} ${(1-hatch)**2}`
  const cheers = ['Go, go, go!', 'That’s the spirit!', 'Those feet can fly!']
  const text = !state.leaving && age < 1.35 ? cheers[(round-1)%3] : state.line
  if ($('line').textContent !== text) $('line').textContent = text
  const next = state.arrived ? 'start' : state.leaving ? 'walk' : state.crash ? 'oops' : 'camp'
  if (beat !== next) {
    beat = next
    document.body.classList.toggle('leaving',state.leaving)
    document.body.classList.toggle('arrived',!!state.arrived)
    guess.hidden = !room || state.leaving
    action.querySelector('span').textContent = state.arrived ? 'Train again' : 'Cheer!'
    if (round && beat === 'oops') sound(2)
    if (round && beat === 'start') sound(1)
  }
  if (!still || lastStill !== text) {
    const info = model.draw(state, still ? 0 : t, hatch, still ? 0 : Math.max(0,1-age))
    effects(t,state,age,still,info.zoom)
    lastStill = still ? text : null
    if (query.has('check')) $('stage').dataset.cost = `${info.triangles},${info.calls}`
  }
  if (!state.arrived) raf = requestAnimationFrame(render)
}

action.onclick = () => {
  if (beat === 'start') {
    start = performance.now()
    round = 0
    guess.querySelector('p').textContent = ''
    for (const b of guess.querySelectorAll('button')) b.removeAttribute('aria-pressed')
    lastTap = -10
    lastStill = null
    sound(0)
  } else {
    lastTap = (performance.now()-start)/1000
    sound(++round%2 ? 1 : 0)
  }
  render()
}
window.addEventListener('resize',resize)
reduced.addEventListener('change',resize)
await Promise.all([document.fonts.ready,sketch.querySelector('img').decode()])
resize()
start = performance.now()
render()
