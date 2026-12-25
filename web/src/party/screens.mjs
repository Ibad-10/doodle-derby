import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { runnerImport } from 'vite'
import { readFile } from 'node:fs/promises'

const { module: { scenes } } = await runnerImport('./src/party/fake.ts', { envDir: false })
const url = 'http://127.0.0.1:5193'
const browser = await chromium.launch({ args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] })
const sizes = [[390,844],[844,390],[1280,720]]
const errors = []
try {
  const p = await browser.newPage({ hasTouch: true, viewport: { width:390, height:844 } })
  p.on('pageerror', e => { errors.push(e.message); console.error(e.message) })
  const click = name => p.getByRole('button', { name, exact:true }).click({timeout:8000})
  const shot = async name => {
    await p.evaluate(() => document.fonts.ready)
    await p.waitForTimeout(160)
    const width = p.viewportSize().width
    const issues = await p.evaluate(() => {
      const result = []
      if (document.documentElement.scrollHeight > innerHeight + 1) result.push('scroll ' + document.documentElement.scrollHeight)
      const nodes = [...document.querySelectorAll('button,input,h1,h2,p,.room-code,.score-line,.medals,.board-sheet,.faces,.caption,.gears label')]
        .filter(n => n.checkVisibility() && !n.closest('.board-strip,.board-colours,[aria-hidden=true],.field-notes,.sidelines') && (!document.querySelector('.veil') || n.closest('.veil')))
      for (const [i,n] of nodes.entries()) {
        const a = n.getBoundingClientRect()
        const label = n.innerText?.slice(0,18) || n.className || n.tagName
        if (a.x < -1 || a.y < -1 || a.right > innerWidth+1 || a.bottom > innerHeight+1) result.push('outside '+label)
        if (n.tagName === 'BUTTON' && (a.width < 43.9 || a.height < 43.9)) result.push('small '+label)
        for (const other of nodes.slice(0,i)) {
          const b = other.getBoundingClientRect()
          if (!other.contains(n) && !n.contains(other) && Math.min(a.right,b.right) - Math.max(a.x,b.x)>2 &&
            Math.min(a.bottom,b.bottom)-Math.max(a.y,b.y)>2) result.push(label+' over '+(other.innerText || other.className).slice(0,16))
        }
      }
      return result
    })
    if (issues.length) console.log(name,width,issues.join(', '))
    await p.screenshot({path:`src/party/${name}_${width}.jpg`, quality:88})
  }
  const inspect = async name => {
    if (process.argv.includes('finish-only') && !['heat','results','gallery','shelf','archive'].includes(name)) return
    for (const [width,height] of sizes) {
      await p.setViewportSize({ width,height })
      await shot(name)
    }
    await p.setViewportSize({ width:390,height:844 })
  }
  if (process.argv.includes('solo')) {
    const courses = JSON.parse(await readFile('public/fixtures/riddles.json','utf8'))
    await p.route('**/fixtures/riddles.json', r => r.fulfill({json:courses.filter(c => c.id === 'lake')}))
    await p.goto(url)
    await click('Play now')
    await p.waitForTimeout(3500)
    await inspect('soloClue')
    await click('Start drawing')
    await p.locator('.board-sheet').waitFor()
    await inspect('soloDraw')
    await click('Done')
    await p.getByText(/squiggle/).waitFor()
    await click('Ideas')
    await inspect('ideas')
    await click('Surprise me')
    await click('Undo')
    await click('Redo')
    await click('Add 30 seconds')
    assert.ok(parseInt(await p.locator('.board-clock strong').innerText()) > 90)
    await click('Done')
    await inspect('hatch')
    await p.getByText(/THE COACH'S GUESS/).waitFor()
    await inspect('coach')
    await p.waitForTimeout(9200)
    await inspect('jobs')
    await p.getByText('Your gears').waitFor({timeout:45000})
    await inspect('gears')
    await click('Race')
    await inspect('controls')
    await click('Start race')
    await p.locator('.surface').waitFor({timeout:50000})
    await p.locator('.count').waitFor({state:'detached',timeout:60000})
    await p.locator('.throw').waitFor()
    // A leader has no snowball target. Don't block the race on a rival overtaking.
    if (await p.locator('.throw').isEnabled()) await p.locator('.throw').tap()
    await inspect('heat')
    await p.locator('.surface').filter({hasText:/ice/i}).waitFor({timeout:90000})
    console.log('Touch: ran without W and reached ice')
    await p.locator('.results').waitFor({timeout:120000})
    await p.getByRole('button',{name:'Share card', disabled:false}).waitFor()
    console.log(await p.locator('.results h1').textContent())
    await inspect('results')
    await click('My creatures')
    await p.locator('.g-card').first().waitFor()
    await inspect('shelf')
    await p.locator('.g-card').first().click()
    await p.waitForTimeout(500)
    await inspect('gallery')
    await click('Back to the shelf')
    await click('Close the gallery')
    await click("Coach's notebook")
    await inspect('archive')
    await click('Back to results')
    await click('Redraw and rematch')
    await p.locator('.board-sheet').waitFor()
    console.log('Recorded solo, gallery, notebook and rematch passed')
  } else {
    const targets = process.argv.length > 2 ? process.argv.slice(2) : [...scenes,'podium-1','podium-2','podium-3','podium-4','podium-5']
    await p.emulateMedia({reducedMotion:'reduce'})
    for (const name of targets) {
      await p.goto(`${url}/party.html?clean&scene=${name}`)
      await p.locator('.ticket,.paper.board,.heat').first().waitFor({timeout:10000})
      if (/^(podium|vote|awards|champion)/.test(name)) {
        await p.locator('.rostrum canvas').waitFor({timeout:12000})
        await p.waitForTimeout(1200)
      }
      await inspect(name)
      if (name === 'late') {
        await click('Watch')
        await p.locator('.heat').waitFor()
        assert.equal(await p.locator('.thumbs').count(), 0)
        await inspect('spectator')
      }
      if (name === 'podium-5') {
        await click('Vote')
        assert.equal(await p.locator('.ballot button').count(), 4)
        await inspect('ballot')
      }
      if (name === 'podium') {
        const [file] = await Promise.all([p.waitForEvent('download',{timeout:5000}), click('Share card')])
        await file.saveAs('src/party/card.png')
        const png = await readFile('src/party/card.png')
        assert.equal(png.readUInt32BE(16),1200)
        assert.equal(png.readUInt32BE(20),675)
        console.log('Share: 1200 x 675 PNG')
      }
    }
    console.log(`${targets.length} scenes x ${sizes.length} sizes`)
  }
  assert.deepEqual(errors, [])
} finally { await browser.close() }
