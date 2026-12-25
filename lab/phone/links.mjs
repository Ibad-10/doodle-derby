// The title opens Guess the Doodle and Credits, and both lead back. Run: node lab/phone/links.mjs <outdir>
import assert from 'node:assert/strict'
import { chromium } from '../../web/node_modules/playwright/index.mjs'
const b = await chromium.launch({ args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] })
try {
  const p = await b.newPage({ viewport: { width: 390, height: 844 } }), errors = []
  p.on('pageerror', (e) => errors.push(e.message)); p.setDefaultTimeout(20000)
  await p.goto('http://127.0.0.1:4401/')
  await p.getByRole('button', { name: 'Guess the Doodle' }).click()
  await p.getByLabel('Your guess').fill('potato'); await p.keyboard.press('Enter')
  await p.locator('.g-stage').getByText('potato').first().waitFor()
  assert.equal(await p.getByLabel('Your guess').inputValue(), '')
  await p.waitForTimeout(3000); await p.screenshot({ path: process.argv[2] + '/guess-from-title.jpg', quality: 88 })
  await p.getByRole('button', { name: 'Leave' }).click()
  await p.getByRole('button', { name: 'How to play' }).click()
  await p.getByRole('button', { name: 'Credits' }).click()
  await p.getByRole('heading', { name: 'Credits' }).waitFor()
  await p.getByRole('button', { name: 'Back' }).click()
  await p.getByRole('button', { name: 'Play now' }).waitFor()
  assert.deepEqual(errors, []); console.log('Guess the Doodle and Credits open from the title and lead back')
} finally { await b.close() }
