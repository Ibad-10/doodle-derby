// Frame times of one race on a slowed processor, from a built copy. Run: node lab/phone/speed.mjs <built folder> [course] [slowdown] [css to try]
import { chromium } from '../../web/node_modules/playwright/index.mjs'
import { preview } from '../../web/node_modules/vite/dist/node/index.js'
const [folder, course = 'mountain', slow = '4', css = ''] = process.argv.slice(2)
const s = await preview({ root: folder, build: { outDir: folder }, logLevel: 'error', preview: { host: '127.0.0.1', port: 0 } })
const b = await chromium.launch({ args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio'] })
const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true })).newPage()
await p.addInitScript(() => { window.programs = 0; const link = WebGL2RenderingContext.prototype.linkProgram; WebGL2RenderingContext.prototype.linkProgram = function (x) { window.programs++; return link.call(this, x) }; window.sizes = 0; for (const k of ['width', 'height']) { const d = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, k); Object.defineProperty(HTMLCanvasElement.prototype, k, { ...d, set(v) { window.sizes++; d.set.call(this, v) } }) } })
const cdp = await p.context().newCDPSession(p)
// Slow from the first moment: the game measures the phone while it loads.
await cdp.send('Emulation.setCPUThrottlingRate', { rate: +slow })
const opened = Date.now()
await p.goto(`${s.resolvedUrls.local[0]}race.html?stats&course=${course}`)
await p.getByRole('button', { name: 'Start race' }).click({ timeout: 60000 })
console.log(`start card after ${((Date.now() - opened) / 1000).toFixed(1)} s`)
if (css) await p.addStyleTag({ content: css })
await p.waitForFunction(() => window.heat?.clock > 3, null, { timeout: 40000 })
const r = await p.evaluate(() => new Promise((done) => { const t = [], long = [], start = performance.now(), from = window.sizes; let last = start; const f = (n) => { t.push(n - last); if (n - last > 120) long.push(`${((n - start) / 1000).toFixed(1)}s:${(n - last).toFixed(0)}ms/q${document.querySelector('.race canvas')?.dataset.frame?.split(',').at(-1)}/${window.programs}/${window.heat ? window.heat.clock.toFixed(1) : "none"}`); last = n; n - start < 12000 ? requestAnimationFrame(f) : done({ t: t.slice(5), sizes: window.sizes - from, long }) }; requestAnimationFrame(f) }))
const a = r.t.toSorted((x, y) => x - y), at = (q) => a[Math.floor(a.length * q)].toFixed(0)
console.log(`${folder.split(/[\\/]/).pop()} ${course} x${slow}: ${(a.length / 12).toFixed(1)} a second; middle ${at(.5)} p95 ${at(.95)} worst ${a.at(-1).toFixed(0)} ms; over 100 ms: ${a.filter((x) => x > 100).length}; canvas resized ${r.sizes} times\n   freezes (when:length/quality/shaders so far/race clock, below 0 is before GO): ${r.long.join('  ')}`)
await b.close(); await s.close(); process.exit()
