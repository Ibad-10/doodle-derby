import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { fileURLToPath } from 'node:url'
import { gunzipSync, gzipSync } from 'node:zlib'
import { COURSES, road } from '../web/src/course/course.js'
import { chromium } from '../web/node_modules/playwright/index.mjs'
import { build } from '../web/node_modules/vite/dist/node/index.js'

const root = fileURLToPath(new URL('../web/', import.meta.url))
const shots = process.argv.includes('--shots'), inspect = process.argv.includes('--inspect')
// --part=start, phones, screens or end runs one part, so that parts can run side by side. Without it: all of them.
const part = process.argv.find(x => x.startsWith('--part='))?.slice(7), runs = name => !part || part === name
const evidence = fileURLToPath(new URL('../agents/title2/shots/', import.meta.url))
const events = new Set()
for (const world of ['desert','mountain']) {
  const track = road(COURSES[world])
  const data = await readFile(`${root}src/stage/${world}.reel`).catch(()=>null)
  assert.ok(data && data.length<=250000, `${world}: missing or oversized race recording`)
  const clips = JSON.parse(gunzipSync(data))
  assert.deepEqual(new Set(clips.map(c=>c.view)),new Set(['front','bend','high']))
  let passes = 0
  for (const clip of clips) {
    let leader
    clip.events.forEach(e=>events.add(e.type))
    for (const frame of clip.frames) {
      assert.equal(frame.length,5)
      const first = frame.indexOf(frame.reduce((a,b)=>a.s>b.s?a:b))
      if (leader!=null && first!==leader) passes++
      leader=first
      for (const {s,side,pose} of frame) {
        assert.ok(s>=0 && s<=track.length && Math.abs(side)<track.width/2, `${world}: off road at ${s}, ${side}`)
        assert.ok(pose.length>=7 && pose.every(Number.isFinite))
      }
    }
  }
  assert.ok(passes>0, `${world}: no overtaking`)
  console.log(`${world}: ${data.length} bytes, five on road, ${passes} lead changes`)
}
for (const type of ['fall','launch','paint']) assert.ok(events.has(type),`missing ${type}`)
// Exercise a cold production build, not the unbundled dev tools. Never touch dist or load an env file.
const { output } = await build({ root, envDir: false, configFile: false, logLevel: 'error',
  build: { write: false, rolldownOptions: { input: [root + 'index.html', root + 'stage.html'] } } })
const files = new Map(output.map(o => [o.fileName, o.code ?? o.source]))
const mime = { html: 'text/html', js: 'text/javascript', css: 'text/css', ttf: 'font/ttf', svg: 'image/svg+xml',
  wasm: 'application/wasm', webp: 'image/webp', json: 'application/json', mp3: 'audio/mpeg', ogg: 'audio/ogg' }
const server = createServer(async (req, res) => {
  const path = new URL(req.url, 'http://localhost').pathname.slice(1) || 'index.html'
  const ext = path.split('.').pop()
  const data = files.get(path) ?? await readFile(root + 'public/' + path).catch(() => null)
  if (!data) return res.writeHead(404).end()
  res.setHeader('Content-Type', mime[ext] ?? 'application/octet-stream')
  if (['html','css','js','json','wasm'].includes(ext)) {
    res.setHeader('Content-Encoding','gzip')
    res.end(gzipSync(data))
  } else res.end(data)
})
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
let browser
try {
  browser = await chromium.launch({ args: ['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--enable-unsafe-swiftshader'] })
  const page = await browser.newPage({ baseURL: `http://127.0.0.1:${server.address().port}`, hasTouch: true,
    viewport: { width: 390, height: 844 } })
  const touch = await page.context().newCDPSession(page)
  await touch.send('Emulation.setHardwareConcurrencyOverride',{hardwareConcurrency:8})
  // Observe the rendered objects, not a second copy of the animation maths.
  await page.addInitScript(()=>{
    const tools = window.__THREE_DEVTOOLS__ = new EventTarget()
    tools.addEventListener('observe',({detail:scene})=>{
      if (!scene.isScene) return
      scene.onAfterRender = (_,__,camera)=>{
        const pack = scene.getObjectByName('title-race')
        if (!pack) return
        window.pack = pack.children.map(r=>{
          const p = r.getWorldPosition(r.position.clone()), screen=p.clone().project(camera)
          return {name:r.name,x:p.x,y:-p.z,z:p.y,px:(1+screen.x)*innerWidth/2,py:(1-screen.y)*innerHeight/2,
            meshes:r.getObjectsByProperty('isMesh',true).length}
        })
        if (innerWidth>=1280 && camera.view?.fullWidth===innerWidth && !window.opening && pack.children.length>=3) {
          window.opening = pack.children.map(r=>{
            const mesh = r.getObjectByProperty('isMesh',true)
            const p = r.position.clone()
            let left=1, right=-1, top=-1, bottom=1
            for(let i=0;i<mesh.geometry.attributes.position.count;i++) {
              mesh.getVertexPosition(i,p).applyMatrix4(mesh.matrixWorld).project(camera)
              left=Math.min(left,p.x); right=Math.max(right,p.x)
              top=Math.max(top,p.y); bottom=Math.min(bottom,p.y)
            }
            return {left,right,top,bottom,height:(top-bottom)/2}
          })
        }
      }
    })
  })
  const errors = []
  page.on('pageerror', e => { console.error(e.message); errors.push(e.message) })
  page.on('console', m => { if (m.type() === 'error') console.error(m.text().slice(0,250)) })
  page.setDefaultTimeout(12000)
  const button = name => page.getByRole('button',{name,exact:true})
  const click = name => button(name).click()
  const open = (scene, world='desert', extra='') => page.goto(`/stage.html?scene=${scene}&world=${world}&clean&${extra}`)
  const shot = async name => {
    if (shots || inspect) await page.screenshot({path:`${evidence}${name}.jpg`,quality:90})
  }
  async function checkPack(world, n=5) {
    await page.waitForFunction(n=>window.pack?.length===n,n)
    const {pack,targets,ui} = await page.evaluate(()=>{
      const boxes = selector=>[...document.querySelectorAll(selector)].map(e=>e.getBoundingClientRect().toJSON())
      return {pack:window.pack,targets:boxes('[data-skin]'),ui:boxes('.lineup h1,.sketch-pad,.page-title button:not([data-skin])')}
    })
    const track = road(COURSES[world])
    assert.equal(targets.length,n)
    for (const [i,r] of pack.entries()) {
      const near = track.points.reduce((a,b)=>Math.hypot(a.x-r.x,a.y-r.y)<Math.hypot(b.x-r.x,b.y-r.y)?a:b)
      const {s,side} = track.find(r.x,r.y,near.s)
      assert.ok(r.meshes && s>=0 && s<=track.length && Math.abs(side)<track.width/2 &&
        Math.abs(r.z-track.at(s).z)<.12,`not on ${world} road: ${JSON.stringify(r)}`)
      const box = targets[i]
      assert.ok(Math.abs(r.px-box.x-box.width/2)<box.width && Math.abs(r.py-box.bottom)<box.height,`missed ${r.name}`)
      for (const u of ui) assert.ok(box.right<=u.left || box.left>=u.right || box.bottom<=u.top || box.top>=u.bottom,
        `${r.name} under UI: ${JSON.stringify([box,u])}`)
    }
  }
  async function check() {
    const issues = await page.evaluate(async () => {
      await document.fonts.ready
      const issues = []
      if (document.documentElement.scrollHeight > innerHeight + 1) issues.push('page scrolls')
      for (const el of document.querySelectorAll('body *')) {
        if (!el.checkVisibility({visibilityProperty:true}) || el.closest('svg')) continue
        const {width,height,left,top,bottom,right} = el.getBoundingClientRect()
        if (el.matches('button,input,select')) {
          if (width<43.99 || height<43.99) issues.push('hit: '+el.outerHTML.slice(0,80))
          if (!el.closest('dialog') && (left<-.5 || top<-.5 || right>innerWidth+.5 || bottom>innerHeight+.5))
            issues.push('outside: '+el.outerHTML.slice(0,80))
        }
        if ([...el.childNodes].some(n=>n.nodeType===3 && n.textContent.trim()) && parseFloat(getComputedStyle(el).fontSize)<14)
          issues.push('text: '+el.outerHTML.slice(0,70))
      }
      return issues
    })
    errors.push(...issues)
    if (issues.length) console.error(issues)
  }
  async function opening() {
    await page.waitForFunction(()=>window.opening)
    const bounds=await page.evaluate(()=>window.opening)
    assert.ok(bounds.every(b=>b.left>=-1 && b.right<=1 && b.bottom>=-1 && b.top<=1),'cropped opening')
    const {width,height}=page.viewportSize()
    const minHeight=.14*Math.min(height,width*9/16)
    assert.ok(bounds.filter(b=>b.height*height>=minHeight).length>=3,`small opening: ${bounds.map(b=>b.height.toFixed(3))}`)
  }
  async function stillResize() {
    await page.setViewportSize({width:844,height:390})
    await open('title')
    await checkPack('desert')
    await page.setViewportSize({width:1280,height:720})
    await opening()
    await checkPack('desert')
    console.log('Reduced-motion pack reframes after resize')
  }
  if (process.argv.includes('--polish')) {
    await page.setViewportSize({width:1280,height:720})
    for (const world of ['desert','mountain']) {
      await open('title',world)
      await opening()
      await checkPack(world)
    }
    await open('results')
    await page.locator('.rostrum-show.paired').waitFor()
    const poses=await page.locator('.standee').evaluateAll(steps=>Object.fromEntries(steps.map(step=>[
      step.querySelector('strong').textContent,getComputedStyle(step.querySelector('.sculpture')).animationName])))
    assert.equal(poses['1st'],'leap')
    assert.equal(poses['5th'],'sulk')
    assert.deepEqual(['2nd','3rd','4th'].map(p=>poses[p]),['watch','watch','watch'])
    await page.emulateMedia({reducedMotion:'reduce'})
    assert.equal(await page.locator('.rostrum-show').evaluate(e=>e.getAnimations({subtree:true}).length),0)
    await open('champion')
    await page.locator('.rostrum-show.paired').waitFor()
    assert.equal(await page.locator('.step0 strong').textContent(),'1st')
    const totals=await page.locator('.standee').evaluateAll(rows=>rows.map(el=>el.querySelector('small').textContent))
    await click('More')
    await click('Points')
    const scores=await page.locator('.score-line b').allTextContents()
    assert.deepEqual(totals,[scores[1],scores[0],scores[2]])
    console.log('Opening size and bounds, podium reactions, reduced motion and cup places OK')
    await stillResize()
  } else {
  if (!inspect && runs('start')) {
    await page.goto('/',{waitUntil:'domcontentloaded'})
    await button('Play now').waitFor()
    await page.getByRole('heading').waitFor()
    const ms = Math.round(await page.evaluate(()=>performance.now()))
    assert.equal(await page.getByLabel('Your name').count(),0)
    await page.locator('canvas[data-triangles]').waitFor()
    await checkPack('desert')
    // Include the other world's ground textures even if the visitor never taps.
    await page.locator('.parade[data-world=mountain]').waitFor({timeout:60000})
    await page.waitForFunction(()=>performance.getEntriesByType('resource').some(r=>r.name.endsWith('/mountain.webp')))
    await page.waitForLoadState('networkidle')
    const requests = await page.evaluate(()=>['navigation','resource'].flatMap(t=>performance.getEntriesByType(t).map(r=>[r.name,r.encodedBodySize])))
    const bytes = requests.reduce((n,r)=>n+r[1],0)
    console.log(`Cold title: Play in ${ms} ms, ${bytes} encoded bytes (${requests.length} requests)`)
    if (ms >= 1500) errors.push(`Play took ${ms} ms, limit 1500 (needs a quiet computer)`) // reported at the end, so the other checks still run
    assert.ok(bytes <= 3000000 && !requests.some(([url])=>url.includes('.wasm')), JSON.stringify(requests))
    const pen = await page.getByLabel('Draw something!',{exact:true}).boundingBox()
    for (let i=0; i<=22; i++) {
      const a=i*Math.PI/9
      await touch.send('Input.dispatchTouchEvent',{type:i?'touchMove':'touchStart',touchPoints:[
        {x:pen.x+pen.width*(.5+.34*Math.cos(a)), y:pen.y+pen.height*(.5+.28*Math.sin(2*a))}]})
    }
    await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
    const toy = page.locator('[data-skin="doodle"]')
    await toy.waitFor()
    await page.waitForFunction(()=>window.pack?.at(-1).name==='visitor' && document.querySelector('.parade:not(.flying)'))
    await page.waitForTimeout(260)
    await checkPack(await page.locator('.parade').getAttribute('data-world'),6)
    await shot('finger')
    const box = await toy.boundingBox()
    const before = await page.evaluate(()=>window.pack.at(-1).z)
    await page.touchscreen.tap(box.x+box.width/2,box.y+box.height/2)
    assert.ok(await page.locator('.lineup h1').evaluate(h=>h.getAnimations({subtree:true}).some(a=>!('animationName' in a))))
    await page.waitForFunction(z=>window.pack.at(-1).z>z+.5,before)
    await page.waitForTimeout(5100)
    assert.equal(await toy.count(),1)
    await click('Create room')
    await page.getByLabel('Your name').fill('Marshmallows')
    await click('Back')
    await click('Join')
    assert.equal(await page.getByLabel('Your name').inputValue(),'Marshmallows')
    await page.getByLabel('Room code').fill('IOIO')
    await click('Join room')
    await page.getByRole('alert').waitFor()
    console.log('Touch scribble inflated and ran; name and room code OK')
  }
  for (const [width,height] of [[390,844],[844,390],[1280,720],[360,640],[640,360],[1920,1080],[1717,1317]]) {
    if (!runs(Math.min(width,height) < 500 ? 'phones' : 'screens')) continue
    await page.setViewportSize({width,height})
    for (const world of ['desert','mountain']) {
      const triangles = []
      for (const scene of (width===390 || width===844 || width===1280) ? ['title','results'] : ['title']) {
        await open(scene,world)
        await page.locator('canvas[data-triangles]').waitFor()
        if (scene==='results') {
          await page.locator('.step0[data-material="clay"] img.sculpture').waitFor()
          await page.waitForTimeout(350)
          const winner = await page.locator('.step0 .sculpture').evaluate(e=>({height:e.offsetHeight})) // its size at rest: the jump squashes it
          assert.ok(winner.height>=height/3,`Winner ${winner.height} of ${height}`)
          await shot(`${width}-${world}-first`)
          await page.locator('.rostrum-show.paired').waitFor()
          assert.equal(await page.locator('.standee').count(),5)
        }
        if (scene==='title') {
          await page.waitForFunction(()=>window.pack?.length===5)
          if(width>=1280) await opening()
          await page.waitForTimeout(2100)
          await checkPack(world)
        } else await page.waitForTimeout(800)
        assert.equal(await page.locator('[data-world]').getAttribute('data-world'),world)
        await shot(`${width}-${world}-${scene}`)
        if (scene==='title' && width===390) {
          for (const [cut,distance] of [['bend',world==='desert'?15.6:14],['high',world==='desert'?50.5:41.5],['last',world==='desert'?88:59]]) {
            await page.waitForFunction(x=>window.pack.some(r=>r.x>x),distance)
            await checkPack(world)
            await shot(`${width}-${world}-${cut}`)
          }
        }
        await check()
        triangles.push(await page.evaluate(()=>[...document.querySelectorAll('[data-triangles]')].reduce((n,e)=>n+Number(e.dataset.triangles),0)))
      }
      console.log(`${width}x${height} ${world}: ${triangles.length===2?'title / results':'title'} triangles ${triangles.join(' / ')}`)
      assert.ok(triangles.every(n=>n>0&&n<100000))
    }
  }
  if (!inspect && runs('end')) {
    await page.setViewportSize({width:390,height:844})
    await touch.send('Emulation.setHardwareConcurrencyOverride',{hardwareConcurrency:2})
    await open('title')
    await checkPack('desert',2)
    await shot('weak')
    const z = await page.evaluate(()=>{
      const heights = window.pack.map(r=>r.z)
      document.querySelectorAll('[data-skin=clay]').forEach(el=>el.click())
      return heights
    })
    await page.waitForFunction(z=>window.pack.every((r,i)=>r.z>z[i]+.6),z)
    await page.setViewportSize({width:1280,height:720})
    await open('title')
    await checkPack('desert',3)
    await page.setViewportSize({width:390,height:844})
    await touch.send('Emulation.setHardwareConcurrencyOverride',{hardwareConcurrency:8})
    await page.emulateMedia({reducedMotion:'reduce'})
    await page.goto('/stage.html')
    await page.locator('summary').click()
    await page.getByLabel('World',{exact:true}).selectOption('mountain')
    await click('Show')
    await page.locator('.parade[data-world="mountain"] .stage-world canvas').waitFor()
    await checkPack('mountain')
    const still = await page.evaluate(()=>window.pack)
    await page.waitForTimeout(300)
    assert.deepEqual(await page.evaluate(()=>window.pack),still)
    console.log('All camera cuts clear of controls, two runners on weak hardware, tap jumps and still poses OK')
    assert.equal(await page.locator('.lineup').evaluate(el=>el.getAnimations({subtree:true}).length),0)
    for (const n of [1,2,3,4,5]) {
      await open('results','desert',`count=${n}&place=${n}`)
      await page.locator('.rostrum-show.paired').waitFor()
      assert.equal(await page.locator('.standee').count(),n)
      assert.equal(await page.locator('h1').innerText(),`You came ${['1st','2nd','3rd','4th','5th'][n-1]}!`)
      await check()
    }
    await page.locator('.step4[data-material="clay"]').waitFor()
    await page.locator('.whisper').click()
    await page.locator('.tips').waitFor()
    await click('Close')
    const download = page.waitForEvent('download')
    await click('Share')
    const png = await readFile(await (await download).path())
    assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[1200,675])
    if (shots) await (await download).saveAs(evidence+'share.png')
    const menu = async name => {
      await click('More')
      await check()
      await page.getByRole('dialog').getByRole('button',{name,exact:true}).click()
    }
    for (const [name,target] of [["Coach's tips",'.tips'],["Coach's notebook",'.coach-desk'],['My creatures','.gallery-room'],
      ['New riddle','.riddle'],['Redraw and rematch','.board-sheet']]) {
      await menu(name)
      await page.locator(target).waitFor()
      if (name==='My creatures') {
        await page.locator('.g-shelf button').first().click()
        await page.locator('.g-viewer').waitFor()
        await page.keyboard.press('Tab')
        assert.ok(await page.locator('.g-viewer').evaluate(el=>el.contains(document.activeElement)),'focus left gallery viewer')
        await page.keyboard.press('Escape')
        await page.locator('.g-viewer').waitFor({state:'detached'})
        assert.ok(await page.locator('.g-shelf').evaluate(el=>el.contains(document.activeElement)),'lost shelf focus')
      }
      await open('results')
    }
    await click('Home')
    await page.locator('.lineup').waitFor()
    await open('results','desert','count=4')
    await click('Race again')
    await click('Start race')
    await page.locator('.race .race-line').waitFor()
    await open('dnf')
    await page.getByText('You didn’t finish',{exact:true}).waitFor()
    assert.equal(await page.locator('.streamers').count(),0)
    await open('room')
    for (const name of ['Points','Awards','Vote']) {
      await menu(name)
      await page.getByRole('dialog').waitFor()
      await check()
      if(name==='Vote') {
        await page.locator('.ballot button').first().click()
        await page.getByText('Vote counted!').waitFor()
      }
      await click('Close')
    }
    await click('Race again')
    await page.getByRole('heading',{name:/Round 2 of/}).waitFor()
    await open('champion')
    await page.locator('.showtime h1').filter({hasText:/cup/}).waitFor()
    await check()
    console.log('1-5 racers, fifth, DNF, reduced motion, Share, all More actions, replay and room vote/next OK')
    await stillResize()
  }
  assert.deepEqual(errors,[])
  console.log('44 px controls, 14 px text, no page scroll or page errors')
  }
} finally {
  await browser?.close()
  server.close()
}
