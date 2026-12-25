import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'
import { chromium } from '../web/node_modules/playwright/index.mjs'
import { build } from '../web/node_modules/vite/dist/node/index.js'

const root = fileURLToPath(new URL('../web/', import.meta.url))
const shots = process.argv.includes('--shots'), inspect = process.argv.includes('--inspect')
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
  const errors = []
  page.on('pageerror', e => { console.error(e.message); errors.push(e.message) })
  page.on('console', m => { if (m.type() === 'error') console.error(m.text().slice(0,250)) })
  page.setDefaultTimeout(12000)
  const button = name => page.getByRole('button',{name,exact:true})
  const click = name => button(name).click()
  const open = (scene, world='desert', extra='') => page.goto(`/stage.html?scene=${scene}&world=${world}&clean&${extra}`)
  const shot = async name => {
    if (shots || inspect) await page.screenshot({path:`${root}src/stage/${name}.jpg`,quality:90})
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
  if (!inspect) {
    await page.goto('/',{waitUntil:'domcontentloaded'})
    await button('Play now').waitFor()
    await page.getByRole('heading').waitFor()
    const ms = Math.round(await page.evaluate(()=>performance.now()))
    assert.equal(await page.getByLabel('Your name').count(),0)
    await page.locator('canvas[data-triangles]').waitFor()
    await page.waitForFunction(()=>performance.getEntriesByType('resource').filter(r=>r.name.includes('.webp')).length>=4)
    await page.waitForLoadState('networkidle')
    const requests = await page.evaluate(()=>['navigation','resource'].flatMap(t=>performance.getEntriesByType(t).map(r=>[r.name,r.encodedBodySize])))
    const bytes = requests.reduce((n,r)=>n+r[1],0)
    console.log(`Cold title: Play in ${ms} ms, ${bytes} encoded bytes (${requests.length} requests)`)
    if (ms >= 1500) errors.push(`Play took ${ms} ms, limit 1500 (needs a quiet computer)`) // reported at the end, so the other checks still run
    assert.ok(bytes <= 3000000 && !requests.some(([url])=>url.includes('.wasm')), JSON.stringify(requests))
    const pen = await page.getByLabel('Draw something!',{exact:true}).boundingBox()
    const touch = await page.context().newCDPSession(page)
    for (let i=0; i<=22; i++) {
      const a=i*Math.PI/9
      await touch.send('Input.dispatchTouchEvent',{type:i?'touchMove':'touchStart',touchPoints:[
        {x:pen.x+pen.width*(.5+.34*Math.cos(a)), y:pen.y+pen.height*(.5+.28*Math.sin(2*a))}]})
    }
    await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
    const toy = page.locator('[data-skin="doodle"]')
    await toy.waitFor()
    await page.waitForFunction(()=>document.querySelector('[data-skin="doodle"]')?.getBoundingClientRect().width>90)
    const start = await toy.boundingBox()
    await shot('finger')
    const box = await toy.boundingBox()
    await page.touchscreen.tap(box.x+box.width/2,box.y+box.height/2)
    assert.ok(await page.locator('.lineup h1').evaluate(h=>h.getAnimations({subtree:true}).some(a=>!('animationName' in a))))
    await page.waitForFunction(y=>{
      const rect=document.querySelector('[data-skin="doodle"]')?.getBoundingClientRect()
      return rect && rect.y+rect.height/2 < y-25
    },start.y+start.height/2)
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
  for (const [width,height] of [[390,844],[844,390],[1280,720]]) {
    await page.setViewportSize({width,height})
    for (const world of ['desert','mountain']) {
      const triangles = []
      for (const scene of ['title','results']) {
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
        await page.waitForTimeout(scene==='title'?3480:800)
        assert.equal(await page.locator('[data-world]').getAttribute('data-world'),world)
        await shot(`${width}-${world}-${scene}`)
        await check()
        triangles.push(await page.evaluate(()=>[...document.querySelectorAll('[data-triangles]')].reduce((n,e)=>n+Number(e.dataset.triangles),0)))
      }
      console.log(`${width}x${height} ${world}: title / results triangles ${triangles.join(' / ')}`)
      assert.ok(triangles.every(n=>n>0&&n<100000))
    }
  }
  if (!inspect) {
    await page.setViewportSize({width:390,height:844})
    await page.emulateMedia({reducedMotion:'reduce'})
    await page.goto('/stage.html')
    await page.locator('summary').click()
    await page.getByLabel('World',{exact:true}).selectOption('mountain')
    await click('Show')
    await page.locator('.parade[data-world="mountain"] .stage-world canvas').waitFor()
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
    if (shots) await (await download).saveAs(root+'src/stage/share.png')
    const menu = async name => { await click('More'); await check(); await click(name) }
    for (const [name,target] of [["Coach's tips",'.tips'],["Coach's notebook",'.coach-desk'],['My creatures','.gallery-room'],
      ['New riddle','.riddle'],['Redraw and rematch','.board-sheet'],['Home','.lineup']]) {
      await menu(name)
      await page.locator(target).waitFor()
      await open('results')
    }
    await open('results','desert','count=4')
    await click('Race again')
    await click('Start race')
    await page.locator('.race .surface').waitFor()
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
  }
  assert.deepEqual(errors,[])
  console.log('44 px controls, 14 px text, no page scroll or page errors')
} finally {
  await browser?.close()
  server.close()
}
