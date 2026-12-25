import assert from 'node:assert/strict'
import { mkdir, stat, writeFile } from 'node:fs/promises'
import { gzipSync } from 'node:zlib'
import { chromium } from 'playwright'
import { build, createServer } from 'vite'

// Exercise the same scene and scale models as the tour, with a deterministic clock.
const stage = process.argv[2] ?? 'craft'
assert.ok(['before', 'draft', 'after', 'craft', 'proof', 'budget', 'ground-before', 'ground-draft', 'ground-after', 'lands-draft', 'lands'].includes(stage))
const lands = stage.startsWith('lands')
const ground = stage.startsWith('ground-')
const folder = lands ? '../agents/lands/shots' : ground ? '../agents/ground/shots' : process.env.WORLDS_PHOTOS || 'tools/photos'
const prefix = ground ? stage : `toys-${stage}`
await mkdir(folder, { recursive: true })
if (stage === 'after' || stage === 'craft' || stage === 'lands') {
  const bundle = await build({ envDir: false, logLevel: 'error', build: {
    write: false, lib: { entry: 'src/course/scene/index.tsx', formats: ['es'] },
    rolldownOptions: { external: ['three', 'react', 'react/jsx-runtime', '@react-three/fiber'] },
  } })
  const bytes = Buffer.from([bundle].flat().flatMap(b => b.output.map(o => o.code)).join(''))
  console.log(`Scene: ${bytes.length} built, ${gzipSync(bytes).length} gzip`)
  if (lands) {
    const files = [bundle].flat().flatMap(b => b.output)
    const base = (await stat('public/assets/toys/course.glb')).size
    const runners = (await stat('public/assets/toys/runners.glb')).size
    for (const id of ['jungle','candy']) {
      const other = id === 'jungle' ? 'candy' : 'jungle'
      const chunk = files.find(f => f.facadeModuleId?.endsWith(`/${id}.ts`))
      assert.ok(chunk, `${id} must load separately`)
      const size = base + Buffer.byteLength(files.filter(f => !f.facadeModuleId?.endsWith(`/${other}.ts`)).map(f => f.code).join(''))
      console.log(`${id}: ${Buffer.byteLength(chunk.code)} lazy bytes; ${size} with scene and course; ${size+runners} including tour bodies`)
      assert.ok(size + runners <= 1200000)
    }
  }
}
const server = await createServer({
  envDir: false, cacheDir: lands ? '../agents/lands/.cache' : 'tools/worlds-cache/node_modules/.vite', server: { hmr: false, host: '127.0.0.1' },
  plugins: [{
    name: 'photo-table', enforce: 'pre',
    transform(code, id) {
      if (id.endsWith('/course/scene/index.tsx')) return code + '\nexport { build, T }'
      if (id.endsWith('/src/worlds.tsx')) return code.replace(/^createRoot\(document.*$/m, 'export { pack, runnersReady, splash }\nif (location.search) $&')
    },
  }],
})
let browser
try {
  await server.listen()
  browser = await chromium.launch({ args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] })
  const page = await browser.newPage()
  const errors = []
  if (lands) page.on('request', req => {
    if (req.url().includes('/assets/worlds/')) errors.push(`Unexpected landscape download: ${req.url()}`)
  })
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
  await page.exposeFunction('save', async (name, url) => {
    await writeFile(`${folder}/${prefix}-${name}.jpg`, Buffer.from(url.split(',')[1], 'base64'))
  })
  await page.goto(server.resolvedUrls.local[0] + 'worlds.html')
  const results = await page.evaluate(async stage => {
    const { build, T } = await import('/src/course/scene/index.tsx')
    const { pack, runnersReady, splash } = await import('/src/worlds.tsx')
    const { toysReady } = await import('/src/course/scene/models.ts')
    const skins = await runnersReady
    if (!skins) throw Error('Runner GLB failed to load')
    const { road, COURSES, STARTS } = await import('/src/course/course.js')
    const { mix } = await import('/src/course/mix.js')
    const { follow } = await import('/src/course/scene/follow.ts')
    const { dispose } = await import('/src/course/scene/clay.ts')
    const gl = new T.WebGLRenderer({ antialias: true })
    gl.shadowMap.enabled = true
    gl.shadowMap.type = T.PCFShadowMap
    const camera = new T.PerspectiveCamera(60, 1, .1, 240)
    const sheet = document.createElement('canvas'), c = sheet.getContext('2d')
    function tile(x, y, w, h, label) {
      c.drawImage(gl.domElement, x, y, w, h)
      c.fillStyle = '#202940'
      c.font = 'bold 15px sans-serif'
      c.fillRect(x, y, c.measureText(label).width + 16, 23)
      c.fillStyle = '#fff8df'
      c.fillText(label, x + 8, y + 17)
    }
    const kits = {}
    function setup(r, level, alone) {
      const models = kits[r.course.id]
      const scene = new T.Scene(), course = build(r, level, undefined, models)
      scene.add(course.root)
      const bodies = pack(level, skins, r.course.id === 'mountain')
      if (!alone) scene.add(bodies)
      const racers = alone ? [] : STARTS.map(side => ({ side, s: 0 }))
      function draw(s, time, width, height, close, cheer = 0) {
        if (gl.domElement.width !== width || gl.domElement.height !== height) gl.setSize(width, height)
        const { eye, target, fov } = follow(r, s, width < height)
        camera.position.set(...eye)
        camera.lookAt(...target)
        if (close) {
          const p = r.at(close.s, close.side)
          camera.position.set(p.x - close.back, p.z + close.up, -p.y + close.back * (close.angle ?? .28))
          camera.lookAt(p.x, p.z + close.aim, -p.y)
        }
        camera.fov = close ? close.fov : fov
        camera.aspect = width / height
        camera.updateProjectionMatrix()
        for (const [i, racer] of racers.entries()) {
          racer.s = s + Math.min(1, s / 4, Math.max(-.4, (r.length - 4 - s) / 6)) * [0, 3, 1.4, 2, 4][i]
          const p = r.at(racer.s, racer.side)
          bodies.children[i].position.set(p.x, p.y, p.z)
          bodies.children[i].rotation.set(0, -Math.atan(p.slope), p.yaw, 'ZYX')
          splash(r, bodies.children[i], racer.s, time)
        }
        camera.updateMatrixWorld()
        course.update(camera, time, racers, cheer)
        gl.render(scene, camera)
        return gl.info.render
      }
      return { draw, get ready() { return course.ready }, end() { dispose(course.root); dispose(bodies) } }
    }
    if (stage.startsWith('lands')) {
      const results = []
      const worlds = stage === 'lands' ? ['jungle','candy','desert','mountain'] : ['jungle','candy']
      for (const id of worlds) {
        const original = id === 'desert' || id === 'mountain'
        kits[id] = await toysReady(id)
        if (original ? !kits[id]?.Shale : !kits[id]?.Tree || kits[id].Shale) throw Error(`Wrong kit: ${id}`)
        if (!original) for (const {name} of performance.getEntriesByType('resource')) {
          if (name.includes('/assets/ground/') || id === 'jungle' && name.includes('/scene/candy.ts')) throw Error(`Early download: ${name}`)
        }
        const fixed = road(COURSES[id])
        const shots = [[0,0], ...fixed.obstacles.slice(0,5).map(o => [o.s-4,
          ({boulder:1.53, pots:.25, logs:.6, geyser:2.79, beetle:5.37, buckets:1.87, cart:2.55, boots:.96, lift:2.18, zipper:2.6, plough:2.16})[o.kind]]),
          [fixed.length-12,38], [fixed.length-4,42]]
        const ride = setup(fixed,2,false)
        ride.draw(0,0,390,844)
        if (!await ride.ready) throw Error(`Missing ground: ${id}`)
        for (const [width,height] of [[390,844],[844,390],[1280,720]]) {
          const cols = width === 390 ? 4 : 2
          sheet.width = cols*width
          sheet.height = 8/cols*height
          for (const [i,[s,t]] of shots.entries()) {
            ride.draw(s,t,width,height)
            tile(i%cols*width,Math.floor(i/cols)*height,width,height,`${id} ${s}m`)
          }
          await window.save(`${id}-${width}`,sheet.toDataURL('image/jpeg',.95))
        }
        ride.end()
        for (const seed of !original && stage === 'lands' ? ['fixed', 1, 42, 2026] : ['fixed']) {
          const r = seed === 'fixed' ? fixed : road(mix(id,seed))
          for (const level of original ? [2] : [2,0]) {
            const run = setup(r,level,false)
            let triangles = 0, calls = 0, peak = 0
            for (const [w,h] of [[390,844],[844,390],[1280,720]]) {
              for (let s = 0; s <= r.length+5; s += stage === 'lands' ? 1 : 4) {
                const info = run.draw(s,s/2.5,w,h,null,Math.floor(s/12))
                if (info.triangles > triangles) peak = s
                triangles = Math.max(triangles,info.triangles)
                calls = Math.max(calls,info.calls)
              }
            }
            results.push({id,seed,level,triangles,calls,peak})
            run.end()
          }
        }
      }
      gl.dispose()
      return results
    }
    for (const id of Object.keys(COURSES)) kits[id] = await toysReady(id)
    if (!kits.desert?.Shale) throw Error('A GLB failed to load')
    if (stage.startsWith('ground-')) {
      for (const id of ['desert', 'mountain']) {
        const snow = id === 'mountain'
        const r = road({ ...COURSES[id], start: 0,
          sections: [[31,0,0,snow ? 'snow' : 'sand'], [12,0,0,snow ? 'ice' : 'mud'], [42,0,0,snow ? 'snow' : 'sand']],
          obstacles: snow ? [{ kind: 'boots', s: 51 }, { kind: 'plough', s: 69 }] : [] })
        const tour = setup(road(COURSES[id]), 2, false), detail = setup(r, 2, true)
        for (const view of [tour, detail]) view.draw(0, 0, 390, 844)
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
        if (!(await Promise.all([tour.ready, detail.ready])).every(Boolean)) throw Error('Missing ground texture')
        sheet.width = 1670
        sheet.height = 1564
        for (let i = 1; i <= 16; i++) tour.draw(i * .5, i / 5, 390, 844)
        tile(0,0,390,844,'390 x 844')
        tour.draw(8, 3.2, 844, 390)
        tile(390,0,844,390,'844 x 390')
        tour.draw(snow ? 54 : 48, 21, 1280, 720)
        tile(390,390,806,454,'1280 x 720')
        detail.draw(25, 4, 864, 844, { s:31, side:0, back:4.8, up:3, aim:0, angle:.33, fov:54 })
        tile(1234,0,436,426,'transition')
        detail.draw(10, 4, 948, 836, { s:13, side:7.8, back:6.5, up:2.6, aim:1.3, angle:.6, fov:48 })
        tile(1196,426,474,418,'verge')
        for (const [i, [s,t,label]] of (snow ? [[51,.96,'stamp'],[51,0,'raised'],[69,2.16,'sweep'],[69,3.46,'return']] :
          [[9,1,'sand'],[22,1,'plants'],[36,1,'mud'],[56,1,'canyon']]).entries()) {
          detail.draw(s-5,t,1044,450,{ s, side:snow ? 2.4 : i%2 ? -7.8 : 0, up:snow ? 2.7 : 2.2,
            back:snow ? 6.5 : 5, aim:snow ? (i===0 ? 1.6 : i===2 ? .9 : 3) : i%2 ? 1.3 : 0, angle:.54, fov:39 })
          tile(i%2*835,844+Math.floor(i/2)*360,835,360,label)
        }
        await window.save(id, sheet.toDataURL('image/jpeg', .96))
        tour.end()
        detail.end()
      }
      gl.dispose()
      return []
    }
    const before = stage === 'before'
    const times = {
      pots: [0, .86, 1.57], cart: [1, 2.55, 3.1], boulder: [.83, 1.5, 2.4], geyser: [.95, 1.19, 1.63],
      beetle: [0, 2.16, 2.42], buckets: [.93, 1.83, 2.28], boots: [0, .68, .96], logs: [0, .65, 1.4],
      lift: [0, 2.18, 3.26], zipper: [0, 2.14, 2.6], plough: [0, 2.16, 3.68], snowball: [1, 4.95, 6.19],
    }
    if (stage !== 'budget') for (const [id, course] of Object.entries(COURSES)) {
      sheet.width = 4 * 440
      sheet.height = 6 * 256
      const kinds = new Set(course.obstacles.map(o => o.kind))
      let row = 0
      for (const kind of kinds) {
        const r = road({ ...course, sections: [[64, 0, 0, course.sections[0][3]]], obstacles: [{ kind, s: 31 }] })
        const { draw, end } = setup(r, 2, true)
        for (const [i, t] of (before ? [0, kind === 'snowball' ? 6 : .77] : times[kind]).entries()) {
          const single = ['cart', 'boulder', 'lift', 'snowball', 'beetle'].includes(kind)
          const tall = ['lift', 'buckets', 'boots'].includes(kind)
          const p = before ? null : (await import('/src/course/obstacles.js')).pose(r.obstacles[0], t)[0].position
          const close = { s: single || kind === 'plough' ? p[0] : 31,
            side: single || kind === 'plough' ? p[1] : kind === 'buckets' || kind === 'boots' ? 2.4 : kind === 'zipper' ? p[1] : 0,
            up: tall ? 4.1 : 2.45, back: tall ? 7.9 : single ? 5.4 : 6.3,
            aim: tall ? 2.8 : kind === 'plough' ? p[2] : 1, fov: single && !tall ? 32 : 46,
            angle: [-.37,.03,.49][i] }
          if (kind === 'buckets' && !i) Object.assign(close, { back: 5, aim: 4.37 })
          if (kind === 'buckets' && i === 2) Object.assign(close, { back: 4.6, aim: .45, up: 1.48, side: 3.6 })
          if (kind === 'logs') Object.assign(close, { back: 8, aim: 2.7, up: 4.4 })
          if (kind === 'zipper') Object.assign(close, { angle: .7, aim: .3, up: 3.7, back: 4.5 })
          if (kind === 'plough') Object.assign(close, { back: 7.4, angle: i === 1 ? .22 : .75, up: 3.8 })
          if (kind === 'boots' && i === 2) Object.assign(close, { side: 3.6, back: 4.1, up: 1.4, aim: .95, angle: .68 })
          draw(26, t, 880, 512, close)
          tile(i * 440, row * 256, 440, 256, `${kind} ${t}s`)
          if (i === 1) {
            draw(26, t, 880, 512)
            tile(3 * 440, row * 256, 440, 256, `race ${t}s`)
          }
        }
        end()
        row++
      }
      await window.save(id, sheet.toDataURL('image/jpeg', .94))
    }
    if (stage !== 'budget') {
      sheet.width = 1440
      sheet.height = 768
      const sample = road({ ...COURSES.desert, sections: [[64,0,0,'sand']], obstacles: [{ kind: 'buckets', s: 31 }] })
      const tour = setup(sample, 2, false)
      for (const [i, [s,t]] of [[0,0],[29,2.29],[29.5,2.57],[30,3.48],[31,4.22],[58,19]].entries()) {
        tour.draw(s, t, 960, 768, i === 5 ? { s: 61.4, side: 7, up: 2.2, aim: 1.27, back: 4.8, angle: 1, fov: 33 } :
          { s: s + (i ? 2.18 : .3), side: i ? 2.65 : 0, up: i ? 1.52 : 3.4, aim: .68,
            back: i ? 4.15 : 7.6, fov: 49, angle: -.43 })
        tile(i % 3 * 480, Math.floor(i/3)*384, 480, 384, ['line-up','splash','fresh','fading','last drops','stands'][i])
      }
      await window.save('details', sheet.toDataURL('image/jpeg', .95))
      tour.end()
    }
    const results = []
    sheet.width = 3 * 464 + 272
    sheet.height = 6 * 287
    c.fillStyle = '#202940'
    c.fillRect(0, 0, sheet.width, sheet.height)
    let row = 0
    if (!before) for (const id of ['desert', 'mountain']) {
      for (const seed of id === 'desert' ? [16479, 29842, 71883] : [20471, 125, 8997]) {
        const r = road(mix(id, seed))
        for (const level of [2, 0]) {
          const ride = setup(r, level, false)
          const { draw, end } = ride
          draw(0, 0, 390, 844)
          if (!await ride.ready) throw Error(`Ground did not load: ${id} level ${level}`)
          let triangles = 0, calls = 0, peak = 0
          for (const [width, height] of [[390, 844], [844, 390], [1280, 720]]) {
            for (let s = 0; s <= r.length + 5; s += ['draft','proof'].includes(stage) ? 4 : 1) {
              const info = draw(s, s / 2.5, width, height, null, Math.floor(s / 12))
              if (info.triangles > triangles) peak = s
              triangles = Math.max(triangles, info.triangles)
              calls = Math.max(calls, info.calls)
            }
          }
          results.push({ id, seed, level, triangles, calls, peak })
          if (level === 2 && stage !== 'budget') {
            const s = r.obstacles[row % 4 + 1].s - 5
            draw(s, s / 2.5, 390, 844)
            tile(0, row * 287, 132, 286, `#${seed}`)
            draw(s, s / 2.5, 1280, 720)
            tile(134, row * 287, 506, 286, `${id} ${s}m`)
            draw(r.length - 6, 44, 844, 390)
            tile(642, row * 287 + 25, 510, 236, 'approach')
            draw(r.length, 46, 1280, 720)
            draw(r.length + 1, 46.36, 1280, 720)
            tile(1154, row * 287, 506, 286, 'crossed')
          }
          end()
        }
        row++
      }
    }
    if (!before && stage !== 'budget') await window.save('courses', sheet.toDataURL('image/jpeg', .95))
    gl.dispose()
    return results
  }, stage)
  for (const r of results) console.log(`${r.id} ${r.seed} ${r.level ? 'high' : 'low'}: ${r.triangles} tris / ${r.calls} draws (peak ${r.peak} m)`)
  if (!lands && !stage.startsWith('ground-') && !['before', 'proof', 'budget'].includes(stage)) {
    await page.goto(server.resolvedUrls.local[0] + 'worlds.html?tour')
    await page.waitForSelector('canvas[data-frame]')
    for (const [width, height] of [[390, 844], [844, 390], [1280, 720]]) {
      await page.setViewportSize({ width, height })
      await page.getByLabel('Course', { exact: true }).selectOption(width === 844 ? 'mountain' : 'desert')
      await page.getByText('New course').click()
      await page.waitForSelector('output b')
      await page.getByText('+10', { exact: true }).click()
      await page.getByText('Ride', { exact: true }).click()
      await page.waitForFunction(() => Number(document.querySelector('input').value) > 11)
      await page.getByText('Stop', { exact: true }).click()
      assert.ok(await page.evaluate(() => Array.from(document.querySelectorAll('button,select,input')).every(el => {
        const b = el.getBoundingClientRect()
        return b.height >= 44 && b.width >= 44 && b.left >= 0 && b.right <= innerWidth
      })))
      await page.screenshot({ path: `${folder}/${prefix}-${width}.jpg`, quality: 94 })
    }
    console.log('Tour: New course, seed, step, Ride, Stop and touch targets OK at all three sizes')
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.reload()
    await page.waitForSelector('canvas[data-frame]')
    await page.getByLabel('Quality').selectOption('low')
    await page.getByText('New course').click()
    await page.getByLabel('Metres').press('End')
    await page.waitForFunction(() => document.querySelector('input').value === document.querySelector('input').max)
    await page.getByText('Ride', { exact: true }).click()
    await page.waitForFunction(() => Number(document.querySelector('input').value) < 2)
    console.log('Reduced motion: low quality, run-out and replay OK')
  }
  assert.deepEqual(errors, [])
  assert.ok(results.every(r => r.triangles > 0 && (r.level ? r.triangles < 45000 && r.calls < 55 : r.triangles < 20000 && r.calls < 35)), 'scene budget')
} finally {
  await browser?.close()
  await server.close()
}
