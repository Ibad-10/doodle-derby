import { ink, type Model } from './clay'

export const zipper: Model = (k, i) => {
  const d = i ? 1 : -1
  k.box('#1077c1', [0, 0, 0], [1.4, 4.4, .69], .2)
  k.box('#53caff', [0, -.34 * d, .29], [1.23, 3.47, .15], .07)
  for (let j = -1; j <= 1; j++) {
    k.box('#cfffff', [.46 * j, 1.77 * d, .04], [.37, .95, .69], .145)
    for (const a of [-1, 1]) k.box(ink, [-.71, d * (.56 * j + a * .1), 0], [.03, .36, .09], 0, [a * d * .75, 0, 0])
  }
  k.ball('#efffff', [-.68, 1.18 * d, .02], [.066, .245, .235])
  k.ball(ink, [-.737, 1.24 * d, 0], [.05, .137, .15])
}
