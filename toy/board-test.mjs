// node board-test.mjs : the drawing board in one short headless run. Layout at four screen sizes, then every tool,
// fill, undo and redo, clear, ideas, surprise, the clock and the exported PNG. Screenshots go to shots/board-*.png.
import { chromium } from 'playwright'
import fs from 'node:fs'

const base = (process.env.URL || 'http://localhost:5311/') + 'board/'
const results = []
const check = (name, ok, detail = '') => { results.push(ok); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? '  ' + detail : ''}`) }
fs.mkdirSync('shots', { recursive: true })
const browser = await chromium.launch({ headless: true, args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] })
try {
  // ---- layout
  for (const [w, h, touch] of [[1280, 720, false], [960, 540, false], [390, 844, true], [844, 390, true]]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, deviceScaleFactor: 1 })
    const page = await ctx.newPage()
    page.on('pageerror', (e) => console.log('pageerror:', e.message))
    await page.goto(base)
    await page.waitForSelector('.board-sheet canvas')
    await page.waitForTimeout(350)
    const m = await page.evaluate(() => {
      const el = document.scrollingElement, board = document.querySelector('.board').getBoundingClientRect(), sheet = document.querySelector('.board-sheet').getBoundingClientRect()
      const small = [...document.querySelectorAll('.board button, .board-custom')].filter((b) => { const r = b.getBoundingClientRect(); return r.width > 0 && (r.width < 39.5 || r.height < 39.5) }).map((b) => (b.getAttribute('aria-label') || b.textContent) + ' ' + Math.round(b.getBoundingClientRect().width) + 'x' + Math.round(b.getBoundingClientRect().height))
      const strip = document.querySelector('.board-strip'), colours = document.querySelector('.board-colours')
      return { sw: el.scrollWidth, sh: el.scrollHeight, iw: innerWidth, ih: innerHeight, board: [board.left, board.top, board.right, board.bottom].map(Math.round), sheet: Math.round(sheet.width), small,
        stripScrolls: strip.scrollWidth > strip.clientWidth + 1, stripRows: new Set([...strip.querySelectorAll('button')].map((b) => Math.round(b.getBoundingClientRect().top))).size,
        coloursRows: new Set([...colours.children].map((b) => Math.round(b.getBoundingClientRect().top))).size }
    })
    check(`${w}x${h} no scrolling`, m.sw <= m.iw + 1 && m.sh <= m.ih + 1, `page ${m.sw}x${m.sh}, board ${m.board}, sheet ${m.sheet}px`)
    check(`${w}x${h} board inside the screen`, m.board[0] >= 0 && m.board[1] >= 0 && m.board[2] <= m.iw && m.board[3] <= m.ih)
    check(`${w}x${h} touch targets at least 40 px`, m.small.length === 0, m.small.join(', '))
    if (w === 390) check('390x844 tools are one scrolling row under the page', m.stripRows === 1 && m.stripScrolls && m.coloursRows === 1, `rows ${m.stripRows}, scrolls ${m.stripScrolls}, colour rows ${m.coloursRows}`)
    await page.screenshot({ path: `shots/board-${w}x${h}.png` })
    // the ideas tray must open inside the page, with buttons big enough to tap
    await page.click('.board-end button:has-text("Ideas")')
    const tray = await page.evaluate(() => {
      const t = document.querySelector('.board-ideas').getBoundingClientRect(), s = document.querySelector('.board-sheet').getBoundingClientRect()
      const b = [...document.querySelectorAll('.board-ideas button')].map((x) => x.getBoundingClientRect())
      return { inside: t.left >= s.left - 1 && t.right <= s.right + 1 && t.top >= s.top - 1 && t.bottom <= s.bottom + 1, n: b.length, small: b.filter((r) => r.width < 39.5 || r.height < 39.5).length }
    })
    check(`${w}x${h} ideas tray: six outlines inside the page`, tray.inside && tray.n === 6 && tray.small === 0, JSON.stringify(tray))
    await page.screenshot({ path: `shots/board-menu-${w}x${h}.png` })
    await ctx.close()
  }

  // ---- tools
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  page.on('pageerror', (e) => console.log('pageerror:', e.message))
  await page.goto(base)
  await page.waitForSelector('.board-sheet canvas')
  const box = await page.locator('.board-sheet canvas').first().boundingBox()
  const P = (x, y) => [box.x + (x * box.width) / 512, box.y + (y * box.height) / 512]
  const drag = async (pts) => { await page.mouse.move(...P(...pts[0])); await page.mouse.down(); for (const p of pts.slice(1)) await page.mouse.move(...P(...p), { steps: 6 }); await page.mouse.up() }
  const pixel = (x, y) => page.evaluate(([x, y]) => [...document.querySelector('.board-sheet canvas').getContext('2d').getImageData(x, y, 1, 1).data].slice(0, 3), [x, y])
  const white = (c) => c.every((v) => v > 243)
  const near = (c, hex) => [1, 3, 5].every((i, k) => Math.abs(parseInt(hex.slice(i, i + 2), 16) - c[k]) < 26)
  const colour = (name) => page.click(`.board-colours button[aria-label="${name}"]`)
  const pressed = (label) => page.getAttribute(`.board button[aria-label="${label}"]`, 'aria-pressed')

  await page.click('.board-end .board-done')
  check('an empty page is not sent', (await page.evaluate(() => window.__art)) === undefined && (await page.textContent('.board-sheet > b')).length > 0)

  await drag([[60, 60], [150, 60], [150, 150], [60, 150], [60, 60]])
  check('pen draws', !white(await pixel(105, 60)) && white(await pixel(105, 105)))
  await page.keyboard.press('r')
  check('R picks the rectangle', (await pressed('Rectangle')) === 'true')
  await colour('Red')
  await drag([[200, 60], [320, 160]])
  check('rectangle draws', near(await pixel(260, 60), '#df3c39') && near(await pixel(200, 110), '#df3c39') && white(await pixel(260, 110)))
  await page.keyboard.press('c')
  await colour('Blue')
  await drag([[60, 220], [220, 380]])
  check('circle draws', near(await pixel(140, 220), '#2482cd') && near(await pixel(60, 300), '#2482cd') && white(await pixel(140, 300)))
  await page.keyboard.press('l')
  await colour('Green')
  await drag([[300, 220], [460, 380]])
  check('line draws', near(await pixel(380, 300), '#13916e'))
  await page.keyboard.down('Shift')
  await drag([[380, 60], [470, 75]])
  await page.keyboard.up('Shift')
  check('Shift keeps a line straight', near(await pixel(460, 60), '#13916e') && white(await pixel(460, 75)))

  // fill: inside the blue circle, with gold
  await page.keyboard.press('b')
  check('B picks the fill bucket', (await pressed('Fill')) === 'true')
  await colour('Gold')
  await page.mouse.click(...P(140, 300))
  const ms = +(await page.getAttribute('.board-sheet canvas', 'data-fill-ms'))
  check('fill colours the inside only', near(await pixel(140, 300), '#e9b72f') && near(await pixel(100, 260), '#e9b72f') && white(await pixel(30, 300)) && white(await pixel(140, 400)))
  check('fill under 50 ms', ms < 50, `${ms} ms`)
  const pale = await page.evaluate(() => {
    // no pale ring: just inside the circle's stroke nothing may be left near white
    const d = document.querySelector('.board-sheet canvas').getContext('2d').getImageData(0, 0, 512, 512).data
    let n = 0
    for (let a = 0; a < 720; a++) for (const r of [67, 69, 71, 73]) {
      const x = Math.round(140 + r * Math.cos(a / 114.6)), y = Math.round(300 + r * Math.sin(a / 114.6)), i = 4 * (y * 512 + x)
      if (d[i] > 235 && d[i + 1] > 235 && d[i + 2] > 235) n++
    }
    return n
  })
  check('fill leaves no pale ring at the stroke', pale === 0, `${pale} near-white pixels inside the stroke`)
  await page.keyboard.press('Control+z')
  check('Ctrl+Z undoes the fill', white(await pixel(140, 300)) && near(await pixel(140, 220), '#2482cd'))
  await page.keyboard.press('Control+y')
  check('Ctrl+Y redoes it', near(await pixel(140, 300), '#e9b72f'))

  // a box with a 6 px gap in its outline must still hold the fill
  await page.keyboard.press('l')
  await colour('Ink')
  for (const seg of [[[330, 420], [460, 420]], [[460, 420], [460, 490]], [[460, 490], [330, 490]], [[330, 490], [330, 463]], [[330, 447], [330, 420]]]) await drag(seg)
  await page.keyboard.press('b')
  await colour('Pink')
  await page.mouse.click(...P(400, 455))
  check('fill does not leak through a small gap', near(await pixel(400, 455), '#f06ba8') && white(await pixel(250, 455)) && white(await pixel(495, 455)), `gap about 6 px`)

  // eraser, sizes, mirror
  await page.keyboard.press('e')
  await page.keyboard.press(']')
  await page.keyboard.press(']')
  check('] makes the pen bigger', (await pressed('Size 4')) === 'true')
  await drag([[250, 40], [250, 90]])
  check('eraser rubs out', white(await pixel(250, 60)))
  await page.keyboard.press('[')
  check('[ makes it smaller', (await pressed('Size 3')) === 'true')
  await page.keyboard.press('p')
  await colour('Purple')
  await page.click('.board button[aria-label="Mirror"]')
  await drag([[40, 400], [40, 480]])
  check('mirror draws both sides', near(await pixel(40, 440), '#8a56c2') && near(await pixel(472, 440), '#8a56c2'))
  await page.click('.board button[aria-label="Mirror"]')
  await page.mouse.move(...P(256, 256))
  const ring = await page.evaluate(() => { const r = document.querySelector('.board-ring'); return [getComputedStyle(r).display, Math.round(r.getBoundingClientRect().width)] })
  check('round size preview follows the pointer', ring[0] === 'block' && ring[1] > 8, `${ring[1]} px wide`)
  await page.screenshot({ path: 'shots/board-tools.png' })

  // clear and undo clear
  await page.click('.board-clear')
  check('clear empties the page', white(await pixel(140, 300)) && (await page.textContent('.board-clear')) === 'Undo clear')
  await page.click('.board-clear')
  check('one tap brings it back', near(await pixel(140, 300), '#e9b72f') && (await page.textContent('.board-clear')) === 'Clear')

  // ideas: a guide to trace that is never part of the picture
  await page.click('.board-end button:has-text("Ideas")')
  await page.click('.board-ideas button:has-text("Car")')
  const guide = await page.evaluate(() => { const d = document.querySelector('.board-guide').getContext('2d').getImageData(0, 0, 512, 512).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) n++; return n })
  check('an idea shows a faint outline to trace', guide > 400, `${guide} guide pixels`)
  await page.screenshot({ path: 'shots/board-idea.png' })
  const clock = parseInt(await page.textContent('.board-clock strong'))
  await page.click('.board-clock button')
  check('+30 s adds time', parseInt(await page.textContent('.board-clock strong')) >= clock + 28)

  // export
  await page.click('.board-end .board-done')
  await page.waitForFunction(() => window.__art, null, { timeout: 8000 })
  const out = await page.evaluate(async () => {
    const art = window.__art, im = new Image()
    im.src = art.doodle
    await im.decode()
    const c = document.createElement('canvas'); c.width = im.width; c.height = im.height
    const g = c.getContext('2d'); g.drawImage(im, 0, 0)
    const px = (x, y) => [...g.getImageData(x, y, 1, 1).data]
    return { head: art.doodle.slice(0, 22), w: im.width, h: im.height, colors: art.colors, corner: px(3, 3), fill: px(140, 300), guide: px(110, 290), box: px(400, 455) }
  })
  check('export is one 512x512 PNG on white', out.head === 'data:image/png;base64,' && out.w === 512 && out.h === 512 && out.corner.every((v) => v === 255), `${out.w}x${out.h}, corner ${out.corner}`)
  check('export holds the drawing and not the guide', near(out.fill, '#e9b72f') && near(out.box, '#f06ba8'), `fill ${out.fill.slice(0, 3)}`)
  check('colours used are reported', out.colors.includes('#df3c39') && out.colors.includes('#e9b72f') && !out.colors.includes('#ffffff'), out.colors.join(' '))
  fs.writeFileSync('shots/board-export.png', Buffer.from((await page.evaluate(() => window.__art.doodle)).split(',')[1], 'base64'))

  // surprise me, on a fresh page
  await page.goto(base)
  await page.waitForSelector('.board-sheet canvas')
  await page.click('.board-end button:has-text("Surprise")')
  const inks = await page.evaluate(() => { const d = document.querySelector('.board-sheet canvas').getContext('2d').getImageData(0, 0, 512, 512).data; const set = new Set(); let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] < 240 || d[i + 1] < 240 || d[i + 2] < 240) { n++; set.add((d[i] >> 5) + ',' + (d[i + 1] >> 5) + ',' + (d[i + 2] >> 5)) } return [n, set.size] })
  check('Surprise me draws a creature in colour', inks[0] > 8000 && inks[1] >= 2, `${inks[0]} inked pixels, ${inks[1]} colour bands`)
  await page.screenshot({ path: 'shots/board-surprise.png' })
  await page.keyboard.press('Control+z')
  check('one undo takes the surprise back', white(await pixel(256, 300)) && white(await pixel(120, 300)))

  // every idea, drawn by Surprise me: the colour must stay inside the creature
  const sheets = []
  for (let k = 0; k < 6; k++) {
    await page.goto(base)
    await page.waitForSelector('.board-sheet canvas')
    await page.evaluate((k) => { let n = 0; Math.random = () => (n++ ? ((n * 0.37) % 1) : (k + 0.5) / 6) }, k)
    await page.click('.board-end button:has-text("Surprise")')
    const ink = await page.evaluate(() => { const d = document.querySelector('.board-sheet canvas').getContext('2d').getImageData(0, 0, 512, 512).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] < 240 || d[i + 1] < 240 || d[i + 2] < 240) n++; return n })
    const edges = [await pixel(4, 4), await pixel(507, 4), await pixel(4, 507), await pixel(507, 507), await pixel(256, 30)]
    check(`idea ${k + 1} is filled inside its outline only`, edges.every(white) && ink > 6000 && ink < 150000, `${ink} inked pixels`)
    sheets.push(await page.evaluate(() => document.querySelector('.board-sheet canvas').toDataURL()))
  }
  // keep them as test doodles for the toy: what the board exports is what the toy must read
  sheets.forEach((s, k) => fs.writeFileSync(`doodles/idea-${['camel', 'penguin', 'car', 'snake', 'spider', 'dinosaur'][k]}.png`, Buffer.from(s.split(',')[1], 'base64')))
  await page.setViewportSize({ width: 960, height: 660 })
  await page.setContent(`<body style="margin:0;background:#888;display:grid;grid-template-columns:repeat(3,320px)">${sheets.map((s) => `<img src="${s}" width="316" height="316" style="margin:2px">`).join('')}</body>`)
  await page.screenshot({ path: 'shots/board-ideas-all.png' })
} finally {
  await browser.close()
}
const bad = results.filter((r) => !r).length
console.log(bad ? `FAILED: ${bad} of ${results.length} checks` : `all ${results.length} checks passed`)
process.exit(bad ? 1 : 0)
