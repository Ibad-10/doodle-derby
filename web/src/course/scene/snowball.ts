import { cream, ink, red, teal, type Model } from './clay'

export const snowball: Model = k => {
  k.ball('#ebfaff', [0, 0, 0], [1.1, 1.1, 1.1], undefined, 16)
  k.tube(red, [0, 0, -.55], 1, 1.08, .24)
  k.tube(cream, [0, 0, -.55], 1.057, 1.057, .059)
  for (const d of [-1, 1]) {
    k.ball(teal, [0, d * 1.04, .11], [.37, .15, .41])
    k.ball(red, [0, d * 1.16, .11], [.23, .06, .23])
    k.ball(ink, [-1.025, d * .32, .25], [.105, .12, .16])
    k.ball('#ffa3a0', [-.97, d * .54, -.06], [.067, .15, .084])
    k.ball(ink, [-1.065, d * .19, -.24], [.058, .06, .06])
  }
  k.tube('#ff7e1f', [-1.12, 0, .02], .17, .04, .16, [0, -1.57, 0])
  k.ball(ink, [-1.09, 0, -.31], [.07, .066, .066])
  k.round(1.195)
}
