// Three real browsers in one real room: join, play Guess the Doodle, drop out and come back.
// Needs the rooms server and the page (see rooms/README.md). Run: node tests/roomui.mjs [url] [outdir]
import assert from 'node:assert/strict'
import { chromium } from '../web/node_modules/playwright/index.mjs'
const url = process.argv[2] ?? 'http://127.0.0.1:4401', out = process.argv[3]
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] })
const errors = []
async function person(name, size, touch) {
  const context = await browser.newContext({ viewport: size, hasTouch: touch, isMobile: touch })
  const p = await context.newPage()
  p.setDefaultTimeout(20000)
  p.on('pageerror', e => errors.push(`${name}: ${e.message}`))
  p.typeName = async button => { await p.getByLabel('Your name').fill(name); if (button) await p.locator('dialog').getByRole('button', { name: button }).click() }
  return p
}
const shot = async (p, name) => { if (out) await p.screenshot({ path: `${out}/room-${name}.jpg`, quality: 85 }) }
try {
  const [ann, bo, cy] = await Promise.all([person('Ann', { width: 1280, height: 720 }), person('Bo', { width: 390, height: 844 }, true), person('Cy', { width: 844, height: 390 }, true)])
  await ann.goto(url)
  await ann.getByRole('button', { name: 'Create room' }).click()
  await ann.typeName('Create room')
  await ann.getByRole('button', { name: 'Invite friends' }).waitFor()
  const code = new URL(ann.url()).searchParams.get('room')
  assert.match(code, /^[A-HJ-NP-Z]{4}$/)

  // Bo opens the link, Cy first mistypes the code.
  await bo.goto(`${url}/?room=${code}`)
  await bo.typeName('Join room')
  await bo.getByText('Waiting for Ann to start').waitFor()
  await cy.goto(`${url}/?room=${code === 'QQQQ' ? 'ZZZZ' : 'QQQQ'}`)
  await cy.typeName('Join room')
  await cy.getByRole('heading', { name: 'No such room' }).waitFor()
  await cy.getByRole('button', { name: 'Home' }).click()
  await cy.getByRole('button', { name: 'Join', exact: true }).click()
  await cy.getByLabel('Room code').fill(code.toLowerCase())
  await cy.typeName('Join room')
  await ann.getByRole('listitem').filter({ hasText: 'Cy' }).waitFor()
  assert.equal(await bo.getByRole('button', { name: 'Guess the Doodle' }).count(), 0, 'only the host starts')
  await bo.getByRole('button', { name: 'Send 🔥' }).click()
  await ann.locator('output', { hasText: '🔥' }).waitFor()
  await Promise.all([shot(ann, 'lobby-1280'), shot(bo, 'lobby-390'), shot(cy, 'lobby-844')])
  for (const p of [ann, bo, cy]) {
    const size = await p.locator('.g-stage').evaluate(e => [e.getBoundingClientRect().width, e.scrollWidth])
    assert.ok(size.every(w => Math.abs(w - p.viewportSize().width) <= 1), `the screen is filled and does not slide sideways: ${size}`)
  }
  for (const p of [ann, bo, cy]) for (const b of await p.locator('.r-lobby button').all()) {
    await b.scrollIntoViewIfNeeded()
    const box = await b.boundingBox(), view = p.viewportSize()
    assert.ok(box.width >= 44 && box.height >= 44 && box.x >= 0 && box.x + box.width <= view.width, 'button size')
  }

  await ann.getByRole('button', { name: 'Guess the Doodle' }).click()
  await Promise.all([ann, bo, cy].map(p => p.getByLabel('Your guess').waitFor()))
  await bo.getByLabel('Your guess').fill('sausage')
  await bo.keyboard.press('Enter')
  await ann.locator('text=sausage >> visible=true').first().waitFor()
  assert.equal(await bo.getByLabel('Your guess').inputValue(), '')

  // Bo loses the net for a moment, then reloads the page and gets the same seat back.
  await bo.reload()
  await bo.typeName('Join room')
  await bo.getByLabel('Your guess').waitFor()
  assert.equal(await ann.locator('.g-card').count(), 3, 'no second Bo')
  await cy.getByRole('button', { name: 'Leave' }).click()
  await cy.getByRole('button', { name: 'Create room' }).waitFor()
  await ann.waitForTimeout(4000)
  await Promise.all([shot(ann, 'play-1280'), shot(bo, 'play-390')])
  if (process.argv.includes('--whole')) {
    await Promise.all([ann, bo].map(p => p.getByRole('heading', { name: /win|tie|finished/i }).waitFor({ timeout: 270000 })))
    await Promise.all([shot(ann, 'end-1280'), shot(bo, 'end-390')])
    await ann.getByRole('button', { name: 'Play again' }).click()
    await bo.getByLabel('Your guess').waitFor()
  }
  assert.deepEqual(errors, [])
  console.log('rooms work in three browsers')
} catch (e) {
  for (const [i, c] of browser.contexts().entries()) for (const p of c.pages()) if (out) await p.screenshot({ path: `${out}/room-failed-${i}.jpg` })
  throw e
} finally { await browser.close() }
