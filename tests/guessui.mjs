// Run from the repository root. Build in memory and serve only local assets.
import assert from 'node:assert/strict'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { resolve, extname } from 'node:path'
import { gzipSync } from 'node:zlib'
import { build } from '../web/node_modules/vite/dist/node/index.js'
import { pace } from '../shared/guess.ts'
import { chromium } from '../web/node_modules/playwright/index.mjs'

const root = resolve('web')
const shots = resolve('agents/party-guess/shots')
const sizes = [[390,844], [844,390], [1280,720], [360,640], [390,480], [1717,1317], [1920,1080]]
const names = ['ice cream', 'flower', 'house', 'rabbit', 'spider', 'bicycle', 'airplane', 'penguin', 'elephant', 'butterfly']
const data = JSON.parse(await readFile(`${root}/public/fixtures/guess.json`, 'utf8'))
const sample = names.map((name,i) => ({ ...data.doodles.find(d => d.answer === name), level: i < 3 ? 'easy' : i < 7 ? 'medium' : 'hard' })) // so that the game keeps this order
const { output } = await build({ root, envDir: false, logLevel: 'error', configFile: false,
  build: { write: false, rolldownOptions: { input: resolve(root, 'guess.html') } } })
const files = new Map(output.map(f => ['/' + f.fileName, f.code ?? f.source]))
const types = { '.js':'text/javascript', '.css':'text/css', '.html':'text/html', '.json':'application/json',
  '.webp':'image/webp', '.svg':'image/svg+xml', '.ttf':'font/ttf', '.ogg':'audio/ogg', '.mp3':'audio/mpeg' }
const longest = Object.values(JSON.parse(await readFile(`${root}/src/guess/roasts.json`,'utf8'))).flat().sort((a,b)=>b.length-a.length)[0]
const errors = []
let kept = []
const span = i => 5*Math.round(4000*pace(i))
const pictures = []
const browser = await chromium.launch()
try {
  const page = await browser.newPage()
  page.setDefaultTimeout(4000)
  page.on('pageerror', e => errors.push(e.message))
  await page.route('**/*', async route => {
    const { origin, pathname } = new URL(route.request().url())
    if (origin !== 'http://localhost') return route.abort()
    if (pathname === '/rooms/board') {
      const { method, body } = { method: route.request().method(), body: route.request().postDataJSON?.() }
      if (method === 'POST') {
        assert.match(body.id, /^[0-9a-f]{32}$/)
        if (body.name === 'Rude') return route.fulfill({ status: 422, json: { error: 'name' } })
        kept = [{ rank: 1, name: 'Mia', points: 4500 }, { rank: 2, name: body.name, points: body.points, you: true }, { rank: 3, name: 'Tom', points: 900 }]
      }
      return route.fulfill({ json: { today: kept, week: kept, players: 3, would: { rank: 2, next: { rank: 1, name: 'Mia', points: 4500 } }, ...(kept.length && { you: { rank: 2, points: kept[1].points } }) } })
    }
    if (pathname === '/fixtures/guess.json') return route.fulfill({ json: { ...data, doodles: sample } })
    const body = files.get(pathname) ?? await readFile(`${root}/public${pathname}`).catch(() => null)
    if (!body) { errors.push(pathname); return route.abort() }
    files.set(pathname, body)
    await route.fulfill({ body: Buffer.from(body), contentType: types[extname(pathname)] })
  })
  // Preserve the chosen order through the deck shuffle, without an answer hook in the app.
  await page.addInitScript(() => { Math.random = () => .999 })
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') })
  await page.clock.pauseAt(new Date('2026-01-01T00:00:02Z'))
  const wait = ms => page.clock.fastForward(ms)
  const box = page.getByRole('textbox', { name: 'Your guess' })
  const text = () => page.locator('body').textContent()
  const resize = ([width,height]) => page.setViewportSize({ width,height })
  async function send(value) {
    await box.fill(value)
    await box.press('Enter')
    assert.equal(await box.inputValue(), '')
    assert(await box.evaluate(el => el === document.activeElement), 'lost focus')
  }
  async function hidden(word) {
    const content = await page.locator('#root').evaluate(el => el.innerHTML.toLowerCase())
    assert(!content.includes(word), `leaked ${word}`)
    assert.doesNotMatch(content, /quick, draw|google|credits/)
  }
  async function layout() {
    await page.evaluate(line => { document.querySelector('.g-coach span').firstChild.data = line }, longest)
    await page.waitForFunction(() => document.querySelector('.g-stage').clientHeight === innerHeight, null, { polling: 20 })
    // A flipping hint is edge-on for one frame; measure the settled tiles and cards.
    await page.evaluate(() => Promise.allSettled(document.getAnimations()
      .filter(a => a.effect.getTiming().iterations !== Infinity).map(a => a.finished)))
    const issues = await page.evaluate(() => {
      const problems = []
      const check = selector => {
        const rects = []
        for (const el of document.querySelectorAll(selector)) {
          const r = el.getBoundingClientRect()
          if (!r.width || !r.height) continue
          if (r.left < -1 || r.right > innerWidth+1 || r.top < -1 || r.bottom > innerHeight+1)
            problems.push(`${el.className} outside`)
          if (el.matches('button,input') && (r.width < 44 || r.height < 44)) problems.push(`${el.tagName} too small`)
          for (const [name,b] of rects)
            if (Math.min(b.right,r.right)-Math.max(b.left,r.left) > 1 && Math.min(b.bottom,r.bottom)-Math.max(b.top,r.top) > 1)
              problems.push(`${name} overlaps ${el.className}`)
          rects.push([el.className || el.tagName,r])
        }
      }
      check('.g-top,.g-players,.g-paper,.g-log,.g-tiles,.g-entry,.g-coach')
      check('.g-card,.g-tile,button,input,canvas,.g-clock,.g-prize,.g-streak,.g-count,.g-top h1')
      for (const el of document.querySelectorAll('.g-card,.g-tile,canvas,input')) {
        if (!el.getBoundingClientRect().height) problems.push(`${el.className} missing`)
      }
      const paper = document.querySelector('.g-paper').getBoundingClientRect()
      if (paper.height < innerHeight * (innerWidth >= 1000 ? .63 : .33)) problems.push(`paper ${paper.height}`)
      return problems
    })
    assert.deepEqual(issues, [], JSON.stringify(page.viewportSize()))
  }
  async function shot(label) {
    await page.evaluate(async () => { await document.fonts.ready; await Promise.all([...document.images].map(i => i.decode())) })
    await page.waitForTimeout(350)
    pictures.push([label, (await page.screenshot({type:'jpeg',quality:92})).toString('base64')])
  }
  async function sheet(name, w, h, cols) {
    const jpg = await page.evaluate(async ({ pictures,w,h,cols }) => {
      const c = document.createElement('canvas')
      c.width = w*cols; c.height = h*Math.ceil(pictures.length/cols)
      const g = c.getContext('2d')
      g.fillStyle = '#172d4b'; g.fillRect(0,0,c.width,c.height)
      for (const [i,[label,src]] of pictures.entries()) {
        const img = new Image()
        img.src = 'data:image/jpeg;base64,' + src
        await img.decode()
        const s = Math.min((w-10)/img.width,(h-32)/img.height)
        const x = (i%cols + .5)*w, y = Math.floor(i/cols)*h
        g.drawImage(img,x-img.width*s/2,y+26,img.width*s,img.height*s)
        g.textAlign = 'center'; g.fillStyle = 'white'; g.font = '17px Lilita'
        g.fillText(label,x,y+19)
      }
      return c.toDataURL('image/jpeg',.92).split(',')[1]
    }, { pictures,w,h,cols })
    await mkdir(shots,{recursive:true})
    await writeFile(`${shots}/${name}.jpg`,Buffer.from(jpg,'base64'))
    pictures.length = 0
  }
  const only = process.argv[2] // solo or party, so that both can run at once; neither: one after the other
  for (const five of [false,true]) {
    if (only && five !== (only === 'party')) continue
    kept = []
    await resize(sizes[0])
    if (page.url().startsWith('http')) await page.evaluate(() => localStorage.clear()) // it remembers the words of the last game
    await page.goto(`http://localhost/guess.html${five?'?room=5':''}`)
    await page.locator('#guess-box').waitFor()
    assert.equal(await page.locator('.g-tile').count(),8,'ice cream needs eight blanks')
    assert.equal(await page.locator('.g-word').count(),2)
    assert.equal(await page.locator('.g-card').count(),five ? 5 : 1)
    for (const [i,word] of names.entries()) {
      await box.waitFor()
      await hidden(word)
      assert.equal(await page.locator('.g-tile').count(),word.replaceAll(' ','').length)
      let elapsed = 0
      if (i === 0) {
        await send('a dancing sock')
        await send('ice cram')
        assert.match(await text(), /So close!/)
        for (const amount of [500,400,300,200,100]) {
          assert.match(await page.locator('.g-prize').textContent(),new RegExp(String(amount)))
          await hidden(word)
          if (amount === 100) {
            await wait(3050)
            elapsed += 3050
            assert.match(await page.locator('.g-tiles').textContent(), /i/i)
            await box.fill('ice')
            assert.match(await page.locator('.g-tiles').textContent(),/e/i)
            for (const size of sizes) {
              await resize(size)
              await wait(20)
              elapsed += 20
              await layout()
              if (five) await shot(size.join(' x '))
            }
            if (five) await sheet('sizes',800,620,3)
            await resize(sizes[2])
          }
          if (amount === 100) break
          await wait(4000)
          elapsed += 4000
          if (five && amount === 400) assert.match(await text(),/Rejoining/)
          if (five && amount === 200) assert.doesNotMatch(await text(),/Rejoining/)
        }
        await box.fill('')
        await hidden(word)
        await shot('Last step')
      } else {
        await wait(2200)
        elapsed = 2200
        if (i === 1) {
          await send(`I can see a ${word} here`)
          await hidden(word)
        }
      }
      if (i === 5) {
        await send('bicycl')
        await wait(span(i)-elapsed)
        assert.match(await text(),/Closest/)
      } else {
        await send(word)
        if (five) {
          await hidden(word)
          assert.match(await text(),/You got it!/)
          if (i === 4) { await wait(8300); await wait(900); elapsed += 9200; await shot('Five in a row') }
          await wait(span(i)-elapsed)
        }
      }
      await page.locator('.g-answer').waitFor()
      assert.equal((await page.locator('.g-answer').textContent()).toLowerCase(),word)
      if (i === 1 && !five) assert.equal(await page.locator('.g-prize').textContent(),'500')
      await wait(1000)
      if (i === 0) assert.equal(await page.locator('[data-you=true] .g-points').textContent(),'100')
      if (i === 1) assert.equal(await page.locator('[data-you=true] .g-points').textContent(),'600')
      if (i === 4 && !five) await shot('Five in a row')
      if (i === 5) {
        await layout()
        await shot('Closest guess')
        assert.equal(await page.locator('.g-streak').textContent(),'0')
      }
      await wait(3000)
    }
    await page.getByText('Play again',{exact:true}).waitFor()
    assert.equal(await page.locator('.e-doodles li').count(),10)
    assert.equal(await page.locator('.e-doodles [data-got=true]').count(),9)
    assert.match(await page.locator('.e-facts').textContent(),/9\/10right5best streak/)
    if (five) assert.equal(await page.locator('.e-rostrum li').count(),5)
    else assert.match(await text(),/Sharp eye![\s\S]*New best!/)
    await page.getByText(/more points to pass Mia/).waitFor()
    const name = page.getByRole('textbox',{name:'Your name'})
    await name.fill('Rude'); await page.getByText('Add my score',{exact:true}).click()
    await page.getByText('Pick another name.').waitFor()
    await name.fill('Bo'); await page.getByText('Add my score',{exact:true}).click()
    await page.getByText('You are on the board today!').waitFor()
    assert.match(await page.locator('.leaders [aria-current=true]').textContent(),/2Bo\d{3,4}/)
    await wait(2000) // the score has counted up
    if (!five) assert.match(await page.locator('.e-score b').textContent(),/^\d{4}$/)
    for (const size of sizes) {
      await resize(size)
      const thin = await page.evaluate(() => [['.e-doodles li',50],['.e-facts li',85],['.g-coach span',180],['.e-board',240],['.e-rostrum li',48]].filter(([q,min]) => [...document.querySelectorAll(q)].some(e => e.getBoundingClientRect().width < min)).map(([q]) => q))
      assert.deepEqual(thin,[],'squashed at '+size)
      const out = await page.evaluate(() => { const box = document.querySelector('.g-end > section').getBoundingClientRect(); return Math.abs(box.left - (document.querySelector('.g-end').clientWidth - box.right)) > 2 || [...document.querySelectorAll('.e-facts li')].some(e => e.scrollWidth > e.clientWidth) })
      assert.equal(out,false,'off centre or cut off at '+size)
      const wide = await page.evaluate(() => [...document.querySelectorAll('.g-menu button,.g-menu input')].filter(b => { const r = b.getBoundingClientRect(); return r.left < 0 || r.right > innerWidth || r.height < 44 }).map(b => b.textContent))
      assert.deepEqual(wide,[],String(size))
      await shot('End '+size.join(' x '))
    }
    await sheet(five?'end-party':'end',520,620,4)
    await resize(sizes[2])
    await shot('Results')
    await page.getByText('Credits',{exact:true}).click()
    await page.getByText('Quick, Draw!',{exact:true}).waitFor()
    await shot('Credits')
    await page.goBack()
    await page.emulateMedia({ reducedMotion:'reduce' })
    await page.getByText('Play again',{exact:true}).click()
    await box.waitFor()
    await resize([390,480])
    await send('<b>this is a very long guess indeed</b>')
    assert.equal(await page.locator('.g-line b').count(),0)
    await wait(1000)
    await layout()
    assert.equal(await page.evaluate(() => document.getAnimations().length),0)
    await resize(sizes[2])
    await page.getByRole('button',{name:'Leave'}).click()
    await shot('Title')
    await sheet(five?'party':'solo',760,465,2)
    await page.getByText('Credits',{exact:true}).click()
    await page.getByText('Quick, Draw!',{exact:true}).waitFor()
    await page.emulateMedia({ reducedMotion:'no-preference' })
    console.log(`${five?'Five players':'Solo'}: ten doodles, hints, privacy, focus, scores, seven layouts, credits and replay passed`)
  }
  assert.deepEqual(errors,[])
  files.set('/fixtures/guess.json',await readFile(`${root}/public/fixtures/guess.json`))
  const bytes = [...files].filter(([path])=>!path.startsWith('/assets/voice/')) // a joke is fetched when it is told
    .reduce((n,[path,body])=>n+(/\.(js|css|html|json|svg)$/.test(path)?gzipSync(body).length:body.length),0)
  console.log(`Production transfer including full deck (gzip text, raw fonts and images): ${bytes} bytes`)
  assert(bytes < 600000)
} finally {
  await browser.close()
}
