import { cream, gold, ink, teal, type Model } from './clay'

export const beetle: Model = (k, part) => {
  if (part === 3) {
    k.box(gold, [0, 0, 0], [1.94, 5.7, .34], .15)
    k.box(teal, [0, 0, .13], [1.79, 5.5, .16], .08)
    for (const y of [-1.75, 0, 1.75]) for (const i of [-1, 1])
      k.box(cream, [0, y + i * .29, .22], [.21, .81, .03], 0, [0, 0, i * .61])
    return
  }
  if (part) {
    const side = part === 1 ? -1 : 1
    for (let j = 0; j < 7; j++) {
      const y = side * (.18 + j * .6), h = 1.45 + .12 * j
      const tilt: [number, number, number] = [-side * j * .056, 0, 0]
      k.box(gold, [0, y, .058 * j], [.49, .77, h], .205, tilt)
      k.box(j % 2 ? '#057f89' : teal, [-.23, y, .058 * j], [.25, .58, h - .28], .12, tilt)
      k.ball('#70e1bd', [-.35, y, .28 + .08 * j], [.06, .096, .13], undefined, 5)
    }
    return
  }
  k.ball(gold, [0, 0, 0], [.95, 1.42, 1.53], undefined, 14)
  k.ball(teal, [-.38, 0, -.1], [.88, 1.29, 1.35], undefined, 12)
  k.ball(ink, [-.79, 0, .51], [.67, 1.16, .94], undefined, 12)
  for (const i of [-1, 1]) {
    k.tube(ink, [-.7, i * .68, 1.43], .074, .07, 1.06, [-i * .44, 0, 0])
    k.ball(gold, [-.7, i * .91, 1.94], [.19, .19, .21])
    k.ball(cream, [-1.37, i * .49, .42], [.18, .36, .42], undefined, 12)
    k.ball(ink, [-1.53, i * .48, .3], [.087, .19, .21], undefined, 10)
    k.ball('#555677', [-1.48, i * .49, .71], [.14, .39, .21], [-i * .16, 0, 0], 10)
    k.ball(cream, [-1.61, i * .46, .35], [.035, .05, .05])
  }
  k.ball(gold, [-1.2, 0, -.6], [.21, .46, .46])
  k.ball('#ff7820', [-1.33, 0, -.6], [.12, .31, .31])
}
