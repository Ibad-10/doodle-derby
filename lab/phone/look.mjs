// Phone check of the solo game on recorded data: node lab/phone/look.mjs <origin> <tag>
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
const { chromium } = createRequire(new URL('../../web/package.json', import.meta.url))('playwright')
const [origin, tag] = process.argv.slice(2), dir = new URL(`./shots/${tag}/`, import.meta.url); mkdirSync(dir, { recursive: true })
const b = await chromium.launch({ headless: true, args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] })
const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })
const p = await c.newPage(); p.on('dialog', (d) => d.accept()); p.on('pageerror', (e) => console.log('ERROR', e.message)); let bytes = 0; p.on('response', async (r) => { bytes += Number(r.headers()['content-length'] || 0) })
const shot = async (n) => {
  await p.waitForTimeout(700); await p.screenshot({ path: decodeURIComponent(new URL(n + '.jpg', dir).pathname.slice(1)), type: 'jpeg', quality: 70 })
  const info = await p.evaluate(() => {
    const W = innerWidth, H = innerHeight, bad = [], out = []
    for (const e of document.querySelectorAll('button,a,input,[role=button]')) { const r = e.getBoundingClientRect(); if (!r.width || getComputedStyle(e).visibility === 'hidden') continue; const n = (e.getAttribute('aria-label') || e.innerText || e.className || e.tagName).trim().slice(0, 18); if (r.width < 44 || r.height < 44) bad.push(`${n} ${r.width | 0}x${r.height | 0}`); if (r.left < -2 || r.right > W + 2 || r.bottom > H + 2 || r.top < -2) out.push(n) }
    const small = new Set(); for (const e of document.querySelectorAll('body *')) if (e.childNodes.length && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) { const f = parseFloat(getComputedStyle(e).fontSize); if (f < 13 && e.getClientRects().length) small.add(f) }
    const cv = [...document.querySelectorAll('canvas')].map((e) => e.getBoundingClientRect()).map((r) => `${r.width | 0}x${r.height | 0}`)
    return { small_buttons: bad, off_screen: out, tiny_text: [...small], canvases: cv, words: document.body.innerText.split(/\s+/).length }
  }); console.log(n, JSON.stringify(info))
}
const tap = async (re, t = 9000) => { const l = p.getByRole('button', { name: re }).first(); await l.waitFor({ timeout: t }); await l.click({ timeout: 4000 }) }
try {
  await p.goto(origin); await p.waitForTimeout(2500); console.log('bytes', (bytes / 1e6).toFixed(1), 'MB'); await shot('1-title')
  await tap(/^play/i); await p.waitForTimeout(1500); await shot('2-riddle')
  await p.locator('button', { hasText: /draw/i }).first().click(); await p.waitForTimeout(1200); await shot('3-draw')
  const box = await p.locator('canvas').evaluateAll((l) => l.map((e) => e.getBoundingClientRect()).map((r) => ({ x: r.x, y: r.y, width: r.width, height: r.height })).filter((r) => r.y >= 0 && r.width < 390.5).sort((a, b) => b.width * b.height - a.width * a.height)[0])
  if (box) { const at = (u, v) => [box.x + box.width * u, box.y + box.height * v]; for (const l of [[[.25, .45], [.7, .45], [.7, .62], [.25, .62], [.25, .45]], [[.32, .62], [.32, .85]], [[.62, .62], [.62, .85]], [[.7, .45], [.82, .3]]]) { await p.mouse.move(...at(...l[0])); await p.mouse.down(); for (const q of l.slice(1)) await p.mouse.move(...at(...q), { steps: 8 }); await p.mouse.up() } }
  await shot('4-drawn'); await tap(/done|train|ready/i); await p.waitForTimeout(3500); await shot('5-training')
  await tap(/race|start/i, 40000).catch(() => {}); await p.waitForTimeout(5500); await shot('6-race')
} catch (e) { console.log('STOPPED', e.message.split('\n')[0]); await shot('stopped') } finally { await b.close() }
