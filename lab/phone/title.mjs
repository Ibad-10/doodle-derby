import { createRequire } from 'node:module'
const { chromium } = createRequire(new URL('../../web/package.json', import.meta.url))('playwright')
const b = await chromium.launch({ args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] })
const p = await b.newPage({ viewport: { width: 1280, height: 720 } }); p.on('pageerror', (e) => console.log('ERROR', e.message))
await p.goto('http://127.0.0.1:4401/'); await p.waitForSelector('.parade.running', { timeout: 30000 }).catch(() => console.log('parade not running')); await p.waitForTimeout(4000)
await p.screenshot({ path: 'lab/phone/shots/title-wide.jpg', type: 'jpeg', quality: 75 }); await p.getByRole('button', { name: 'Play now' }).click(); await p.waitForTimeout(800); console.log('play works', await p.getByRole('button', { name: /draw/i }).count()); await b.close()
