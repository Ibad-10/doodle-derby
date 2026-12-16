// Targeted checks. usage: node edge.mjs tag test1 test2 ...   (no tests = all)
import { launch, page, shot, btn, draw, drive, toWorkshop, toRace, startRace, sleep, devices, API, URL_ } from './lib.mjs'
const [tag = 'e', ...only] = process.argv.slice(2)
const b = await launch()
const out = []
const note = (name, ok, detail = '') => {
  const line = `${ok === true ? 'PASS' : ok === false ? 'FAIL' : 'INFO'} ${name}: ${detail}`
  out.push(line)
  console.log(line)
}
const raceBtn = (p) => p.getByRole('button', { name: 'Race', exact: true })
const hud = (p) => p.locator('.standings').innerText().catch(() => '')

const tests = {
  async empty() {
    const { p } = await page(b)
    await btn(p, 'Play').click()
    await btn(p, 'Start drawing').click()
    await btn(p, 'Done').click()
    await sleep(500)
    const msg = await p.locator('[role=alert]').first().innerText()
    await shot(p, `${tag}-empty`)
    note('empty drawing blocked', !!msg && (await p.locator('.board-sheet canvas, .sheet canvas').count()) >= 1, JSON.stringify(msg))
    await p.context().close()
  },
  async drawings() {
    for (const kind of ['tiny', 'huge', 'scribble']) {
      const { p, ctx, errors } = await page(b)
      const posts = []
      p.on('request', (r) => r.url().endsWith('/creatures') && r.method() === 'POST' && posts.push(r.postDataJSON()))
      await toWorkshop(p, kind)
      await sleep(3000)
      await shot(p, `${tag}-draw-${kind}`)
      const ok = await raceBtn(p).waitFor({ timeout: 60000 }).then(() => true, () => false)
      const doodle = posts[0]?.doodle ?? ''
      note(`drawing ${kind}`, ok, `doodle ${Math.round(doodle.length / 1024)} KB, starts ${doodle.slice(0, 22)}, colors? ${JSON.stringify(Object.keys(posts[0] ?? {}))}, errors ${errors.filter((e) => !e.includes('404')).length}`)
      if (kind === 'tiny') {
        const dims = await p.evaluate(async (src) => { const i = new Image(); i.src = src; await i.decode(); return [i.width, i.height] }, doodle).catch(() => null)
        note('png size 512x512', dims?.[0] === 512 && dims?.[1] === 512, JSON.stringify(dims))
      }
      await ctx.close()
    }
  },
  async double() {
    const { p, ctx, log } = await page(b)
    await btn(p, 'Play').dblclick()
    await btn(p, 'Start drawing').dblclick({ timeout: 15000 })
    await sleep(500)
    await draw(p)
    await btn(p, 'Done').dblclick()
    await sleep(2500)
    note('dblclick Play -> riddle requests', log.filter((l) => l.includes('/riddle')).length === 1, String(log.filter((l) => l.includes('/riddle')).length))
    note('dblclick Done -> POST /creatures', log.filter((l) => l === 'POST /creatures').length === 1, String(log.filter((l) => l === 'POST /creatures').length))
    await raceBtn(p).dblclick({ timeout: 60000 })
    await startRace(p)
    await sleep(1500)
    await shot(p, `${tag}-double-race`)
    note('dblclick Race/Start race lands in race', (await p.locator('.race').count()) === 1)
    await drive(p, { timeout: 120000 })
    await sleep(2500)
    const before = log.filter((l) => l.includes('/debrief')).length
    await btn(p, 'New riddle').dblclick()
    await sleep(3000)
    const riddles = log.filter((l) => l.includes('/riddle')).length
    note('dblclick New riddle -> riddle requests', riddles === 2, `${riddles} total riddle calls; debriefs ${before}`)
    await shot(p, `${tag}-double-newriddle`)
    await ctx.close()
  },
  async backend() {
    for (const mode of ['slow', '429', '503', 'hang', 'none']) {
      const { p, ctx, log, errors } = await page(b, { mode })
      const t0 = Date.now()
      try {
        await btn(p, 'Play').click()
        await btn(p, 'Start drawing').waitFor({ timeout: 30000 })
        const tRiddle = Date.now() - t0
        await btn(p, 'Start drawing').click()
        await draw(p)
        const t1 = Date.now()
        await btn(p, 'Done').click()
        await sleep(mode === 'hang' ? 4000 : 2500)
        await shot(p, `${tag}-backend-${mode}`)
        await raceBtn(p).waitFor({ timeout: 120000 })
        const tWork = Date.now() - t1
        const demo = await p.locator('.demo').count()
        const notice = await p.locator('.decision').first().innerText().catch(() => '')
        note(`backend ${mode}`, true, `riddle ${(tRiddle / 1000).toFixed(1)}s, workshop ${(tWork / 1000).toFixed(1)}s, demo tag ${demo}, first notice "${notice.slice(0, 70)}", calls ${log.length}`)
        if (mode === 'slow') {
          await raceBtn(p).click()
          await startRace(p)
          await drive(p, { timeout: 120000 })
          await sleep(1500)
          const t2 = Date.now()
          const ok = await p.locator('.why b').first().waitFor({ timeout: 20000 }).then(() => true, () => false)
          await shot(p, `${tag}-backend-slow-results`)
          note('slow debrief', ok, `review in ${((Date.now() - t2) / 1000).toFixed(1)}s`)
        }
      } catch (e) {
        await shot(p, `${tag}-backend-${mode}-fail`)
        note(`backend ${mode}`, false, e.message.split('\n')[0] + ' log ' + log.join(','))
      }
      await ctx.close()
    }
  },
  async backend2() {
    for (const mode of (process.env.MODES ?? 'create:429,poll:503,poll:bad,rivals:503,debrief:503,debrief:hang').split(',')) {
      const { p, ctx, log, errors } = await page(b, { mode })
      try {
        await toWorkshop(p)
        const t1 = Date.now()
        await sleep(2500)
        await shot(p, `${tag}-b2-${mode.replace(':', '-')}-workshop`)
        await raceBtn(p).waitFor({ timeout: 120000 })
        const tWork = Date.now() - t1
        const notes = (await p.locator('.decision').allInnerTexts()).filter((t) => /UPDATE|offline/i.test(t))
        const session = await p.locator('.notebook header b').innerText().catch(() => '')
        let review = ''
        if (mode.startsWith('debrief') || mode.startsWith('rivals')) {
          await raceBtn(p).click()
          await startRace(p)
          await drive(p, { timeout: 120000 })
          const t2 = Date.now()
          await p.locator('.why b').first().waitFor({ timeout: 20000 }).catch(() => {})
          review = `review after ${((Date.now() - t2) / 1000).toFixed(1)}s: ${(await p.locator('.why').innerText()).replace(/\n/g, ' / ').slice(0, 120)}`
          await shot(p, `${tag}-b2-${mode.replace(':', '-')}-results`)
        }
        note(`backend ${mode}`, true, `workshop ${(tWork / 1000).toFixed(1)}s, "${session}", demo tag ${await p.locator('.demo').count()}, notices ${JSON.stringify(notes)} ${review}, errors ${errors.filter((e) => !e.includes('404') && !e.includes('503') && !e.includes('429')).length}`)
      } catch (e) {
        await shot(p, `${tag}-b2-${mode.replace(':', '-')}-fail`)
        note(`backend ${mode}`, false, e.message.split('\n')[0] + ' log ' + log.slice(0, 8).join(','))
      }
      await ctx.close()
    }
  },
  async back() {
    const { p, ctx, errors } = await page(b)
    const stage = () => p.evaluate(() => document.querySelector('.stage')?.className ?? document.body.innerText.slice(0, 60))
    const res = []
    await toWorkshop(p)
    await sleep(1500)
    await p.goBack().catch((e) => res.push('goBack err ' + e.message.slice(0, 40)))
    await sleep(1500)
    res.push(`workshop->back: ${p.url()} ${await stage()}`)
    await shot(p, `${tag}-back-workshop`)
    await p.goForward().catch(() => {})
    await sleep(1500)
    res.push(`forward: ${await stage()}`)
    await p.reload()
    await sleep(2500)
    res.push(`reload: ${await stage()}`)
    await shot(p, `${tag}-back-reload`)
    note('back/forward/reload', true, res.join(' | ') + ' errors ' + errors.filter((e) => !/Failed to load/.test(e)).join(';').slice(0, 200))
    await ctx.close()
  },
  async choices() {
    for (const mode of ['create:429', 'poll:hang']) {
      const { p, ctx, log } = await page(b, { mode })
      await toWorkshop(p)
      const t0 = Date.now()
      const use = btn(p, 'Use recorded session')
      const shown = await use.waitFor({ timeout: 60000 }).then(() => true, () => false)
      const tShown = (Date.now() - t0) / 1000
      const msg = (await p.locator('.notebook').innerText().catch(() => '')).replace(/\n+/g, ' / ').slice(0, 200)
      await shot(p, `${tag}-choice-${mode.replace(':', '-')}`)
      if (shown) await use.dblclick()
      const race = await p.getByRole('button', { name: 'Race', exact: true }).waitFor({ timeout: 45000 }).then(() => true, () => false)
      note(`choice ${mode}`, shown && race, `button after ${tShown.toFixed(1)}s; race reachable ${race}; creates ${log.filter((l) => l === 'POST /creatures').length}; text: ${msg}`)
      await ctx.close()
    }
  },
  async voice() {
    for (const allow of [true, false]) {
      const { p, ctx, errors } = await page(b)
      if (allow) await ctx.grantPermissions(['microphone'], { origin: new URL(URL_).origin })
      else await p.addInitScript(() => { navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('denied', 'NotAllowedError')) })
      if (!allow) await p.reload()
      await toWorkshop(p, 'camel')
      const rec = btn(p, 'Hold to record')
      await rec.waitFor({ timeout: 40000 })
      const bb = await rec.boundingBox()
      await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2)
      await p.mouse.down()
      await sleep(1200)
      const during = await p.locator('.voice-note').innerText()
      await p.mouse.up()
      await sleep(800)
      await shot(p, `${tag}-voice-${allow ? 'allow' : 'deny'}`)
      const after = await p.locator('.voice-note').innerText()
      let extra = ''
      if (allow && (await btn(p, 'Keep').count())) {
        await btn(p, 'Listen').click()
        await btn(p, 'Keep').dblclick()
        await sleep(300)
        extra = 'kept: ' + (await p.locator('.voice-note').innerText()).replace(/\n/g, ' / ')
        await btn(p, 'Redo').click()
        extra += ' | after redo: ' + (await p.locator('.voice-note').innerText()).replace(/\n/g, ' / ').slice(0, 40)
      }
      note(`voice ${allow ? 'allowed' : 'denied'}`, allow ? /Keep/.test(after) : /No microphone/.test(after), `during "${during.replace(/\n/g, ' / ').slice(0, 60)}" after "${after.replace(/\n/g, ' / ').slice(0, 90)}" ${extra} errs ${errors.filter((e) => !/Failed to load/.test(e)).length}`)
      await ctx.close()
    }
  },
  async legs() {
    const { p, ctx, log } = await page(b)
    const posts = []
    p.on('request', (r) => r.url().endsWith('/creatures') && r.method() === 'POST' && posts.push(r.postDataJSON()))
    await toWorkshop(p)
    await p.getByRole('button', { name: 'One more leg' }).click({ timeout: 30000 })
    await p.getByRole('button', { name: 'One more leg' }).click()
    await shot(p, `${tag}-legs-before`)
    await btn(p, 'Fix it').dblclick()
    await sleep(1500)
    await shot(p, `${tag}-legs-after`)
    note('leg fix resubmits once with legs', posts.length === 2 && posts[1].legs === 6 && posts[1].doodle === posts[0].doodle, `posts ${posts.length}, legs ${posts.map((x) => x.legs)}`)
    const ok = await raceBtn(p).waitFor({ timeout: 60000 }).then(() => true, () => false)
    const label = await p.locator('.correction span').innerText().catch(() => '')
    note('leg fix finishes training', ok, `label after: "${label}"`)
    await ctx.close()
  },
  async keyboard() {
    const { p, ctx, errors } = await page(b)
    await toRace(p)
    await sleep(4000)
    await p.keyboard.down('ArrowUp')
    await sleep(3000)
    const x1 = await p.locator('.course i').getAttribute('style')
    await p.keyboard.down('ArrowLeft')
    await sleep(1500)
    await p.keyboard.up('ArrowLeft')
    await p.keyboard.down('ArrowRight')
    await sleep(1500)
    await p.keyboard.up('ArrowRight')
    const gears = []
    for (const k of ['Digit2', 'Digit1', 'Digit3', 'Digit2']) {
      await p.keyboard.press(k)
      await sleep(400)
      gears.push(await p.locator('.gears button.active').innerText().catch(() => 'none'))
    }
    await p.locator('.gears button').first().click()
    await sleep(300)
    gears.push('click1:' + (await p.locator('.gears button.active').innerText().catch(() => 'none')))
    note('gear keys', true, gears.join(' | '))
    const ammo0 = await p.locator('.toss').innerText()
    await p.keyboard.press('KeyF')
    await sleep(300)
    await p.keyboard.press('KeyF')
    await sleep(2000)
    const ammo1 = await p.locator('.toss').innerText()
    note('snowball F', ammo0 !== ammo1, `${ammo0} -> ${ammo1}`)
    await p.keyboard.down('ShiftLeft')
    await sleep(2500)
    const stam = await p.locator('.gears progress').getAttribute('value')
    await p.keyboard.up('ShiftLeft')
    note('sprint drains stamina', Number(stam) < 0.95, `stamina ${stam}`)
    await p.keyboard.press('Space')
    const x2 = await p.locator('.course i').getAttribute('style')
    note('arrow throttle moves', x1 !== x2, `${x1} -> ${x2}`)
    await shot(p, `${tag}-keyboard`)
    await p.keyboard.press('KeyM')
    await sleep(300)
    note('M mutes in race', (await p.getByRole('button', { name: 'Unmute' }).count()) === 1)
    await p.keyboard.press('KeyR')
    await sleep(1500)
    note('R restarts', (await p.locator('.count').count()) > 0, await p.locator('.count').innerText().catch(() => ''))
    await p.keyboard.up('ArrowUp')
    note('keyboard errors', !errors.filter((e) => !e.includes('404')).length, errors.join(' ; ').slice(0, 300))
    await ctx.close()
  },
  async idle() {
    // nobody presses anything: does the race ever end?
    const { p, ctx } = await page(b)
    await toRace(p)
    await p.locator('.results').waitFor({ timeout: 110000 }).catch(() => {})
    const h = await hud(p)
    await shot(p, `${tag}-idle-75s`)
    note('idle race ends or offers a way out', (await p.locator('.results').count()) > 0, h.replace(/\n/g, ' '))
    await ctx.close()
  },
  async last() {
    const { p, ctx } = await page(b)
    await toRace(p)
    await sleep(3500)
    // wrong gear, no throttle for a while, then crawl in
    await sleep(25000)
    await p.keyboard.press('Digit2')
    const ok = await drive(p, { timeout: 120000, gearMatch: false })
    await sleep(2500)
    await shot(p, `${tag}-last`)
    const t = await p.locator('.results').innerText().catch(() => 'no results')
    note('last place finish', ok && /4th/.test(t), t.replace(/\n+/g, ' | ').slice(0, 250))
    await ctx.close()
  },
  async lifecycle() {
    // reload / back / hidden during training and racing
    {
      const { p, ctx, errors } = await page(b)
      await toWorkshop(p)
      await sleep(1500)
      await p.reload()
      await sleep(2000)
      note('reload in workshop', true, `lands on: ${(await p.locator('main, section').first().innerText().catch(() => '')).slice(0, 60).replace(/\n/g, ' ')}`)
      await p.goBack().catch(() => {})
      await sleep(1000)
      note('back button in workshop', true, `url after back: ${p.url()}`)
      await ctx.close()
    }
    {
      const { p, ctx, errors } = await page(b)
      await toRace(p)
      await sleep(5000)
      await p.keyboard.down('KeyW')
      await sleep(2000)
      const cdp = await ctx.newCDPSession(p)
      const before = await hud(p)
      await cdp.send('Page.setWebLifecycleState', { state: 'frozen' })
      await sleep(6000)
      await cdp.send('Page.setWebLifecycleState', { state: 'active' })
      await sleep(300)
      const after = await hud(p)
      note('frozen tab during race', true, `before "${before.split('\n')[0]}" after "${after.split('\n')[0]}"`)
      // hidden emulation
      await p.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new Event('blur')) })
      await sleep(1500)
      const keysAfterBlur = await hud(p)
      note('blur clears held keys', true, keysAfterBlur.split('\n')[0])
      await p.keyboard.up('KeyW')
      await p.goBack().catch(() => {})
      await sleep(1000)
      note('back button in race', !p.url().startsWith('about:'), `url after back: ${p.url()}`)
      note('lifecycle errors', !errors.filter((e) => !e.includes('404')).length, errors.join(' ; ').slice(0, 300))
      await ctx.close()
    }
  },
  async reduced() {
    const { p, ctx, errors } = await page(b, { reduced: true })
    await sleep(1500)
    await shot(p, `${tag}-reduced-title`)
    await toRace(p)
    await sleep(6000)
    await shot(p, `${tag}-reduced-race`)
    const ok = await drive(p, { timeout: 120000 })
    await sleep(2000)
    await shot(p, `${tag}-reduced-results`)
    note('reduced motion full loop', ok, errors.filter((e) => !e.includes('404')).join(';').slice(0, 200))
    await ctx.close()
  },
  async mute() {
    const { p, ctx } = await page(b)
    await p.addInitScript(() => {
      window.__plays = []
      const o = HTMLMediaElement.prototype.play
      HTMLMediaElement.prototype.play = function () { window.__plays.push(this.src); return o.call(this) }
    })
    await p.reload()
    await p.getByRole('button', { name: 'Mute' }).click()
    await toWorkshop(p)
    await raceBtn(p).click({ timeout: 60000 })
    const plays = await p.evaluate(() => window.__plays.length)
    note('muted: no audio plays', plays === 0, `${plays} plays: ${(await p.evaluate(() => window.__plays.slice(0, 4))).join(',')}`)
    await p.getByRole('button', { name: 'Unmute' }).click()
    await startRace(p)
    await sleep(2000)
    note('unmuted: clicks play sound', (await p.evaluate(() => window.__plays.length)) > plays, String(await p.evaluate(() => window.__plays.length)))
    await ctx.close()
  },
  async phone() {
    for (const [name, dev] of [['portrait', devices['Pixel 7']], ['landscape', devices['Pixel 7 landscape']]]) {
      const { p, ctx, errors } = await page(b, { device: dev })
      try {
        await sleep(1500)
        await shot(p, `${tag}-phone-${name}-title`)
        await btn(p, 'Play').tap()
        await btn(p, 'Start drawing').tap({ timeout: 15000 })
        await sleep(600)
        await shot(p, `${tag}-phone-${name}-draw`)
        // touch drawing via CDP
        const cdp = await ctx.newCDPSession(p)
        const box = await p.locator('.board-sheet canvas, .sheet canvas').last().boundingBox()
        const pts = Array.from({ length: 20 }, (_, i) => ({ x: box.x + box.width * (0.2 + i * 0.03), y: box.y + box.height * (0.5 + 0.2 * Math.sin(i / 3)) }))
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [pts[0]] })
        for (const pt of pts) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [pt] })
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
        await sleep(300)
        await shot(p, `${tag}-phone-${name}-drawn`)
        const vis = async (n) => { const bb = await btn(p, n).boundingBox(); return bb && bb.y + bb.height <= dev.viewport.height && bb.x + bb.width <= dev.viewport.width && bb.height >= 44 ? 'ok' : JSON.stringify(bb) }
        note(`phone ${name} draw tools`, true, `Done ${await vis('Done')} Undo ${await vis('Undo')} Clear ${await vis('Clear')}`)
        await btn(p, 'Done').tap()
        await raceBtn(p).waitFor({ timeout: 60000 })
        await sleep(500)
        await shot(p, `${tag}-phone-${name}-workshop`)
        await raceBtn(p).tap()
        await startRace(p)
        await sleep(4500)
        const go = await btn(p, 'GO').boundingBox()
        if (!go) throw Error('no GO button')
        const c = { x: go.x + go.width / 2, y: go.y + go.height / 2 }
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [c] })
        await sleep(4000)
        await shot(p, `${tag}-phone-${name}-race`)
        const prog = await p.locator('.course i').getAttribute('style')
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
        const scroll = await p.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.scrollHeight, innerWidth, innerHeight])
        note(`phone ${name} race touch GO`, !prog?.includes('left: 0%'), `progress ${prog}, scroll ${scroll}, touch buttons ${(await p.locator('.touch button').allTextContents()).join(',')}`)
      } catch (e) {
        await shot(p, `${tag}-phone-${name}-fail`)
        note(`phone ${name}`, false, e.message.split('\n')[0])
      }
      await ctx.close()
    }
  },
  async perf() {
    const { p, ctx, errors } = await page(b)
    const sample = async (label) => {
      const r = await p.evaluate(() => new Promise((res) => { const t = []; let last = performance.now(); const f = (now) => { t.push(now - last); last = now; if (t.length < 180) requestAnimationFrame(f); else res(t) }; requestAnimationFrame(f) }))
      r.sort((a, b) => a - b)
      const mem = await p.evaluate(() => performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : -1)
      const gl = await p.evaluate(() => document.querySelectorAll('canvas').length)
      note(`perf ${label}`, r[Math.floor(r.length * 0.95)] < 25, `median ${r[90].toFixed(1)}ms p95 ${r[171].toFixed(1)}ms heap ${mem}MB canvases ${gl}`)
    }
    for (let i = 0; i < 4; i++) {
      if (i === 0) await toRace(p)
      else {
        await btn(p, 'Redraw and rematch').click()
        await draw(p)
        await btn(p, 'Done').click()
        await raceBtn(p).click({ timeout: 60000 })
        await startRace(p)
      }
      await sleep(4500)
      await p.keyboard.down('KeyW')
      await sleep(2000)
      await sample(`race ${i + 1}`)
      await p.keyboard.up('KeyW')
      await drive(p, { timeout: 120000 })
      await sleep(2500)
    }
    await p.evaluate(() => window.gc?.())
    await sample('results after 4 races')
    note('perf errors', !errors.filter((e) => !e.includes('404')).length, errors.filter((e) => !e.includes('404')).join(' ; ').slice(0, 300))
    await ctx.close()
  },
}
for (const [name, fn] of Object.entries(tests)) {
  if (only.length && !only.includes(name)) continue
  try {
    await fn()
  } catch (e) {
    note(name, false, 'crashed: ' + e.message.split('\n')[0])
  }
}
await b.close()
