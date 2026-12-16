// node make-doodles.mjs : draws the test doodles (car, snowman, fish, horse, table, scribble) as 512x512 PNGs
// into doodles/, the way the game's Draw screen does: white paper, round crayon strokes. Headless only.
import { chromium } from 'playwright'
import fs from 'node:fs'

const browser = await chromium.launch({ headless: true, args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] })
const page = await browser.newPage()
const out = await page.evaluate(() => {
  const C = { ink: '#263544', red: '#df3c39', orange: '#eb8229', yellow: '#e9b72f', green: '#13916e', blue: '#2482cd' }
  let seed = 7
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) - 0.5
  const make = (draw) => {
    const c = document.createElement('canvas')
    c.width = c.height = 512
    const g = c.getContext('2d')
    g.fillStyle = 'white'; g.fillRect(0, 0, 512, 512)
    g.lineCap = g.lineJoin = 'round'
    // a hand-drawn line through points: slightly wobbly, drawn as short segments
    const line = (pts, color, width = 9, close = false) => {
      g.strokeStyle = color; g.lineWidth = width
      g.beginPath()
      const P = close ? [...pts, pts[0]] : pts
      let started = false
      for (let i = 0; i < P.length - 1; i++) {
        const [x0, y0] = P[i], [x1, y1] = P[i + 1], n = Math.max(2, Math.round(Math.hypot(x1 - x0, y1 - y0) / 14))
        for (let k = 0; k <= n; k++) {
          const t = k / n, x = x0 + (x1 - x0) * t + rnd() * 3, y = y0 + (y1 - y0) * t + rnd() * 3
          if (!started) { g.moveTo(x, y); started = true } else g.lineTo(x, y)
        }
      }
      g.stroke()
    }
    const oval = (cx, cy, rx, ry, color, width = 9, a0 = 0, a1 = Math.PI * 2) => {
      const pts = []
      for (let i = 0; i <= 40; i++) { const a = a0 + ((a1 - a0) * i) / 40; pts.push([cx + rx * Math.cos(a), cy + ry * Math.sin(a)]) }
      line(pts, color, width)
    }
    const dot = (x, y, r, color) => { g.fillStyle = color; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill() }
    draw({ line, oval, dot, g })
    return c.toDataURL()
  }
  return {
    // a car facing right: body, cabin, two wheels, windows, headlight
    car: make(({ line, oval, dot }) => {
      line([[70, 330], [70, 255], [150, 245], [190, 175], [330, 172], [372, 245], [445, 258], [452, 330]], C.red, 10, true)
      line([[205, 240], [222, 195], [262, 193], [262, 240]], C.blue, 7, true)
      line([[282, 240], [282, 193], [318, 194], [340, 240]], C.blue, 7, true)
      oval(160, 335, 44, 44, C.ink, 11); oval(160, 335, 16, 16, C.ink, 7)
      oval(365, 335, 44, 44, C.ink, 11); oval(365, 335, 16, 16, C.ink, 7)
      dot(432, 280, 9, C.yellow)
      line([[262, 262], [282, 262]], C.ink, 6)
    }),
    // a snowman seen from the front: three balls, hat, carrot, stick arms, buttons
    snowman: make(({ line, oval, dot }) => {
      oval(256, 385, 92, 86, C.blue, 9)
      oval(256, 245, 66, 62, C.blue, 9)
      oval(256, 140, 46, 44, C.blue, 9)
      line([[205, 100], [307, 100]], C.ink, 10)
      line([[222, 98], [224, 48], [288, 48], [290, 98]], C.ink, 10)
      dot(240, 130, 6, C.ink); dot(272, 130, 6, C.ink)
      line([[256, 146], [300, 154], [256, 160]], C.orange, 7)
      line([[194, 235], [120, 190], [98, 160]], C.ink, 7); line([[120, 190], [100, 205]], C.ink, 6)
      line([[318, 235], [395, 195], [415, 160]], C.ink, 7); line([[395, 195], [418, 205]], C.ink, 6)
      dot(256, 225, 7, C.red); dot(256, 262, 7, C.red); dot(256, 360, 8, C.red)
    }),
    // a fish facing left: body, tail, fin, eye, smile
    fish: make(({ line, oval, dot }) => {
      oval(230, 256, 150, 88, C.orange, 10)
      line([[372, 250], [455, 180], [440, 258], [458, 335], [372, 262]], C.orange, 10)
      line([[215, 172], [265, 122], [300, 180]], C.orange, 8)
      line([[250, 258], [300, 290], [250, 310]], C.yellow, 8)
      dot(140, 235, 11, C.ink)
      line([[92, 280], [120, 295], [150, 290]], C.ink, 6)
      line([[200, 200], [215, 256], [200, 312]], C.yellow, 6)
    }),
    // a horse facing left: body, neck, head, four legs, tail, mane
    horse: make(({ line, oval, dot }) => {
      oval(285, 250, 125, 62, C.orange, 10)
      line([[190, 215], [140, 120], [120, 100]], C.orange, 10)
      line([[215, 200], [172, 112]], C.orange, 10)
      line([[120, 100], [60, 140], [72, 168], [150, 135], [172, 112], [150, 70], [120, 100]], C.orange, 10)
      dot(110, 122, 7, C.ink)
      line([[150, 72], [158, 46], [170, 78]], C.orange, 8)
      line([[205, 290], [198, 430], [222, 432], [232, 300]], C.orange, 10)
      line([[250, 305], [252, 432], [276, 432], [280, 310]], C.orange, 10)
      line([[330, 308], [334, 432], [358, 432], [360, 305]], C.orange, 10)
      line([[378, 295], [392, 430], [416, 428], [404, 285]], C.orange, 10)
      line([[408, 230], [455, 262], [462, 330]], C.ink, 9)
      line([[168, 108], [190, 140], [200, 175]], C.ink, 8)
    }),
    // a table: top slab and four legs
    table: make(({ line }) => {
      line([[70, 190], [442, 190], [442, 232], [70, 232]], C.green, 10, true)
      line([[95, 232], [92, 430], [124, 430], [126, 232]], C.green, 10)
      line([[385, 232], [386, 430], [418, 430], [416, 232]], C.green, 10)
      line([[190, 232], [188, 380], [212, 380], [214, 232]], C.green, 9)
      line([[300, 232], [300, 380], [324, 380], [322, 232]], C.green, 9)
      line([[100, 205], [410, 205]], C.yellow, 6)
    }),
    // ---- colour cases: the outline colour must make the body; dark ink is trim ----
    // a red car with thick dark wheels and dark details: more dark ink than red
    redcar: make(({ line, oval, dot }) => {
      line([[70, 330], [70, 255], [150, 245], [190, 175], [330, 172], [372, 245], [445, 258], [452, 330]], C.red, 8, true)
      oval(160, 335, 46, 46, C.ink, 16); oval(160, 335, 18, 18, C.ink, 12)
      oval(365, 335, 46, 46, C.ink, 16); oval(365, 335, 18, 18, C.ink, 12)
      line([[205, 240], [222, 195], [262, 193], [262, 240]], C.ink, 8, true)
      line([[282, 240], [282, 193], [318, 194], [340, 240]], C.ink, 8, true)
      line([[262, 262], [300, 262]], C.ink, 8); line([[80, 290], [440, 290]], C.ink, 7)
    }),
    // the same car outlines in blue and in green
    bluecar: make(({ line, oval }) => {
      line([[70, 330], [70, 255], [150, 245], [190, 175], [330, 172], [372, 245], [445, 258], [452, 330]], C.blue, 9, true)
      oval(160, 335, 44, 44, C.ink, 13); oval(365, 335, 44, 44, C.ink, 13)
      line([[205, 240], [222, 195], [318, 194], [340, 240]], C.yellow, 7, true)
    }),
    greencat: make(({ line, oval, dot }) => {
      oval(256, 290, 130, 110, C.green, 9)
      line([[160, 215], [150, 120], [215, 185]], C.green, 9); line([[352, 215], [362, 120], [297, 185]], C.green, 9)
      dot(210, 270, 12, C.ink); dot(302, 270, 12, C.ink)
      line([[236, 318], [256, 332], [276, 318]], C.ink, 7)
      line([[190, 320], [110, 305]], C.ink, 5); line([[322, 320], [402, 305]], C.ink, 5)
    }),
    // everything in the dark default crayon
    blackdog: make(({ line, oval, dot }) => {
      oval(230, 250, 120, 55, C.ink, 8); oval(380, 190, 50, 42, C.ink, 8)
      dot(392, 182, 6, C.ink); dot(428, 196, 7, C.ink)
      line([[150, 295], [140, 400]], C.ink, 9); line([[195, 302], [200, 402]], C.ink, 9)
      line([[280, 300], [275, 400]], C.ink, 9); line([[322, 290], [335, 398]], C.ink, 9)
      line([[112, 235], [70, 180], [62, 150]], C.ink, 8)
    }),
    // pure black on white, like the rivals' quick sketches
    blackcar: make(({ line, oval }) => {
      line([[70, 330], [70, 255], [150, 245], [190, 175], [330, 172], [372, 245], [445, 258], [452, 330]], '#000000', 8, true)
      oval(160, 335, 44, 44, '#000000', 9); oval(365, 335, 44, 44, '#000000', 9)
    }),
    // cars with the cabin at the back, facing right and facing left: both must drive forwards
    rightcar: make(({ line, oval }) => {
      line([[70, 330], [70, 250], [110, 240], [150, 175], [280, 172], [320, 240], [445, 255], [452, 330]], C.orange, 9, true)
      oval(150, 335, 42, 42, C.ink, 10); oval(380, 335, 42, 42, C.ink, 10)
      line([[165, 235], [180, 195], [262, 193], [285, 235]], C.blue, 7, true)
    }),
    leftcar: make(({ line, oval }) => {
      const m = (pts) => pts.map(([x, y]) => [522 - x, y])
      line(m([[70, 330], [70, 250], [110, 240], [150, 175], [280, 172], [320, 240], [445, 255], [452, 330]]), C.orange, 9, true)
      oval(522 - 150, 335, 42, 42, C.ink, 10); oval(522 - 380, 335, 42, 42, C.ink, 10)
      line(m([[165, 235], [180, 195], [262, 193], [285, 235]]), C.blue, 7, true)
    }),
    // my own redrawing of the reindeer in snow: orange outline, antlers, four dark legs with round hooves, blue snowflakes
    myreindeer: make(({ line, oval, dot }) => {
      line([[40, 250], [70, 235], [85, 205], [110, 185], [270, 180], [290, 150], [330, 140], [372, 160], [378, 195], [345, 205], [318, 195], [312, 255], [95, 262], [85, 215]], C.orange, 9)
      line([[300, 148], [296, 92], [272, 62]], C.orange, 8); line([[296, 105], [330, 80]], C.orange, 7); line([[296, 92], [318, 52]], C.orange, 7)
      line([[335, 142], [352, 96], [338, 66]], C.orange, 8); line([[350, 104], [384, 86]], C.orange, 7); line([[352, 96], [372, 60]], C.orange, 7)
      dot(338, 165, 7, C.ink)
      for (const x of [120, 162, 236, 280]) { line([[x, 262], [x - 4, 330]], C.ink, 12); oval(x - 2, 338, 12, 10, C.ink, 9) }
      for (const [x, y] of [[130, 220], [185, 215], [240, 212], [120, 110], [200, 115], [440, 100], [430, 190], [60, 150]]) { line([[x - 14, y], [x + 14, y]], C.blue, 8); line([[x, y - 14], [x, y + 14]], C.blue, 8) }
    }),
    // ---- second set: harder cases ----
    // a dog facing right: closed body, stick legs, open tail, floppy ear
    dog: make(({ line, oval, dot }) => {
      oval(230, 250, 120, 55, C.ink, 8)
      oval(380, 190, 50, 42, C.ink, 8)
      line([[400, 160], [425, 205], [405, 225]], C.orange, 9)
      dot(392, 182, 6, C.ink); dot(428, 196, 7, C.ink)
      line([[150, 295], [140, 400]], C.ink, 9); line([[195, 302], [200, 402]], C.ink, 9)
      line([[280, 300], [275, 400]], C.ink, 9); line([[322, 290], [335, 398]], C.ink, 9)
      line([[112, 235], [70, 180], [62, 150]], C.ink, 8)
    }),
    // a cat seen from the front: round head with ears, whiskers, small body
    cat: make(({ line, oval, dot }) => {
      oval(256, 200, 105, 92, C.orange, 9)
      line([[172, 150], [165, 70], [222, 115]], C.orange, 9); line([[340, 150], [348, 70], [290, 115]], C.orange, 9)
      dot(218, 190, 9, C.green); dot(294, 190, 9, C.green)
      line([[246, 222], [256, 232], [266, 222]], C.ink, 6)
      line([[200, 230], [130, 220]], C.ink, 4); line([[200, 242], [132, 255]], C.ink, 4)
      line([[312, 230], [382, 220]], C.ink, 4); line([[312, 242], [380, 255]], C.ink, 4)
      oval(256, 365, 70, 80, C.orange, 9)
      line([[322, 400], [380, 380], [395, 330]], C.orange, 9)
    }),
    // a stick person
    person: make(({ line, oval, dot }) => {
      oval(256, 110, 48, 48, C.blue, 8)
      dot(240, 100, 5, C.ink); dot(272, 100, 5, C.ink); line([[238, 124], [256, 134], [274, 124]], C.ink, 5)
      line([[256, 158], [256, 320]], C.blue, 9)
      line([[256, 200], [170, 250]], C.blue, 8); line([[256, 200], [345, 245]], C.blue, 8)
      line([[256, 320], [200, 440]], C.blue, 9); line([[256, 320], [312, 440]], C.blue, 9)
    }),
    // a house: square, roof, door, window, chimney
    house: make(({ line }) => {
      line([[130, 230], [382, 230], [382, 430], [130, 430]], C.red, 9, true)
      line([[105, 235], [256, 100], [408, 235]], C.ink, 10)
      line([[225, 430], [225, 340], [285, 340], [285, 430]], C.orange, 8)
      line([[310, 270], [355, 270], [355, 312], [310, 312]], C.blue, 7, true)
      line([[330, 165], [330, 115], [360, 115], [360, 192]], C.ink, 8)
    }),
    // a sofa: wide, low, with four small feet
    sofa: make(({ line }) => {
      line([[70, 250], [70, 170], [442, 170], [442, 250]], C.green, 10)
      line([[40, 235], [40, 360], [472, 360], [472, 235], [430, 235], [430, 290], [82, 290], [82, 235]], C.green, 10, true)
      line([[70, 360], [68, 395], [92, 395], [92, 360]], C.ink, 8); line([[420, 360], [420, 395], [444, 395], [446, 360]], C.ink, 8)
      line([[256, 175], [256, 288]], C.green, 6)
    }),
    // a bird facing left on two thin legs
    bird: make(({ line, oval, dot }) => {
      oval(270, 230, 110, 75, C.blue, 9)
      oval(150, 170, 48, 44, C.blue, 9)
      line([[108, 165], [60, 180], [108, 190]], C.orange, 8)
      dot(140, 160, 6, C.ink)
      line([[370, 215], [450, 170], [440, 235], [378, 250]], C.blue, 8)
      line([[240, 240], [300, 215], [330, 255], [262, 270]], C.yellow, 7)
      line([[250, 302], [245, 400], [220, 405]], C.orange, 7); line([[245, 400], [262, 410]], C.orange, 6)
      line([[300, 300], [305, 400], [282, 406]], C.orange, 7); line([[305, 400], [324, 408]], C.orange, 6)
    }),
    // an octopus: head and six wavy arms
    octopus: make(({ line, oval, dot }) => {
      oval(256, 180, 110, 95, C.red, 9, Math.PI, Math.PI * 2)
      line([[146, 180], [150, 250]], C.red, 9); line([[366, 180], [362, 250]], C.red, 9)
      for (let i = 0; i < 6; i++) { const x = 160 + i * 38; line([[x, 250], [x - 12, 300], [x + 10, 350], [x - 8, 400], [x + (i - 2.5) * 10, 440]], C.red, 9) }
      dot(220, 170, 9, C.ink); dot(292, 170, 9, C.ink)
      line([[232, 210], [256, 222], [280, 210]], C.ink, 6)
    }),
    // a car drawn carelessly: the outline has gaps of 20 to 30 pixels
    gapcar: make(({ line, oval }) => {
      line([[95, 330], [70, 330], [70, 255], [150, 245], [190, 175], [300, 172]], C.blue, 10)
      line([[328, 174], [372, 245], [445, 258], [452, 330], [430, 330]], C.blue, 10)
      line([[210, 332], [300, 332]], C.blue, 10)
      oval(160, 335, 44, 44, C.ink, 11, 0.5, 6.0); oval(365, 335, 44, 44, C.ink, 11, 0.4, 5.9)
      line([[205, 240], [222, 195], [262, 193], [262, 240]], C.yellow, 7)
    }),
    // a blob coloured in solid
    blob: make(({ line, oval }) => {
      oval(256, 256, 150, 100, C.green, 10)
      for (let y = 170; y < 345; y += 9) { const w = 150 * Math.sqrt(Math.max(0, 1 - ((y - 256) / 100) ** 2)); line([[256 - w + 8, y], [256 + w - 8, y + 4]], C.green, 11) }
      oval(200, 230, 12, 12, C.ink, 8); oval(300, 230, 12, 12, C.ink, 8)
      line([[215, 290], [256, 305], [298, 288]], C.ink, 7)
    }),
    // a small star in a corner of the page
    tiny: make(({ line }) => {
      const pts = []
      for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 22 : 52; pts.push([400 + r * Math.cos(a), 95 + r * Math.sin(a)]) }
      line(pts, C.yellow, 7, true)
    }),
    // QA-11: a word written as separate letters must stay whole
    higo: make(({ line, oval }) => {
      line([[60, 150], [60, 300]], C.red, 12); line([[130, 150], [130, 300]], C.red, 12); line([[60, 225], [130, 225]], C.red, 12)
      line([[190, 150], [190, 300]], C.red, 12)
      oval(330, 225, 55, 75, C.blue, 12, 0.6, 5.6); line([[385, 240], [345, 240]], C.blue, 12)
      oval(445, 225, 42, 75, C.blue, 12)
    }),
    // a rocket standing upright
    rocket: make(({ line, oval }) => {
      line([[256, 60], [205, 150], [205, 340], [307, 340], [307, 150]], C.red, 9, true)
      line([[205, 280], [150, 370], [205, 340]], C.blue, 9); line([[307, 280], [362, 370], [307, 340]], C.blue, 9)
      oval(256, 190, 26, 26, C.blue, 8)
      line([[225, 345], [240, 420], [256, 370], [272, 425], [288, 345]], C.orange, 8)
    }),
    // a scribble: one open, restless line
    scribble: make(({ line }) => {
      const pts = []
      for (let i = 0; i < 26; i++) pts.push([90 + (i * 13.5) + (i % 2 ? 40 : -40), 256 + Math.sin(i * 1.7) * 130 * (0.5 + (i % 3) / 3)])
      line(pts, C.blue, 9)
      line([[110, 380], [200, 420], [330, 400], [420, 430]], C.red, 8)
    }),
  }
})
fs.mkdirSync('doodles', { recursive: true })
for (const [name, url] of Object.entries(out)) fs.writeFileSync(`doodles/${name}.png`, Buffer.from(url.split(',')[1], 'base64'))
console.log('drew', Object.keys(out).join(', '))
// The reindeer in snow from ../tests/data, and a cutout of it like the one the server will send: the same picture
// with the loose snowflakes around the animal painted out.
if (fs.existsSync('../tests/data/reindeer-in-snow.png')) {
  const png = fs.readFileSync('../tests/data/reindeer-in-snow.png')
  fs.writeFileSync('doodles/reindeer.png', png)
  const cut = await page.evaluate(async (src) => {
    const im = new Image()
    im.src = src
    await im.decode()
    const c = document.createElement('canvas')
    c.width = c.height = 512
    const g = c.getContext('2d')
    g.drawImage(im, 0, 0)
    g.fillStyle = 'white'
    g.fillRect(90, 40, 185, 105)
    g.fillRect(435, 60, 77, 160)
    return c.toDataURL()
  }, 'data:image/png;base64,' + png.toString('base64'))
  fs.writeFileSync('doodles/reindeer-cutout.png', Buffer.from(cut.split(',')[1], 'base64'))
}
await browser.close()
