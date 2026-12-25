// Finds what is wider than a phone's screen. Run: node lab/phone/wide.mjs
import { chromium } from '../../web/node_modules/playwright/index.mjs'
const b = await chromium.launch({ args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] })
await Promise.all([[390, 844], [844, 390]].flatMap(([width, height]) => ['/', '/guess.html?room=5', '/guess.html', 'lobby'].map(async (path) => {
  const c = await b.newContext({ viewport: { width, height }, isMobile: true, hasTouch: true }), p = await c.newPage()
  p.setDefaultTimeout(25000)
  await p.goto('http://127.0.0.1:4401' + (path === 'lobby' ? '/' : path))
  if (path === 'lobby') {
    await p.getByRole('button', { name: 'Create room' }).click()
    await p.locator('dialog').getByRole('button', { name: 'Create room' }).click()
    await p.getByRole('button', { name: 'Invite friends' }).waitFor()
  }
  await p.waitForTimeout(1500)
  console.log(width, path, await p.evaluate((width) => ({ inner: innerWidth, scale: visualViewport.scale, doc: document.documentElement.scrollWidth,
    wide: [...document.querySelectorAll('body *')].filter((e) => e.getBoundingClientRect().right > width + 1 || e.scrollWidth > width + 1).slice(0, 8).map((e) => `${e.tagName}.${e.getAttribute('class')} r${Math.round(e.getBoundingClientRect().right)} w${e.scrollWidth} ${getComputedStyle(e).position}`) }), width))
})))
await b.close()
