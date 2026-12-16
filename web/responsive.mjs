// Every button must be fully on screen, and nothing may scroll sideways. Run: node responsive.mjs http://127.0.0.1:4180
import { mkdir, readFile } from 'node:fs/promises'
process.env.PLAYWRIGHT_BROWSERS_PATH ??= '0'
const { chromium } = await import('playwright')
const url = process.argv[2] || 'http://127.0.0.1:4180'
const sizes = [
  [1920, 1080],
  [1280, 720],
  [1280, 528],
  [1024, 422],
  [853, 352],
  [1024, 768],
  [820, 1180],
  [430, 932],
  [390, 844],
  [360, 640],
  [844, 390],
  [667, 375],
]
await mkdir('node_modules/shots/responsive', { recursive: true })
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
let bad = 0
const workshop = JSON.parse(await readFile('public/fixtures/workshop.json', 'utf8'))
workshop.events.forEach((e) => (e.t *= 0.04))
for (const phone of [false, true]) {
  const group = sizes.filter(([w]) => (w < 900 && w !== 853) === phone)
  const [width, height] = group[0]
  const ctx = await browser.newContext({
    viewport: { width, height },
    hasTouch: phone,
    isMobile: phone,
    reducedMotion: 'reduce',
  })
  const p = await ctx.newPage()
  // The daily riddle is stubbed so this check spends no credit.
  await p.route('**/riddle', (r) =>
    r.fulfill({
      json: {
        id: 'lake',
        text: 'The well is two hot hills away, and beyond it the floor turns to glass. Your cousin on the far side has the last mince pie.',
        track: [
          ['sand', 14],
          ['ice', 12],
        ],
      },
    }),
  )
  await p.route(/modal\.run\/(?!riddle)/, (r) => r.abort())
  await p.route('**/fixtures/workshop.json', (r) => r.fulfill({ json: workshop }))
  await p.goto(url)
  await p.waitForTimeout(1200)
  const check = async (name) => {
    for (const [width, height] of group) {
      await p.setViewportSize({ width, height })
      await p.waitForTimeout(130)
      const out = await p.evaluate(() => {
        const W = innerWidth,
          H = innerHeight,
          list = []
        if (visualViewport.scale < 0.99) list.push(`unexpected zoom: ${visualViewport.scale}`)
        for (const b of document.querySelectorAll('button')) {
          const r = b.getBoundingClientRect()
          if (!r.width || getComputedStyle(b).visibility === 'hidden') continue
          const label = (b.innerText || b.ariaLabel || '?').trim().slice(0, 20)
          if (r.left < -1 || r.top < -1 || r.right > W + 1 || r.bottom > H + 1)
            list.push(`"${label}" off screen`)
          else if (matchMedia('(pointer:coarse)').matches && Math.min(r.width, r.height) < 43.9)
            list.push(`"${label}" only ${Math.round(Math.min(r.width, r.height))}px`)
        }
        if (document.documentElement.scrollWidth > W + 1) list.push('scrolls sideways')
        return list
      })
      bad += out.length
      console.log(
        `${out.length ? 'FAIL' : 'ok  '} ${width}x${height} ${name}${out.length ? ': ' + out.join(', ') : ''}`,
      )
      await p.screenshot({ path: `node_modules/shots/responsive/${name}-${width}x${height}.png` })
    }
  }
  const press = async (name) => {
    await p
      .getByRole('button', { name })
      .first()
      .evaluate((b) => b.click())
    await p.waitForTimeout(1300)
  }
  try {
    await check('title')
    await press(/play/i)
    await check('riddle')
    await press(/start drawing/i)
    await check('draw')
    await p.locator('.sheet canvas').click()
    await press(/^Done$/)
    await p.getByText('Your gears').waitFor()
    await check('notebook')
    await press(/^Race$/)
    await p.getByText('Start race').waitFor()
    await check('controls')
    await press(/start race/i)
    await p.locator('.surface').waitFor()
    await check('race')
    await p.keyboard.down('w')
    await p.keyboard.down('Shift')
    await p.locator('.surface').filter({ hasText: /ice/i }).waitFor({ timeout: 90000 })
    await p.keyboard.press('Digit2')
    await p.locator('.results').waitFor({ timeout: 120000 })
    await check('results')
  } catch (e) {
    bad++
    console.log(`FAIL ${width}x${height} ${e.message.split('\n')[0]}`)
  }
  await ctx.close()
}
await browser.close()
console.log(bad ? `${bad} problems` : 'all sizes fine')
process.exit(bad ? 1 : 0)
