import { cream, gold, ink, red, teal, type Model } from './clay'

export const snowball: Model = k => {
  k.ball('#f3fdff', [0, 0, 0], [1.53, 1.55, 1.55], undefined, 16)
  for (const i of [-1, 1]) {
    k.box(i < 0 ? red : teal, [0, i * 1.24, .29], [.27, .33, 3.8], .12, [-i * .5, 0, 0])
    k.ball(gold, [-.11, i * 2.13, 1.94], [.19, .19, .34], [-i * .5, -.4, 0])
    k.ball(ink, [-1.46, i * .42, .25], [.14, .15, .18])
  }
  k.tube('#ff7e1f', [-1.8, 0, .02], .21, .04, .72, [0, -1.57, 0])
  k.ball(red, [0, -.5, 1.51], [.7, .7, .57])
  k.tube(ink, [0, -.48, 1.45], .77, .74, .23, [.28, 0, 0])
  k.ball(cream, [0, -.72, 2.09], [.25, .25, .25])
}
