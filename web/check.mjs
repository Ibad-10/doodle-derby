import { createServer } from 'vite'
import { mkdir, readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'

process.env.PLAYWRIGHT_BROWSERS_PATH ??= '0'
const { chromium } = await import('playwright')
const mock = process.argv.includes('--mock')
const server = await createServer({
  envDir: false,
  cacheDir: 'node_modules/.vite-check',
  server: { hmr: false },
  define: { 'import.meta.env.VITE_API_URL': JSON.stringify(mock ? '/mock' : '') },
})
await server.listen()
const browser = await chromium.launch({
  headless: true,
  args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'],
})
try {
  const p = await browser.newPage({ viewport: { width: 960, height: 540 }, deviceScaleFactor: 1 })
  const errors = []
  const submissions = []
  const courses = JSON.parse(await readFile('public/fixtures/riddles.json', 'utf8'))
  await p.route('**/fixtures/riddles.json', (r) =>
    r.fulfill({ json: courses.filter((c) => c.id === 'lake') }),
  )
  if (mock) {
    let polls = 0
    const { events } = JSON.parse(await readFile('public/fixtures/workshop.json', 'utf8'))
    await p.route('**/mock/**', (route) => {
      const req = route.request()
      const path = new URL(req.url()).pathname
      if (path.startsWith('/mock/sound') || path === '/mock/speak') return route.fulfill({ status: 429 })
      if (path === '/mock/health') return route.fulfill({ json: { ok: true } })
      if (path === '/mock/riddle') return route.abort()
      if (path === '/mock/creatures') {
        submissions.push(req.postDataJSON())
        if (submissions.length === 1) return route.abort()
        return route.fulfill({ json: { id: 'sample' } })
      }
      if (++polls === 1 || submissions.length > 2) return route.abort()
      return route.fulfill({ json: { events: events.slice(0, 1), done: false, creature: null } })
    })
  }
  p.on('pageerror', (e) => {
    errors.push(e.message)
    console.error(e.message)
  })
  p.on('console', (m) => {
    if (m.type() === 'error') console.error(m.text().slice(0, 200))
  })
  await mkdir('node_modules/shots', { recursive: true })
  const shot = async (name) => {
    await p.waitForTimeout(550)
    await p.screenshot({ path: `node_modules/shots/${name}.png`, timeout: 45000 })
    console.log(name)
  }
  const click = (name) => p.getByRole('button', { name, exact: true }).click()
  await p.goto(server.resolvedUrls.local[0])
  if (process.argv.includes('--race')) {
    await p.evaluate(async () => {
      const [
        {
          default: { createRoot },
        },
        {
          default: { createElement: h },
        },
        { default: Race },
        team,
      ] = await Promise.all([
        import('/node_modules/.vite-check/deps/react-dom_client.js'),
        import('/node_modules/.vite-check/deps/react.js'),
        import('/src/Race.tsx'),
        fetch('/fixtures/rivals-lake.json').then((r) => r.json()),
      ])
      document.querySelector('#root').style.display = 'none'
      const img = document.createElement('canvas')
      img.width = img.height = 256
      const g = img.getContext('2d')
      g.fillStyle = 'white'
      g.fillRect(0, 0, 256, 256)
      g.font = '140px Lilita'
      g.fillStyle = '#1e6853'
      g.fillText('Hi', 52, 178)
      team[0].doodle = img.toDataURL()
      createRoot(document.body.appendChild(document.createElement('div'))).render(
        h(Race, { team, finish: () => {} }),
      )
    })
    await p.locator('.surface').waitFor()
    await p.keyboard.down('w')
    await shot('front')
    await p.locator('.count').waitFor({ state: 'detached', timeout: 60000 })
    await shot('track')
    await p.setViewportSize({ width: 390, height: 844 })
    await shot('portrait')
    assert.deepEqual(errors, [])
  } else {
    await p.getByText('How to play', { exact: false }).first().waitFor()
    await p.waitForTimeout(850)
    await shot('title')
    await click('Play now')
    await p.waitForTimeout(3500)
    await shot('riddle')
    await click('Start drawing')
    await click('Done')
    await p
      .getByRole('alert')
      .filter({ hasText: /squiggle/ })
      .waitFor()
    await click('Green')
    const board = p.locator('.board-sheet canvas[data-tool]')
    const box = await board.boundingBox()
    for (let i = 0; i <= 60; i++) {
      await p.mouse.move(
        box.x + box.width * (0.5 + 0.32 * Math.cos((i * Math.PI) / 30)),
        box.y + box.height * (0.5 + 0.2 * Math.sin((i * Math.PI) / 30)),
      )
      if (i === 0) await p.mouse.down()
    }
    await p.mouse.up()
    await click('Undo')
    await click('Redo')
    await click('Add 30 seconds')
    assert.ok(parseInt(await p.locator('.board-clock strong').innerText()) > 90)
    await shot('draw')
    await click('Done')
    await shot('hatch')
    if (mock) {
      await click('One fewer leg')
      await click('Fix it')
      await p.getByText('Demo data').waitFor()
      await p.getByText('Try live again').waitFor()
      assert.equal(submissions.length, 3)
      assert.equal(submissions[2].legs, 3)
      assert.equal(submissions[0].doodle, submissions[2].doodle)
      assert.equal(submissions[0].doodle, submissions[1].doodle)
      assert.match(submissions[1].doodle, /^data:image\/png;base64,/)
      console.log('Corrected leg count, same PNG, offline fallback')
    }
    await p.getByText(/THE COACH'S GUESS/).waitFor()
    await shot('guess')
    await p.waitForTimeout(6000)
    await shot('jobs')
    await p.getByText('Your gears').waitFor()
    assert.equal(await p.locator('.best-mark').count(), 2)
    const recorded=JSON.parse(await readFile('public/fixtures/workshop.json','utf8'))
    const attempts=recorded.events.filter(e=>e.type==='result').length*168
    await p.getByText(new RegExp(`${attempts.toLocaleString('en-US')} attempts`)).waitFor()
    await shot('gears')
    await click('Race')
    await click('Start race')
    await p.locator('.surface').waitFor()
    await p.locator('.count').waitFor({ state: 'detached', timeout: 60000 })
    await p.locator('.toss:enabled').waitFor()
    await p.keyboard.press('f')
    await p.locator('.toss').filter({ hasText: 'x2' }).waitFor()
    console.log('Threw a snowball')
    await p.keyboard.down('w')
    await shot('race')
    await p.locator('.surface').filter({ hasText: /^ice/i }).waitFor({ timeout: 90000 })
    console.log('Ice')
    await p.keyboard.press('2')
    await shot('ice')
    await p
      .getByText(/Race results/i)
      .first()
      .waitFor({ timeout: 120000 })
    console.log(await p.locator('.results h1').textContent())
    await p.keyboard.up('w')
    await shot('results')
    await click('My creatures')
    await p.locator('.g-card').first().waitFor()
    assert.equal(await p.locator('.g-card').count(), 1)
    await click('Close the gallery')
    await click("Coach's notebook")
    await click('Back to results')
    await click('Redraw and rematch')
    await board.waitFor()
    await p.setViewportSize({ width: 390, height: 844 })
    await shot('phone-draw')
    await p.reload()
    await p.waitForTimeout(900)
    await shot('phone-title')
    await click('My creatures')
    await p.locator('.g-card').click()
    await shot('phone-shelf')
    await p.locator('.g-race').click()
    await click('Start race')
    await p.locator('.surface').waitFor()
    assert.equal(submissions.length, mock ? 3 : 0)
    console.log('Saved racer reloaded and replayed without training')
    assert.deepEqual(errors, [])
  }
} finally {
  await browser.close()
  await server.close()
}
