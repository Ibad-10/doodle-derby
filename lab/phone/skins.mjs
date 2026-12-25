// Pictures of puffed drawings on the four-legged fixture body. Run: node lab/phone/skins.mjs <out.png> [other doodle-skin.js url to compare]
import { chromium } from '../../web/node_modules/playwright/index.mjs'
import { createServer } from '../../web/node_modules/vite/dist/node/index.js'
const [out, other] = process.argv.slice(2)
const s = await createServer({ configFile: false, root: 'web', envDir: false, cacheDir: 'node_modules/.vite-skins', logLevel: 'error', server: { hmr: false, host: '127.0.0.1' } }); await s.listen()
const b = await chromium.launch({ args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] })
const p = await b.newPage({ viewport: { width: 1500, height: other ? 1000 : 500 } }); p.on('pageerror', (e) => console.log('ERR', e.message))
await p.route('**/blank.html', (r) => r.fulfill({ contentType: 'text/html', body: '<body style="margin:0"></body>' }))
await p.goto(s.resolvedUrls.local[0] + 'blank.html')
console.log(JSON.stringify(await p.evaluate(async (other) => {
  const load = (u) => import(u)
  const T = await load('/node_modules/three/build/three.module.js'), { makeModel } = await load('/src/Toy.tsx'), mine = await load('/src/doodle-skin.js')
  const { creature } = await (await fetch('/fixtures/workshop.json')).json(), { doodles } = await (await fetch('/fixtures/guess.json')).json()
  const draw = (d) => { const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 512, 512); g.lineCap = g.lineJoin = 'round'; for (const l of d.strokes.map((points) => ({ color: '#263544', size: 9, points }))) { g.strokeStyle = l.color; g.lineWidth = l.size; g.beginPath(); for (let i = 0; i < l.points.length; i += 2) g.lineTo(l.points[i], l.points[i + 1]); g.stroke() } return c.toDataURL() }
  const pick = ['dog', 'cow', 'camel', 'crab', 'elephant', 'cat', 'horse', 'lion', 'pig', 'sheep'].map((n) => doodles.find((d) => d.answer === n)).filter(Boolean).slice(0, 4)
  const art = [creature.doodle, ...pick.map(draw)], { r } = await makeModel(creature), notes = [], rows = [mine, ...(other ? [{ makeDoodleSkin: (await load(other)).makeDoodleSkin }] : [])]
  const gl = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); gl.setSize(1500, 500 * rows.length); document.body.append(gl.domElement); gl.setScissorTest(true)
  for (const [y, m] of rows.entries()) for (const [x, a] of art.entries()) {
    const scene = new T.Scene(), sun = new T.DirectionalLight('#fff', 2.5); scene.background = new T.Color('#e9c79c'); sun.position.set(1, 4, 3); scene.add(sun, new T.HemisphereLight('#fff', '#caa', 1.6))
    const skin = await m.makeDoodleSkin(a, creature.plan, r, creature.colors), g = new T.Group(); g.rotation.x = -Math.PI / 2; g.add(skin.object3D); scene.add(g); g.updateMatrixWorld(true); skin.update()
    const cam = new T.PerspectiveCamera(35, 0.6, .1, 50); cam.position.set(.8, 1.1, 4.6); cam.lookAt(0, .55, 0)
    gl.setViewport(x * 300, (rows.length - 1 - y) * 500, 300, 500); gl.setScissor(x * 300, (rows.length - 1 - y) * 500, 300, 500); gl.render(scene, cam)
    if (!y) notes.push([x ? pick[x - 1].answer : 'lizard', skin.report.mode, skin.report.debug.haunches ?? '-'])
  }
  return notes
}, other)))
await p.screenshot({ path: out }); await b.close(); await s.close(); process.exit()
