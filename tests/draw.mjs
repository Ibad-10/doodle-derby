// From the repo root: node tests/draw.mjs. Everything, including the game, stays local.
import assert from 'node:assert/strict'
import { mkdir, readFile } from 'node:fs/promises'
import { extname, resolve } from 'node:path'
import { chromium } from '../web/node_modules/playwright/index.mjs'
import { build } from '../web/node_modules/vite/dist/node/index.js'

const sizes = [[360,640], [390,844], [844,390], [768,1024], [1280,720], [1717,1317]]
const root = resolve('web'), shots = resolve('agents/paper/shots')
const capture = process.argv.includes('--shots')
if (capture) await mkdir(shots, { recursive: true })
const courses = JSON.parse(await readFile(`${root}/public/fixtures/riddles.json`))
// Mount the public components to inspect the actual callback, not React internals.
const entry = `
  import { createElement as h } from 'react'
  import { createRoot } from 'react-dom/client'
  import { flushSync } from 'react-dom'
  import { Valley } from './src/Valley'
  import { Draw, Riddle } from './src/Draw'
  import './src/style.css'
  import './src/physical.css'
  import './src/responsive.css'
  import './src/party/party.css'
  import './src/stage/stage.css'
  const root = createRoot(document.querySelector('#root'))
  let key = 0
  window.mount = (course, mode, time) => {
    window.art = []; window.first = 0; window.offset = 0
    const clock = time && { end: time, now: () => window.offset, first: () => window.first++,
      faces: h('div',{className:'faces tiny'},Array.from({length:5},(_,i)=>h('div',{key:i},h('span',{className:'bean'},h('i'))))) }
    flushSync(()=>root.render(h('div',{className:'stage page-'+(clock?'party':mode),key:++key},h(Valley),
      h('button',{className:'home-button','aria-label':'Home'},h('img',{src:'/favicon.svg',alt:''})),
      h('button',{className:'audio','aria-label':'Mute'},h('svg',{viewBox:'0 0 28 28',width:29,height:29},
        h('path',{d:'M3 11h4l7-6v18l-7-6H3Z M18 10q4 4 0 8M22 6q8 8 0 16',stroke:'currentColor',strokeWidth:2.5,fill:'none'}))),
      mode==='riddle' ? h(Riddle,{course,shuffle:what=>window.shuffle=what,go:()=>window.mount(course,'draw')})
        : h(Draw,{course,clock,done:a=>window.art.push(a)}))))
  }
`
const input = resolve(root, 'paper-check.js').replaceAll('\\','/')
const { output } = await build({
  root, envDir:false, configFile:false, logLevel:'error',
  define:{ 'import.meta.env.VITE_API_URL':'""' },
  plugins:[{ name:'paper-check', resolveId:id=>id===input ? input : null, load:id=>id===input ? entry : null }],
  build:{ write:false, rolldownOptions:{ input:[input, resolve(root,'index.html')] } },
})
const files = new Map(output.map(f=>['/'+f.fileName,f.code ?? f.source]))
files.set('/party.html',files.get('/index.html'))
const check = output.find(f=>f.isEntry && f.name==='paper-check')
const css = new Set()
function styles(chunk) {
  for (const path of chunk.imports) styles(output.find(f=>f.fileName===path))
  for (const file of chunk.viteMetadata.importedCss) css.add(file)
}
styles(check)
const links = [...css].map(path=>`<link rel="stylesheet" href="/${path}">`).join('')
files.set('/check.html',`<meta name="viewport" content="width=device-width,initial-scale=1">${links}<body style="margin:0"><div id="root"></div><script type="module" src="/${check.fileName}"></script>`)
const types = {'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json',
  '.svg':'image/svg+xml','.webp':'image/webp','.ttf':'font/ttf','.mp3':'audio/mpeg','.ogg':'audio/ogg','.wasm':'application/wasm'}
const browser = await chromium.launch({args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--enable-unsafe-swiftshader']})
try {
  const page = await browser.newPage({ hasTouch:true, isMobile:true, reducedMotion:'reduce' })
  const session = await page.context().newCDPSession(page)
  const errors = []
  page.on('pageerror',e=>{ console.error(e.message); errors.push(e.message) })
  page.setDefaultTimeout(6000)
  await page.route('**/*',async route=>{
    const {origin,pathname} = new URL(route.request().url())
    if (origin!=='http://localhost') return route.abort()
    const body = files.get(pathname) ?? await readFile(`${root}/public${pathname}`).catch(()=>null)
    if (!body) return route.abort()
    return route.fulfill({body:Buffer.from(body),contentType:types[extname(pathname)]})
  })
  await page.goto('http://localhost/check.html')
  await page.waitForFunction(()=>window.mount)
  const pen = page.locator('.board-sheet canvas[data-tool]')
  const paper = page.locator('.board-sheet')
  const button = name=>page.getByRole('button',{name,exact:true})
  const tap = name=>button(name).click()
  const resize = (width,height)=>page.setViewportSize({width,height})
  const settle = ()=>page.evaluate(async()=>{
    await document.fonts.ready
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())))
  })
  async function mount(course,mode='draw',time) {
    await page.evaluate(args=>window.mount(...args),[course,mode,time])
    await (mode==='draw' ? pen : button('Start drawing')).waitFor()
    await settle()
  }
  const shot = name=>page.screenshot({path:`${shots}/after-${name}.png`})
  const touch = (type,...points)=>session.send('Input.dispatchTouchEvent',{type,
    touchPoints:points.map(([x,y,r=2],i)=>({x,y,radiusX:r,radiusY:r,id:i+1}))})
  async function stroke(start,...rest) {
    await touch('touchStart',start)
    for (const next of rest) await touch('touchMove',next)
    await touch('touchEnd')
  }
  const image = ()=>pen.evaluate(el=>el.toDataURL())
  const pixel = (x,y)=>pen.evaluate((el,[x,y])=>Array.from(el.getContext('2d').getImageData(x,y,1,1).data),[x,y])
  const white = [255,255,255,255]
  const art = async()=>{
    await tap('Done')
    await page.waitForFunction(()=>window.art.length===1)
    return page.evaluate(()=>JSON.parse(JSON.stringify(window.art[0])))
  }
  // The same logical pen path, second colour and rectangle as the original board.
  async function parity() {
    await mount(courses[0])
    const style = await page.addStyleTag({content:'.board-sheet{width:256px!important;height:256px!important;justify-self:center;align-self:center}'})
    await settle()
    const b = await pen.boundingBox()
    assert.equal(b.width,256)
    const point = (x,y)=>[b.x+x/2,b.y+y/2]
    await stroke(point(120,220),point(162,125),point(260,175),point(374,115))
    await tap('Green')
    await page.keyboard.press('r')
    await stroke(point(180,280),point(350,380))
    const result = await art()
    await style.evaluate(el=>el.remove())
    const path = resolve('agents/paper/original-art.json')
    assert.deepEqual(result,JSON.parse(await readFile(path)),'Art changed for the same touches')
  }
  async function targets(container,minimum) {
    const failures = await container.locator('button:visible,input:visible').evaluateAll((els,min)=>els.flatMap(el=>{
      const b = el.getBoundingClientRect(), hit = document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)
      return b.width>=min && b.height>=min && b.left>=0 && b.top>=0 && b.right<=innerWidth+.1 &&
        b.bottom<=innerHeight+.1 && el.contains(hit) ? [] : [el.ariaLabel || el.innerText]
    }),minimum)
    assert.deepEqual(failures,[],'too small, clipped or covered')
    const tiny = await container.locator('*:visible').evaluateAll(els=>els.filter(el=>
      [...el.childNodes].some(n=>n.nodeType===3 && n.textContent.trim()) &&
      parseFloat(getComputedStyle(el).fontSize)<14).map(el=>el.textContent))
    assert.deepEqual(tiny,[],'small labels')
  }
  async function tools(room) {
    for (const name of ['Pen','Eraser','Fill','Undo','More','Done','Ink','Red','Gold','Green','Blue','Orange'])
      assert(await button(name).isVisible(),name)
    await targets(page.locator('.board'),48)
    assert.equal(await button('Add 30 seconds').count(),room ? 0 : 1)
    await tap('More')
    const drawer = page.getByRole('dialog')
    await targets(drawer,44)
    for (const name of ['Line','Circle','Rectangle','Mirror','Clear','Redo','Surprise me','Ideas',
      'Pink','Purple','Sky','Teal','Lime','Brown','Peach','Lilac','Mint','Lemon','Grey','Black',
      'Size 1','Size 2','Size 3','Size 4','Size 5']) assert(await button(name).isVisible(),name)
    assert(await page.getByLabel('Any colour').isVisible())
    await tap('Ideas')
    await targets(drawer,44)
    for (const name of ['Camel','Penguin','Car','Snake','Spider','Dinosaur']) assert(await button(name).isVisible(),name)
    await tap('Penguin')
    assert(!await drawer.isVisible())
    await tap('More')
    await tap('Ideas')
    await tap('Penguin')
  }
  async function checkPaper(width,height) {
    const b = await paper.boundingBox()
    if (height>width) assert(b.width>=width-1 && b.height>=height*.6,'portrait paper')
    else assert(b.height>=height-1 && b.width>=width*.55,'landscape paper')
    const canvas = await pen.boundingBox()
    assert(canvas.width>=b.width-.5 && canvas.height>=b.height-.5,'paper must all take ink')
    return `${Math.round(b.width)}x${Math.round(b.height)}`
  }
  async function gestures(width,height) {
    const b = await paper.boundingBox()
    const x=b.x+b.width/2,y=b.y+b.height/2
    const start=[x-38,y], end=[x+38,y]
    const clean = await image()
    await touch('touchStart',start,end)
    await touch('touchMove',[x-76,y],[x+76,y])
    await touch('touchEnd')
    const zoom = await pen.boundingBox()
    assert(zoom.width>Math.max(b.width,b.height)*1.8,'pinch zoom')
    await touch('touchStart',start,end)
    await touch('touchMove',[x-8,y+22],[x+68,y+22])
    await touch('touchEnd')
    const moved = await pen.boundingBox()
    assert(Math.abs(moved.x-zoom.x-30)<1 && Math.abs(moved.y-zoom.y-22)<1,'two-finger pan')
    assert.equal(await image(),clean)
    assert.deepEqual(await page.evaluate(()=>[scrollX,scrollY,visualViewport.scale,window.first]),[0,0,1,0])
    await touch('touchStart',[x+30,y+22])
    await touch('touchMove',[x+60,y+22])
    assert.equal(await page.evaluate(()=>window.first),1,'tell the room while drawing')
    await touch('touchEnd')
    assert.notDeepEqual(await pixel(256,256),white)
    await tap('Fill')
    await touch('touchStart',start,end)
    await touch('touchEnd')
    assert.equal(await image(),clean,'two-finger undo with bucket selected')
    await tap('Pen')
    await touch('touchStart',start)
    await touch('touchMove',[x,y])
    await touch('touchStart',[x,y],[x+100,y+70,32])
    await touch('touchMove',end,[x+100,y+70,32])
    await touch('touchCancel')
    const line = await image()
    assert.notEqual(line,clean,'cancel lost the stroke')
    await resize(width,height-36)
    await settle()
    assert((await pen.boundingBox()).width>Math.max(b.width,b.height)*1.6,'browser bar reset zoom')
    await resize(height,width)
    await settle()
    assert.equal(await image(),line,'turn lost ink')
    await resize(width,height)
    await settle()
    const result = await art()
    assert.equal(result.doodle,line)
    assert.equal(result.strokes.length,1)
    assert(result.strokes[0].points.length>=6,'palm interrupted the stroke')
    assert.equal(await page.evaluate(()=>window.first),1)
  }
  async function fill() {
    const b = await pen.boundingBox()
    const point = (x,y)=>[b.x+x*b.width/512,b.y+y*b.height/512]
    await tap('More')
    await tap('Line')
    // Round 10px caps leave a four-pixel opening half way along the top.
    const corners = [[249,175],[175,175],[175,337],[337,337],[337,175],[263,175]]
    for (let i=1;i<corners.length;i++) await stroke(point(...corners[i-1]),point(...corners[i]))
    assert.deepEqual(await pixel(256,175),white,'test needs a real opening')
    await tap('Blue')
    await tap('Fill')
    await stroke(point(256,256))
    assert.deepEqual(await pixel(256,256),[36,130,205,255])
    assert.deepEqual(await pixel(256,110),white,'bucket leaked')
    await tap('Undo')
    assert.deepEqual(await pixel(256,256),white)
  }
  async function game() {
    await resize(390,844)
    await page.emulateMedia({reducedMotion:'no-preference'})
    await page.goto('http://localhost/party.html?scene=draw')
    await pen.waitFor()
    await page.locator('.ink-head .tiny').waitFor()
    assert.equal(await button('Add 30 seconds').count(),0)
    await button('More').tap()
    await button('Surprise me').tap()
    await button('Done').tap()
    assert(await page.getByLabel('Your animal').inputValue())
    console.log('PASS: room preview -> answer with suggested animal')

    await page.goto('http://localhost/index.html')
    await page.evaluate(()=>{
      window.moves = []
      document.addEventListener('animationstart',e=>window.moves.push(e.animationName))
    })
    await button('Play now').tap()
    const question = page.locator('.riddle h1')
    const first = await question.textContent()
    await button('Shuffle riddle').tap()
    await page.waitForFunction(old=>document.querySelector('.riddle h1').textContent!==old,first)
    await tap('Shuffle terrain')
    await tap('Start drawing')
    await tap('Done')
    await page.getByRole('alert').filter({hasText:/squiggle/}).waitFor()
    await tap('Add 30 seconds')
    assert(parseInt(await page.getByRole('timer').innerText())>90)
    await tap('More')
    await tap('Surprise me')
    const racer = await image()
    await tap('Undo')
    assert.notEqual(await image(),racer)
    await tap('More')
    await tap('Redo')
    assert.equal(await image(),racer)
    await tap('Clear')
    await tap('Undo clear')
    assert.equal(await image(),racer)
    await tap('Close')
    await tap('Done')
    await button('Give it a voice').click({timeout:15000})
    const moves = await page.evaluate(()=>window.moves)
    for (const name of ['paper-bump','ink-up','ink-lift']) assert(moves.includes(name),name)
    await tap('3 s')
    await tap('Record now')
    await button('Use it').click({timeout:12000})
    await page.getByText('Saved for the podium!').waitFor()
    console.log('PASS: solo shuffles -> draw -> edit -> training -> save simulated microphone clip')
  }
  async function picture() {
    const b = await paper.boundingBox(), unit = Math.min(b.width,b.height)/340
    const mark = (...points)=>stroke(...points.map(([x,y])=>[b.x+b.width/2+x*unit,b.y+b.height/2+y*unit]))
    await mark([-84,-28],[-85,-103],[-41,-69],[-15,-75],[23,-75],[49,-69],[86,-104],[84,-24],
      [89,13],[78,46],[59,64],[21,74],[-18,75],[-59,65],[-79,48],[-91,18],[-84,-28])
    await mark([-38,-14],[-39,-1])
    await mark([37,-14],[37,-1])
    await mark([-25,23],[-13,32],[1,18],[13,32],[25,22])
    await mark([-65,12],[-121,1])
    await mark([-66,28],[-119,41])
    await mark([62,13],[119,1])
    await mark([65,28],[121,39])
    await tap('Orange')
    await mark([-9,10],[9,10],[0,15],[-8,10])
    await mark([-19,-72],[-15,-47])
    await mark([3,-72],[2,-42])
    await mark([25,-72],[20,-49])
    await tap('Red')
    await mark([-64,69],[-37,82],[10,84],[65,67],[104,73],[144,62])
    await mark([58,72],[96,93],[126,95])
  }
  if (capture) for (const [width,height] of sizes) {
    await resize(width,height)
    const course = courses[width===844 || width===768 ? 2 : 0]
    await mount(course,'riddle')
    await shot(`${width}-riddle`)
    await tap('Start drawing')
    await pen.waitFor()
    await settle()
    await shot(`${width}-draw`)
    if ([390,844,1280].includes(width)) {
      await picture()
      await shot(`${width}-ink`)
    }
    await tap('More')
    await shot(`${width}-more`)
  }
  for (const [width,height] of sizes) {
    await resize(width,height)
    await parity()
    const course = courses[width===844 || width===768 ? 2 : 0]
    await mount({...course,text:course.texts[1],texts:undefined},'riddle')
    const remote = await page.locator('.riddle h1').textContent()
    assert(remote && !remote.includes('Santa'))
    await mount(course,'riddle')
    assert.notEqual(remote,await page.locator('.riddle h1').textContent(),'first shuffle should change the live clue')
    await targets(page.locator('.ink-ticket'),44)
    assert.doesNotMatch(await page.locator('.ink-ticket').innerText(),/santa|christmas|north pole|rudolph|sleigh/i)
    await tap('Start drawing')
    await pen.waitFor()
    await settle()
    const solo = await checkPaper(width,height)
    await tools(false)
    await mount(course)
    await fill()
    await mount({...course,track:[]},'draw',90000)
    const room = await checkPaper(width,height)
    console.log(`${width}x${height}: solo ${solo}, room ${room}`)
    await tools(true)
    await gestures(width,height)
  }
  {
    await resize(390,844)
    await mount(courses[1],'draw',11000)
    const clockSize = await page.getByRole('timer').boundingBox()
    await page.evaluate(()=>window.offset=1000)
    await page.locator('[role=timer].urgent').waitFor()
    assert.deepEqual(await page.getByRole('timer').boundingBox(),clockSize)
    assert(await page.locator('[role=timer].urgent').isVisible())
    assert.equal(await page.locator('.board').evaluate(el=>el.getAnimations({subtree:true}).length),0)
    await page.evaluate(()=>window.offset=11001)
    await page.waitForFunction(()=>window.art.length===1)
    assert.deepEqual(await page.evaluate(()=>window.art[0].strokes),[])
    console.log('PASS: Art, targets, touch, pinch, pan, undo, palm, turn, fill and room clock')
    await game()
    assert.deepEqual(errors,[])
  }
} finally {
  await browser.close()
}
