// Local production UI, including the real lobby with a local welcome message.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { extname, resolve } from 'node:path'
import { chromium } from '../../web/node_modules/playwright/index.mjs'
import { build } from '../../web/node_modules/vite/dist/node/index.js'

const pass = process.argv[2]
assert.ok(['before','after'].includes(pass))
const root = resolve('web')
const {output} = await build({root, envDir:false, configFile:false, logLevel:'error',
  build:{write:false,rolldownOptions:{input:['index','stage'].map(name=>resolve(root,name+'.html'))}}})
const files = new Map(output.map(f=>['/'+f.fileName,f.code ?? f.source]))
const types = {'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json',
  '.svg':'image/svg+xml','.webp':'image/webp','.ttf':'font/ttf','.mp3':'audio/mpeg','.ogg':'audio/ogg','.wasm':'application/wasm'}
const browser = await chromium.launch({args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--enable-unsafe-swiftshader']})
try {
  const page = await browser.newPage({baseURL:'http://localhost',hasTouch:true,reducedMotion:'reduce'})
  const session = await page.context().newCDPSession(page)
  await session.send('Emulation.setHardwareConcurrencyOverride',{hardwareConcurrency:8})
  page.setDefaultTimeout(12000)
  page.on('pageerror',e=>console.error(e.message))
  await page.route('**/*',async route=>{
    const {origin,pathname} = new URL(route.request().url())
    if (origin!=='http://localhost') return route.abort()
    if (pathname==='/rooms') return route.fulfill({json:{code:'WXYZ'}})
    const body = files.get(pathname) ?? await readFile(`${root}/public${pathname}`).catch(()=>null)
    if (!body) return route.abort()
    return route.fulfill({body:Buffer.from(body),contentType:types[extname(pathname)]})
  })
  await page.routeWebSocket('**/rooms/*/ws',ws=>ws.onMessage(raw=>{
    if (JSON.parse(raw).t!=='join') return
    const players=['Sprout','Marshmallows','Pepper'].map((name,i)=>({
      id:String(i),name,bot:false,connected:true,drawn:false,ready:false,points:0}))
    ws.send(JSON.stringify({t:'welcome',you:'0',token:'local',now:Date.now(),
      room:{code:'WXYZ',host:'0',round:1,mode:'derby',phase:'lobby',phaseEndsAt:null,players}}))
  }))
  const click = name=>page.getByRole('button',{name,exact:true}).click()
  const open = scene=>page.goto(`/stage.html?scene=${scene}&clean`)
  for (const [width,height] of [[390,844],[844,390],[1280,720]]) {
    const path = name=>`agents/polish/shots/${pass}-${width}-${name}`
    const shot = async (name,selector,delay=320)=>{
      await page.locator(selector).first().waitFor()
      await page.evaluate(()=>document.fonts.ready)
      await page.waitForTimeout(delay)
      const issues = await page.evaluate(()=>{
        const issues = new Set()
        for (const el of document.querySelectorAll('button,input,summary,h1,h2,p,b,label,small,span')) {
          const r=el.getBoundingClientRect()
          if (!r.width || !r.height || getComputedStyle(el).visibility==='hidden') continue
          const label=(el.innerText || el.getAttribute('aria-label') || el.className).toString().slice(0,22)
          if (el.matches('button,input,summary') && (el.offsetHeight<44 || el.offsetWidth<44 || r.bottom>innerHeight+1))
            issues.add(`${label}: ${el.offsetWidth}x${el.offsetHeight} bottom ${Math.round(r.bottom)}`)
          if (el.innerText && parseFloat(getComputedStyle(el).fontSize)<14) issues.add(`${label}: ${getComputedStyle(el).fontSize}`)
        }
        return [...issues]
      })
      if (issues.length) console.log(width,name,issues.join('; '))
      await page.screenshot({path:path(name)+'.jpg',quality:92})
    }
    await page.setViewportSize({width,height})
    if (!process.argv.includes('--gallery')) {
    await open('title')
    await shot('title','.run-toy',700)
    await click('Create room')
    await shot('name','dialog input')
    await page.locator('dialog .sun-key').click()
    await shot('lobby','.r-lobby')
    await open('title')
    await click('Play now')
    await shot('riddle','.riddle')
    await click('Start drawing')
    await shot('drawing','.board-sheet')
    await open('title')
    await click('Guess the Doodle')
    await shot('guessing','#guess-box',1800)
    await open('results')
    await shot('podium','.step0[data-material=clay]',750)
    const download = page.waitForEvent('download')
    await click('Share')
    await (await download).saveAs(path('share')+'.png')
    await open('champion')
    await shot('champion','.rostrum-show.paired',1100)
    }
    await open('title')
    if (pass==='after') {
      await click('Guess the Doodle')
      await page.locator('#guess-box').waitFor()
      await page.locator('.g-top button').first().click()
    }
    await click('My creatures')
    await shot('creatures','.g-shelf li',1400)
    await page.locator('.g-shelf button').first().click()
    await shot('detail','.g-viewer',650)
    if (pass==='after') {
      const labels=await page.locator('.g-gears li span').evaluateAll(items=>items.map(el=>{
        const r=el.getBoundingClientRect()
        return r.width>0 && r.width<el.parentElement.clientWidth && !el.closest('[hidden]') && getComputedStyle(el).position==='static'
      }))
      assert.ok(labels.length && labels.every(Boolean),'terrain labels hidden after guessing')
    }
    if (pass==='after' && width===1280) {
      const save=page.waitForEvent('download')
      await click('Save picture')
      await (await save).saveAs(path('shelf')+'.png')
    }
    if (process.argv.includes('--gallery')) {
      console.log(`${width}x${height}: gallery and terrain labels OK`)
      continue
    }
    await open('title')
    await click('How to play')
    await click('Credits')
    await shot('credits','.game-credits')
    if (width===1280) {
      await open('results&count=4')
      await click('Race again')
      await click('Start race')
      await shot('race','.race .race-line',1350)
    }
    console.log(`${pass}: ${width}x${height} captured`)
  }
} finally { await browser.close() }
