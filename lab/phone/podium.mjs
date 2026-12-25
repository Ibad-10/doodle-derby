// Pictures of the results show at several window sizes. Run: node lab/phone/podium.mjs <outdir>
import { chromium } from '../../web/node_modules/playwright/index.mjs'
const b = await chromium.launch({ args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] }), p = await b.newPage()
for (const [w, h, world] of [[1696, 1294, 'desert'], [1280, 720, 'mountain'], [390, 844, 'desert']]) {
  await p.setViewportSize({ width: w, height: h })
  await p.goto(`http://127.0.0.1:4401/stage.html?scene=results&world=${world}&clean`)
  await p.locator('.rostrum-show.paired').waitFor({ timeout: 40000 }); await p.waitForTimeout(1200)
  await p.screenshot({ path: `${process.argv[2]}/podium-${w}.jpg`, quality: 88 })
}
await b.close()
