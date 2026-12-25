import { ink, type Model } from './clay'

export const zipper: Model = (k, i) => {
  const d = i ? 1 : -1
  k.box('#1077c1', [0, .47 * d, .14], [3.5, 1.85, .59], .26)
  for (let j = -2; j <= 2; j++) {
    const x = j * .68 + d * .17
    k.box('#cfffff', [x, -.52 * d, .26], [.47, 1.24, .76], .2, [-d * .28, 0, 0])
  }
  k.ball(ink, [-1.73, .71 * d, .3], [.1, .27, .28])
  k.ball('#efffff', [-1.81, .66 * d, .4], [.049, .09, .084])
}
