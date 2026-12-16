// Quick look at the current draw screen DOM. usage: node peek.mjs
import { launch, page, btn, shot, sleep } from './lib.mjs'
const b = await launch()
const { p } = await page(b)
await btn(p, 'Play').click()
await btn(p, 'Start drawing').click({ timeout: 20000 })
await sleep(1500)
await shot(p, 'peek-draw')
console.log(await p.evaluate(() => [...document.querySelectorAll('canvas')].map((c) => c.parentElement.className + ' > canvas ' + c.width + 'x' + c.height).join('\n')))
console.log((await p.getByRole('button').allInnerTexts()).join(' | '))
console.log(await p.evaluate(() => [...document.querySelectorAll('button[aria-label]')].map((b) => b.getAttribute('aria-label')).join(', ')))
await b.close()
